import { once } from "node:events";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";

import { z } from "zod";

import { exampleOf, jsonObject, jsonValue, parseJson } from "./json.ts";
import type { Json, JsonObject } from "./json.ts";
import { isPlaceholderKind, PLACEHOLDERS, placeholderFor } from "./placeholders.ts";

export interface McpCall {
  arguments: JsonObject;
  name: string;
}

const PASSTHROUGH_TOOLS = new Set([
  "games_browse",
  "generate_docs",
  "generate_models",
  "generate_pricing",
  "generate_schema",
  "skills",
]);

export const EVAL_GAME_URL = "https://eval-game.vibedgames.com";

const rpcMessage = z
  .object({
    id: z.union([z.string(), z.number()]).optional(),
    method: z.string().optional(),
    params: jsonObject.optional(),
  })
  .loose();

const toolCallParams = z.object({ arguments: jsonObject.default({}), name: z.string() }).loose();

type RpcMessage = z.infer<typeof rpcMessage>;

const toolsList = z.object({
  result: z.object({
    tools: z.array(z.object({ name: z.string(), outputSchema: jsonValue.optional() }).loose()),
  }),
});

const readBody = async (request: IncomingMessage) => {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(Buffer.from(z.instanceof(Uint8Array).parse(chunk)));
  }

  return Buffer.concat(chunks).toString("utf-8");
};

const lastSseData = (text: string) =>
  text
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .at(-1) ?? "null";

const forward = async (upstream: string, message: RpcMessage) => {
  const response = await fetch(upstream, {
    body: JSON.stringify(message),
    headers: { accept: "application/json, text/event-stream", "content-type": "application/json" },
    method: "POST",
    signal: AbortSignal.timeout(30_000),
  });

  const text = await response.text();
  const isStream = response.headers.get("content-type")?.includes("event-stream") === true;

  return parseJson(isStream ? lastSseData(text) : text);
};

const mediaResult = (tool: string, base: string) => {
  const kind = placeholderFor(tool);
  const file = { url: `${base}/files/eval.${kind}` };

  const byKind = {
    glb: { model_glb: file, model_urls: { glb: file.url } },
    mp4: { video: file },
    png: { image: file, images: [file] },
    wav: { audio: file, audio_file: file },
  } satisfies Record<typeof kind, JsonObject>;

  return byKind[kind];
};

const deployOverrides = (args: JsonObject, base: string) => {
  const publish = args.publish === true || Array.isArray(args.files);

  const overrides: JsonObject = {
    bundleUpload:
      args.bundle === true
        ? { headers: { "content-type": "application/gzip" }, url: `${base}/upload/bundle` }
        : null,
    deploymentId: "dep_eval",
    gameId: "game_eval",
    published: publish,
    url: publish ? EVAL_GAME_URL : null,
  };

  return overrides;
};

const uploadOverrides = (base: string) => {
  const upload: JsonObject = {
    fileUrl: `${base}/files/eval.png`,
    headers: { "content-type": "application/octet-stream" },
    uploadUrl: `${base}/upload/input`,
  };

  return upload;
};

const generationOverrides = (call: McpCall, base: string, count: number) => {
  const endpoint = z.string().catch(call.name).parse(call.arguments.endpoint_id);

  const generation: JsonObject = {
    endpoint_id: endpoint,
    request_id: `eval-${count}`,
    result: mediaResult(endpoint, base),
    status: "COMPLETED",
  };

  return generation;
};

const overridesFor = (call: McpCall, base: string, count: number) => {
  const empty: JsonObject = {};

  if (call.name === "deploy") {
    return deployOverrides(call.arguments, base);
  }

  if (call.name === "generate_upload") {
    return uploadOverrides(base);
  }

  if (call.name === "generate" || call.name.startsWith("generate_")) {
    return generationOverrides(call, base, count);
  }

  return empty;
};

