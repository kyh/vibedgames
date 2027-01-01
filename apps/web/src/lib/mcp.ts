import type { JsonValue } from "@repo/contract/json";
import type { ORPCContext } from "@repo/service/orpc";
import { MAX_RPC_BODY_BYTES } from "@repo/service/generate/limits";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import type { JsonSchema, JsonSchemaConverter } from "@orpc/json-schema";
import { SmartCoercionHandlerPlugin } from "@orpc/json-schema";
import { McpRegistrar } from "@orpc/mcp";
import type { AnyProcedure } from "@orpc/server";
import { onError } from "@orpc/server";
import { ZodToJsonSchemaConverter } from "@orpc/zod";
import { getRequiredScope } from "@repo/contract/base";
import { CONNECTOR_OAUTH_SCOPES } from "@repo/contract/auth/oauth-scopes";
import { createResourceServerChallenge } from "@better-auth/oauth-provider";
import { APIError } from "better-auth/api";
import { createInsufficientScopeError } from "better-auth/oauth2";
import { z } from "zod";

import { jsonError } from "#/lib/json-error.ts";
import { refuseUnknownArguments } from "#/lib/mcp-arguments.ts";
import type { McpApps } from "#/lib/mcp-gallery.ts";
import { registerApps } from "#/lib/mcp-gallery.ts";
import { guideErrors } from "#/lib/mcp-guidance.ts";
import { withPicture } from "#/lib/mcp-pictures.ts";
import { registerSkills } from "#/lib/mcp-skills.ts";
import { asTaskResult, registerTasks, TASK_METHODS, TASKS_EXTENSION } from "#/lib/mcp-tasks.ts";
import type { McpContext, Skill } from "#/lib/mcp-tools.ts";
import { TASK_TOOLS, tools } from "#/lib/mcp-tools.ts";
import { isCrossOrigin, reportFaults } from "#/lib/orpc-handler.ts";

/**
 * One address this server answers at. Every address shares the transport, the
 * sign-in checks, the skills extension and the gallery; a surface says what
 * differs: which tools it lists and what it tells the agent about them.
 */
export interface McpSurface {
  instructions: string;
  /** Its pathname, which is also the OAuth resource its tokens are issued for. */
  path: `/mcp${string}`;
  /** Rewords each tool and argument description, for a surface without some of the tools they name. */
  reword?: (text: string) => string;
  tools: Readonly<Record<string, AnyProcedure>>;
}

const converters = [new ZodToJsonSchemaConverter()];

const jsonSchema = z.custom<JsonSchema>();

const rewording = (reword: (text: string) => string) =>
  converters.map<JsonSchemaConverter>((converter) => ({
    condition: (schema, direction) => converter.condition(schema, direction),
    convert: (schema, direction) => {
      const [converted, optional] = converter.convert(schema, direction);

      const reworded = jsonSchema.parse(
        JSON.parse(JSON.stringify(converted), (key, value: JsonValue) => {
          const text = z.string().safeParse(value);

          return key === "description" && text.success ? reword(text.data) : value;
        }),
      );

      return [reworded, optional];
    },
  }));

const API_KEY_HINT =
  "Connect with OAuth, or send an API key as `Authorization: Bearer vg_…`; create one at www.vibedgames.com/settings.";

const CHALLENGE_SCOPES = ["profile", "offline_access", ...CONNECTOR_OAUTH_SCOPES];

const challengeResponse = (
  request: Request,
  path: McpSurface["path"],
  error: Parameters<typeof createResourceServerChallenge>[0],
) => {
  const resource = `${new URL(request.url).origin}${path}`;

  const challenge = createResourceServerChallenge(error, resource, {
    challengeScopes: CHALLENGE_SCOPES,
  });

  if (!challenge) {
    throw error;
  }

  const headers = new Headers(challenge.headers);
  headers.set("content-type", "application/json");

  return Response.json(
    { error: { code: -32_000, message: challenge.message }, id: null, jsonrpc: "2.0" },
    { headers, status: challenge.statusCode },
  );
};

const unauthorized = (request: Request, path: McpSurface["path"]) => {
  const response = challengeResponse(
    request,
    path,
    new APIError("UNAUTHORIZED", { message: API_KEY_HINT }),
  );

  const challenge = response.headers.get("www-authenticate");

  if (challenge !== null && challenge !== "" && request.headers.has("authorization")) {
    response.headers.set("www-authenticate", `${challenge}, error="invalid_token"`);
  }

  return response;
};

