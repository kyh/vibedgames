import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, before, describe, test } from "node:test";

import { z } from "zod";

import { exampleOf, jsonObject, parseJson } from "../src/json.ts";
import type { Json } from "../src/json.ts";
import { startMockMcp } from "../src/mock-mcp.ts";
import type { MockMcp } from "../src/mock-mcp.ts";

const deploySchema = {
  properties: {
    bundle_upload: { anyOf: [{ type: "object" }, { type: "null" }] },
    deployment_id: { type: "string" },
    file_count: { minimum: -9_007_199_254_740_991, type: "integer" },
    published: { type: "boolean" },
    url: { type: ["string", "null"] },
  },
  required: ["bundle_upload", "deployment_id", "file_count", "published", "url"],
  type: "object",
};

const TOOLS: Json[] = [
  {
    description: "Deploys a game.",
    inputSchema: { type: "object" },
    name: "deploy",
    outputSchema: deploySchema,
  },
  {
    description: "Generates game images.",
    inputSchema: { type: "object" },
    name: "generate_image",
  },
  { description: "The skills.", inputSchema: { type: "object" }, name: "skills" },
];

const rpcRequest = z
  .object({ id: z.number().nullable().default(null), method: z.string() })
  .loose();

const toolResult = z.object({
  content: z.array(z.object({ text: z.string(), type: z.string() })),
  structuredContent: jsonObject.optional(),
});

const upstreamMethods: string[] = [];

const upstream = createServer((request, response) => {
  let body = "";

  request.on("data", (chunk: Buffer) => {
    body += chunk.toString("utf-8");
  });

  request.on("end", () => {
    const { id, method } = rpcRequest.parse(parseJson(body));
    upstreamMethods.push(method);

    const result: Json =
      method === "tools/list"
        ? { tools: TOOLS }
        : { content: [{ text: "real skills", type: "text" }] };

    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(`event: message\ndata: ${JSON.stringify({ id, jsonrpc: "2.0", result })}\n\n`);
  });
});

let mock: MockMcp;

const rpc = async (method: string, params: Json) => {
  const response = await fetch(mock.url, {
    body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
    headers: { "content-type": "application/json" },
    method: "POST",
  });

  const text = await response.text();

  return z.object({ result: jsonObject }).parse(parseJson(text)).result;
};

before(async () => {
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");

  const { port } = z.object({ port: z.number() }).parse(upstream.address());
  mock = await startMockMcp(`http://127.0.0.1:${port}/mcp`);
});

after(async () => {
  await mock.close();
  upstream.close();
});

describe("mock MCP", () => {
  test("lists the real server's tools", async () => {
    const result = await rpc("tools/list", {});

    assert.deepEqual(result.tools, TOOLS);
  });

  test("records a deploy and answers it in the tool's output shape, never upstream", async () => {
    const forwarded = upstreamMethods.length;
    const raw = await rpc("tools/call", { arguments: { bundle: true, slug: "x" }, name: "deploy" });
    const structured = toolResult.parse(raw).structuredContent ?? {};

    assert.deepEqual(Object.keys(structured).toSorted(), deploySchema.required.toSorted());
    assert.equal(structured.file_count, 0);
    assert.ok(jsonObject.safeParse(structured.bundle_upload).success);
    assert.equal(upstreamMethods.length, forwarded);
    assert.deepEqual(mock.calls.at(-1), { arguments: { bundle: true, slug: "x" }, name: "deploy" });
  });

  test("answers generation with a placeholder it serves itself", async () => {
    const raw = await rpc("tools/call", {
      arguments: { prompt: "knight" },
      name: "generate_image",
    });

    const [content] = toolResult.parse(raw).content;
    const url = /http:\/\/127\.0\.0\.1:\d+\/files\/eval\.png/u.exec(content?.text ?? "")?.[0] ?? "";

    const image = await fetch(url);
    const bytes = await image.arrayBuffer();

    assert.equal(image.headers.get("content-type"), "image/png");
    assert.ok(bytes.byteLength > 0);
  });

  test("passes skills through to the real server", async () => {
    const raw = await rpc("tools/call", { arguments: {}, name: "skills" });

    assert.deepEqual(toolResult.parse(raw).content, [{ text: "real skills", type: "text" }]);
    assert.equal(upstreamMethods.at(-1), "tools/call");
  });
});

describe("exampleOf", () => {
  test("fills required fields, nulls nullable ones and keeps integers non-negative", () => {
    assert.deepEqual(exampleOf(deploySchema), {
      bundle_upload: null,
      deployment_id: "eval",
      file_count: 0,
      published: false,
      url: null,
    });
  });
});