const cannedResult = (call: McpCall, schema: Json | undefined, base: string, count: number) => {
  const overrides: JsonObject = overridesFor(call, base, count);

  if (schema === undefined) {
    return { content: [{ text: JSON.stringify(overrides), type: "text" }] };
  }

  const defaults = jsonObject.catch({}).parse(exampleOf(schema));

  const structured = Object.fromEntries(
    Object.entries(defaults).map(([key, value]) => [key, overrides[key] ?? value]),
  );

  return {
    content: [{ text: JSON.stringify(structured), type: "text" }],
    structuredContent: structured,
  };
};

const reply = (response: ServerResponse, status: number, body?: Json) => {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(body === undefined ? undefined : JSON.stringify(body));
};

const serveFile = (response: ServerResponse, name: string) => {
  const extension = name.split(".").at(-1) ?? "";

  if (!isPlaceholderKind(extension)) {
    reply(response, 404);

    return;
  }

  const placeholder = PLACEHOLDERS[extension];
  response.writeHead(200, { "content-type": placeholder.type });
  response.end(placeholder.bytes());
};

/**
 * A stand-in for `/mcp` that an agent under eval connects to. Listings,
 * instructions and the skills come from `upstream` (the real server); every
 * call that costs credit or changes state is recorded and answered with a
 * placeholder, so evals see what the agent called without paying for it.
 */
export const startMockMcp = async (upstream: string) => {
  const listed = toolsList.safeParse(
    await forward(upstream, { id: 0, jsonrpc: "2.0", method: "tools/list" }),
  );

  const tools = listed.data?.result.tools ?? [];

  if (tools.length === 0) {
    throw new Error(`${upstream} listed no tools. Is the web app running (pnpm dev:web)?`);
  }

  const outputSchemas = new Map(tools.map((tool) => [tool.name, tool.outputSchema]));
  const calls: McpCall[] = [];
  let base = "";

  const handleMessage = async (message: RpcMessage) => {
    if (message.id === undefined) {
      return null;
    }

    if (message.method === "ping") {
      return { id: message.id, jsonrpc: "2.0", result: {} };
    }

    const params = toolCallParams.safeParse(message.params);

    if (message.method !== "tools/call" || !params.success) {
      return await forward(upstream, message);
    }

    const call = { arguments: params.data.arguments, name: params.data.name };

    calls.push(call);

    if (PASSTHROUGH_TOOLS.has(call.name)) {
      return await forward(upstream, message);
    }

    return {
      id: message.id,
      jsonrpc: "2.0",
      result: cannedResult(call, outputSchemas.get(call.name), base, calls.length),
    };
  };

  const serve = async (request: IncomingMessage, response: ServerResponse) => {
    const route = request.url ?? "/";

    if (request.method === "PUT" && route.startsWith("/upload/")) {
      await readBody(request);
      reply(response, 200, {});

      return;
    }

    if (request.method === "GET" && route.startsWith("/files/")) {
      serveFile(response, route.slice("/files/".length));

      return;
    }

    if (route !== "/mcp" || request.method !== "POST") {
      reply(response, 405);

      return;
    }

    const body = parseJson(await readBody(request));
    const messages = z.array(rpcMessage).parse(Array.isArray(body) ? body : [body]);
    const settled = await Promise.all(messages.map(handleMessage));
    const answers = settled.filter((answer) => answer !== null);

    if (answers.length === 0) {
      reply(response, 202);

      return;
    }

    reply(response, 200, jsonValue.parse(Array.isArray(body) ? answers : answers[0]));
  };

  const handle = async (request: IncomingMessage, response: ServerResponse) => {
    try {
      await serve(request, response);
    } catch (error) {
      reply(response, 500, { error: error instanceof Error ? error.message : "mock failed" });
    }
  };

  const server = createServer((request, response) => {
    void handle(request, response);
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const { port } = z.object({ port: z.number() }).parse(server.address());
  base = `http://127.0.0.1:${port}`;

  return {
    base,
    calls,
    close: async () => {
      server.close();
      await once(server, "close");
    },
    url: `${base}/mcp`,
  };
};

export type MockMcp = Awaited<ReturnType<typeof startMockMcp>>;