const rpcRequest = z.looseObject({
  method: z.string(),
  params: z
    .looseObject({
      _meta: z
        .looseObject({
          "io.modelcontextprotocol/clientCapabilities": z.looseObject({
            extensions: z.record(z.string(), z.unknown()).optional(),
          }),
        })
        .optional()
        .catch(undefined),
      arguments: z
        .looseObject({ wait_seconds: z.number().optional().catch(undefined) })
        .optional()
        .catch(undefined),
      name: z.string().optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
});

type RpcRequest = z.infer<typeof rpcRequest>;

type ToolScopes = ReadonlyMap<string, ReturnType<typeof getRequiredScope>>;

const readJson = (body: Uint8Array) => {
  try {
    return z.json().parse(JSON.parse(new TextDecoder().decode(body)));
  } catch {
    return null;
  }
};

const parseMessages = (body: Uint8Array | undefined) => {
  const parsed = body ? readJson(body) : null;

  return (Array.isArray(parsed) ? parsed : [parsed]).flatMap((message) => {
    const request = rpcRequest.safeParse(message);

    return request.success ? [request.data] : [];
  });
};

const scopedName = ({ method, params }: RpcRequest) => {
  if (TASK_METHODS.has(method)) {
    return "job_status";
  }

  return method === "tools/call" ? params?.name : undefined;
};

const requiredScopes = (messages: readonly RpcRequest[], toolScopes: ToolScopes) =>
  messages.flatMap((message) => {
    const name = scopedName(message);
    const scope = name === undefined ? undefined : toolScopes.get(name);

    return scope ? [scope] : [];
  });

const isTaskCall = (messages: readonly RpcRequest[], toolScopes: ToolScopes) => {
  const [message, ...rest] = messages;

  const name = message?.method === "tools/call" ? message.params?.name : undefined;

  const extensions =
    message?.params?._meta?.["io.modelcontextprotocol/clientCapabilities"].extensions;

  return (
    rest.length === 0 &&
    name !== undefined &&
    TASK_TOOLS.has(name) &&
    toolScopes.has(name) &&
    message?.params?.arguments?.wait_seconds !== 0 &&
    extensions?.[TASKS_EXTENSION] !== undefined
  );
};

const missingScope = (required: readonly string[], granted: readonly string[]) =>
  required.find((scope) => !granted.includes(scope)) ?? null;

const securitySchemes = (scope: ReturnType<typeof getRequiredScope>) =>
  scope ? [{ scopes: [scope], type: "oauth2" }] : [{ type: "noauth" }];

const serverInfo = {
  icons: [
    {
      mimeType: "image/svg+xml",
      sizes: ["any"],
      src: "https://www.vibedgames.com/favicon/favicon.svg",
    },
    {
      mimeType: "image/png",
      sizes: ["96x96"],
      src: "https://www.vibedgames.com/favicon/favicon-96x96.png",
    },
    {
      mimeType: "image/png",
      sizes: ["192x192"],
      src: "https://www.vibedgames.com/favicon/web-app-manifest-192x192.png",
    },
    {
      mimeType: "image/png",
      sizes: ["512x512"],
      src: "https://www.vibedgames.com/favicon/web-app-manifest-512x512.png",
    },
  ],
  name: "vibedgames",
  title: "Vibedgames",
  version: "1.1.0",
  websiteUrl: "https://www.vibedgames.com",
};

const instructions = [
  "Vibedgames is a game studio for agents: skills, asset generation and Blender for any game, plus playtests and hosting at {slug}.vibedgames.com for web builds. Every tool is for a game the user is building; do not call one for an image, video or audio request that has nothing to do with a game.",
  "Call `skills` with name `game-playbook` for the build order and `game-review` before publishing. Use the connected tools for hosted work. Check each tool’s input schema for the arguments it accepts.",
  "Before building an effect or tuning how something feels, call references_search: it holds prefabs (finished code, such as effects, to copy into a three.js or Phaser game), rigged 3D models to load and captures of games to study. references_get opens one, with its frames as a picture.",
  "For iOS and Android packaging and signing, read the distribute skill for local steps.",
  "Assets chain, each step's output URL the next one's input. 2D sprites: generate_image, then generate_remove_background; animated by generate_video then asset_video_to_sheet, or as a pose board by asset_sprite_prompt, generate_image, asset_slice_spritesheet, then asset_pack_spritesheet. 3D characters: built in Blender code from pictures (the blender skill's character reference), exported, then blender_decimate with drop_hidden, blender_project_texture with by_part and the pictures, blender_rig with that export as parts_url, and asset_optimize; generate_3d is the fallback. Props: generate_3d, then asset_optimize. Audio: generate_sound, generate_music or generate_speech, then asset_audio_master.",
  "For custom 3D work read the blender skill. Use blender_session, blender_execute_code or blender_import_asset, blender_get_scene_info and blender_preview, then blender_export. Use job_status with job_id for Blender, asset and test jobs, or endpoint_id and request_id for generations.",
  "To test a build, call generate_upload, PUT the game tar archive to `uploadUrl` with the returned headers and pass `fileUrl` as `archive_url` to `check` or `playtest_run`. For an uninstrumented canvas build use `check` with `canvas`. Scripted and goal-directed play require both __GAME_DIAGNOSTICS__ and __GAME_TEST_HOOKS__ in test mode. Use `deploy` to publish when requested.",
  "Large files never ride a tool call: PUT them to the upload URL a tool returns.",
  "When a tool here is broken in a way only a code change can fix, call report_issue once so its developers see it, then carry on.",
].join(" ");

const registrarOf = ({ reword, tools: served }: McpSurface) =>
  new McpRegistrar(served, {
    clientInterceptors: [guideErrors, onError(reportFaults), refuseUnknownArguments],
    converters: reword ? rewording(reword) : converters,
    plugins: [new SmartCoercionHandlerPlugin({ converters })],
  });

const createVibedgamesMcpHandler = (
  surface: McpSurface,
  registrar: ReturnType<typeof registrarOf>,
  toolScopes: ToolScopes,
  context: McpContext,
  apps: McpApps,
) =>
  createMcpHandler(async () => {
    const server = new McpServer(serverInfo, { instructions: surface.instructions });
    const { tools: registered } = await registrar.register(server, { context });

    for (const [name, tool] of Object.entries(registered)) {
      tool.update({
        _meta: { ...tool._meta, securitySchemes: securitySchemes(toolScopes.get(name)) },
      });

      if (surface.reword && tool.description !== undefined) {
        tool.update({ description: surface.reword(tool.description) });
      }
    }

    const open = registered.references_get;

    if (open) {
      const { executor } = open;
      open.update({
        callback: async (input, call) => await withPicture(await executor(input, call), context.r2),
      });
    }

    registerSkills(server, context.skills);
    registerApps(server, apps);

    if (Object.keys(surface.tools).some((name) => TASK_TOOLS.has(name))) {
      registerTasks(server, context);
    }

    return server;
  });

const withoutCookies = (headers: Headers) => {
  const bearerOnly = new Headers(headers);
  bearerOnly.delete("cookie");

  return bearerOnly;
};

const readCapped = async (stream: ReadableStream<unknown>, limit: number) => {
  const chunks: Uint8Array[] = [];
  let size = 0;

  for await (const value of stream) {
    if (!(value instanceof Uint8Array)) {
      return null;
    }

    size += value.byteLength;

    if (size > limit) {
      return null;
    }

    chunks.push(value);
  }

  const body = new Uint8Array(size);
  let offset = 0;

  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return body;
};

const tooLarge = () => jsonError(413, "PAYLOAD_TOO_LARGE", "Request body is too large.");

type McpEndpoint = (
  request: Request,
  createContext: (headers: Headers) => Promise<ORPCContext>,
  skills: readonly Skill[],
  apps: McpApps,
) => Promise<Response>;

/**
 * The request handler of one surface. Credentials are bearer-only: the cookie
 * is dropped before the context is built, so a page on a same-site game
 * subdomain cannot ride a signed-in user's session into a tool call. The
 * `Origin` check is MCP's own DNS-rebinding guard and matches `/api/orpc`'s.
 */
export const createMcpEndpoint = (surface: McpSurface) => {
  const registrar = registrarOf(surface);

  const toolScopes: ToolScopes = new Map(
    Object.entries(surface.tools).map(([name, tool]) => [name, getRequiredScope(tool)]),
  );

  const endpoint: McpEndpoint = async (request, createContext, skills, apps) => {
    if (request.method !== "POST") {
      return new Response(null, { headers: { allow: "POST" }, status: 405 });
    }

    if (isCrossOrigin(request)) {
      return jsonError(403, "FORBIDDEN", "Cross-origin request blocked.");
    }

    if (Number(request.headers.get("content-length") ?? 0) > MAX_RPC_BODY_BYTES) {
      return tooLarge();
    }

    const body = request.body ? await readCapped(request.body, MAX_RPC_BODY_BYTES) : undefined;

    if (body === null) {
      return tooLarge();
    }

    // WARNING: drop the cookie: a game page is same-site, so a session cookie must never sign a tool call.
    const headers = withoutCookies(request.headers);
    const context = await createContext(headers);
    const messages = parseMessages(body);
    const required = requiredScopes(messages, toolScopes);

    if (!context.session && (headers.has("authorization") || required.length > 0)) {
      return unauthorized(request, surface.path);
    }

    const lacking = context.oauthScopes ? missingScope(required, context.oauthScopes) : null;

    if (lacking !== null && lacking !== "" && context.oauthScopes) {
      const scopes = [...new Set([...context.oauthScopes, lacking])];

      return challengeResponse(
        request,
        surface.path,
        createInsufficientScopeError(scopes, `this app was not granted the ${lacking} scope`),
      );
    }

    const secret = context.signing?.secret;
    const userId = context.session?.user.id;

    const taskMode =
      secret !== undefined && userId !== undefined && isTaskCall(messages, toolScopes);

    const handler = createVibedgamesMcpHandler(
      surface,
      registrar,
      toolScopes,
      { ...context, skills, taskMode },
      apps,
    );

    const response = await handler.fetch(
      new Request(request.url, { body, headers, method: request.method }),
    );

    return taskMode ? await asTaskResult(response, { secret, userId }) : response;
  };

  return endpoint;
};

/** `/mcp`: every tool. What ChatGPT, Claude Code and any client set up by hand connects to. */
export const handleMcpRequest = createMcpEndpoint({ instructions, path: "/mcp", tools });
