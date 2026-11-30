import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, describe, test } from "node:test";
import { startD1 } from "@repo/service/d1.test-utils";
import type { JsonValue } from "@repo/contract/json";
import { getRequiredScope } from "@repo/contract/base";
import type { ORPCContext } from "@repo/service/orpc";
import { createAuth } from "@repo/service/identity/auth";
import { MAX_RPC_BODY_BYTES } from "@repo/service/generate/limits";
import { z } from "zod";

import { handleMcpRequest } from "./mcp";
import type { McpApps } from "./mcp-gallery";
import type { McpProfile } from "./mcp-profiles";
import { GALLERY_URI } from "./mcp-gallery-schema";
import type { Skill } from "./mcp-tools";
import { MEDIA_MODELS, tools as mcpTools } from "./mcp-tools";

const { close, db } = await startD1();

after(close);

const auth = createAuth({ baseURL: "http://localhost:3000", db, secret: "test-secret" });

type Session = NonNullable<ORPCContext["session"]>;

const now = new Date(0);

const signedIn: Session = {
  session: {
    createdAt: now,
    expiresAt: now,
    id: "session-1",
    ipAddress: null,
    token: "apikey:key-1",
    updatedAt: now,
    userAgent: null,
    userId: "user_1",
  },
  user: {
    banned: false,
    createdAt: now,
    email: "dev@vibedgames.local",
    emailVerified: true,
    id: "user_1",
    name: "Dev",
    role: "user",
    updatedAt: now,
  },
};

const contextWith =
  (session: Session | null, seen: Headers[] = [], oauthScopes: readonly string[] | null = null) =>
  async (headers: Headers) => {
    seen.push(headers);

    return await Promise.resolve<ORPCContext>({
      auth,
      billing: undefined,
      db,
      decision: undefined,
      headers,
      media: undefined,
      oauthScopes,
      productionURL: undefined,
      r2: undefined,
      session,
      sendsEmail: false,
      signing: undefined,
    });
  };

const skills: Skill[] = [
  {
    content: "---\nname: phaser\n---\nBuild 2D games.",
    description: "2D games",
    files: [{ content: "# Scenes", path: "references/scenes.md" }],
    frontmatter: { description: "2D games", metadata: { version: "1" }, name: "phaser" },
    name: "phaser",
  },
  {
    content: "---\nname: deploy\n---\nShip it.",
    description: "Ship a game",
    files: [],
    frontmatter: { description: "Ship a game", name: "deploy" },
    name: "deploy",
  },
];

const apps: McpApps = { gallery: "<!doctype html><title>gallery</title>" };

const oauthSession: Session = {
  ...signedIn,
  session: { ...signedIn.session, token: "oauth:token-1" },
};

let nextId = 1;

interface RpcOptions {
  headers?: Record<string, string>;
  oauthScopes?: readonly string[] | null;
  profile?: McpProfile;
  session?: Session | null;
  seen?: Headers[];
  served?: readonly Skill[];
}

const PATHS = { claude: "/mcp/claude", full: "/mcp" } as const satisfies Record<McpProfile, string>;

const rpc = async (
  method: string,
  params: { [key: string]: JsonValue },
  {
    headers = {},
    oauthScopes = null,
    profile = "full",
    session = signedIn,
    seen = [],
    served = skills,
  }: RpcOptions = {},
) => {
  const request = new Request(`https://vibedgames.com${PATHS[profile]}`, {
    body: JSON.stringify({ id: (nextId += 1), jsonrpc: "2.0", method, params }),
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      "mcp-protocol-version": "2025-06-18",
      ...headers,
    },
    method: "POST",
  });

  const response = await handleMcpRequest(
    request,
    contextWith(session, seen, oauthScopes),
    served,
    apps,
    profile,
  );

  const text = await response.text();

  const json = text.startsWith("{")
    ? text
    : text
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length))
        .join("");

  return { body: json ? z.looseObject({}).parse(JSON.parse(json)) : {}, response };
};

const toolSchema = z.looseObject({
  annotations: z.looseObject({}).optional(),
  description: z.string().optional(),
  name: z.string(),
  title: z.string().optional(),
});

const listTools = async (profile: McpProfile = "full") => {
  const { body } = await rpc("tools/list", {}, { profile });

  return z.object({ result: z.object({ tools: z.array(toolSchema) }) }).parse(body).result.tools;
};

const callResult = z.object({
  result: z.looseObject({
    content: z.array(z.looseObject({ text: z.string().optional() })),
    isError: z.boolean().optional(),
    structuredContent: z.unknown().optional(),
  }),
});

describe("mcp endpoint", () => {
  test("initializes as vibedgames with instructions", async () => {
    const { body, response } = await rpc("initialize", {
      capabilities: {},
      clientInfo: { name: "test", version: "1.0.0" },
      protocolVersion: "2025-06-18",
    });

    assert.strictEqual(response.status, 200);

    const { result } = z
      .object({
        result: z.looseObject({
          instructions: z.string(),
          serverInfo: z.looseObject({ name: z.string() }),
        }),
      })
      .parse(body);

    assert.strictEqual(result.serverInfo.name, "vibedgames");
    assert.match(result.instructions, /Authorization: Bearer vg_/u);
  });

  test("names each tool for its vg command, spaces as underscores", async () => {
    const tools = await listTools();
    const names = tools.map((tool) => tool.name).toSorted();
    assert.deepStrictEqual(
      names,
      [
        "credits",
        "credits_redeem",
        "deploy",
        "deployments",
        "deployments_delete",
        "fork",
        "games_browse",
        "generate_docs",
        "generate_models",
        "generate_pricing",
        "generate",
        "generate_schema",
        "generate_status",
        "generate_upload",
        "skills",
        "whoami",
        "generate_animate_3d",
        "generate_3d",
        "generate_image",
        "generate_music",
        "generate_sound",
        "generate_speech",
        "generate_video",
        "generate_remove_background",
      ].toSorted(),
    );
  });

  test("marks reads read-only and the delete destructive", async () => {
    const tools = await listTools();
    const byName = new Map(tools.map((tool) => [tool.name, tool]));

    for (const name of [
      "whoami",
      "credits",
      "deployments",
      "fork",
      "games_browse",
      "skills",
      "generate_models",
    ]) {
      assert.strictEqual(byName.get(name)?.annotations?.readOnlyHint, true, name);
    }

    assert.strictEqual(byName.get("deployments_delete")?.annotations?.destructiveHint, true);
    assert.strictEqual(byName.get("deploy")?.annotations?.destructiveHint, true);

    for (const name of ["generate", "generate_image", "deploy", "credits_redeem"]) {
      assert.strictEqual(byName.get(name)?.annotations?.readOnlyHint, false, name);
    }
  });

  test("gives every tool a title, in its annotations too, and explicit read-only, destructive and open-world hints", async () => {
    for (const tool of await listTools()) {
      assert.ok(tool.title !== undefined && tool.title !== "", `${tool.name} has no title`);

      const hints = z
        .object({
          destructiveHint: z.boolean(),
          openWorldHint: z.boolean(),
          readOnlyHint: z.boolean(),
          title: z.literal(tool.title),
        })
        .safeParse(tool.annotations);

      assert.ok(
        hints.success,
        `${tool.name} lacks an explicit hint: ${JSON.stringify(tool.annotations)}`,
      );
    }
  });

  test("points games_browse at the gallery view, for the model and the view alike", async () => {
    const tools = z
      .array(z.looseObject({ _meta: z.looseObject({}).optional(), name: z.string() }))
      .parse(await listTools());

    const meta = tools.find((tool) => tool.name === "games_browse")?._meta;
    assert.deepStrictEqual(meta?.ui, { resourceUri: GALLERY_URI, visibility: ["model", "app"] });
    assert.strictEqual(meta?.["ui/resourceUri"], GALLERY_URI);
  });

  test("serves the gallery view as an MCP App resource", async () => {
    const { body } = await rpc("resources/read", { uri: GALLERY_URI }, { session: null });

    const [content, ...rest] = z
      .object({ result: z.object({ contents: z.array(z.looseObject({})) }) })
      .parse(body).result.contents;

    assert.deepStrictEqual(rest, []);
    assert.deepStrictEqual(content, {
      _meta: {
        ui: {
          csp: {
            connectDomains: [],
            frameDomains: [],
            resourceDomains: ["https://www.vibedgames.com"],
          },
          prefersBorder: true,
        },
      },
      mimeType: "text/html;profile=mcp-app",
      text: apps.gallery,
      uri: GALLERY_URI,
    });
  });

  test("browses games anonymously, as text for the model and structured content for the view", async () => {
    const { body } = await rpc(
      "tools/call",
      { arguments: { tag: "camera" }, name: "games_browse" },
      { session: null },
    );

    const { result } = callResult.parse(body);
    assert.notStrictEqual(result.isError, true);

    const { games } = z
      .object({ games: z.array(z.object({ playUrl: z.string(), slug: z.string() })) })
      .parse(result.structuredContent);

    assert.deepStrictEqual(
      games.map((game) => game.slug),
      ["flappy-dragons", "pacman", "pong"],
    );
    assert.strictEqual(games[0]?.playUrl, "https://flappy-dragons.vibedgames.com");
    assert.match(result.content[0]?.text ?? "", /flappy-dragons/u);
  });

  test("lists the skills, and serves one by name", async () => {
    const all = await rpc("tools/call", { arguments: {}, name: "skills" });
    const listed = callResult.parse(all.body);
    assert.deepStrictEqual(listed.result.structuredContent, {
      skills: [
        { description: "2D games", name: "phaser" },
        { description: "Ship a game", name: "deploy" },
      ],
    });
    const named = await rpc("tools/call", { arguments: { name: "deploy" }, name: "skills" });
    const one = callResult.parse(named.body);
    assert.deepStrictEqual(one.result.structuredContent, {
      content: "---\nname: deploy\n---\nShip it.",
      description: "Ship a game",
      name: "deploy",
    });
    const unknown = await rpc("tools/call", { arguments: { name: "nope" }, name: "skills" });
    const missing = callResult.parse(unknown.body);
    assert.strictEqual(missing.result.isError, true);
    assert.match(missing.result.content[0]?.text ?? "", /NOT_FOUND/u);
  });

  test("declares the skills extension", async () => {
    const { body } = await rpc("initialize", {
      capabilities: {},
      clientInfo: { name: "test", version: "1.0.0" },
      protocolVersion: "2025-06-18",
    });

    const { result } = z
      .object({ result: z.object({ capabilities: z.looseObject({}) }).loose() })
      .parse(body);

    assert.deepStrictEqual(result.capabilities.extensions, {
      "io.modelcontextprotocol/skills": {},
      "io.modelcontextprotocol/tasks": {},
    });
    assert.ok(result.capabilities.resources !== undefined);
  });

  test("lists every skill with each of its files' digest and size", async () => {
    const { body } = await rpc("skills/list", {});

    const { result } = z
      .object({ result: z.object({ skills: z.array(z.looseObject({})) }).loose() })
      .parse(body);

    const [phaser] = result.skills;
    assert.strictEqual(phaser?.uri, "skill://phaser/SKILL.md");
    assert.deepStrictEqual(phaser?.frontmatter, skills[0]?.frontmatter);

    const files = z
      .array(z.object({ digest: z.string(), size: z.number(), uri: z.string() }))
      .parse(phaser?.resources);

    assert.deepStrictEqual(
      files.map((file) => file.uri),
      ["skill://phaser/SKILL.md", "skill://phaser/references/scenes.md"],
    );
    assert.strictEqual(files[1]?.size, "# Scenes".length);
    assert.match(files[1]?.digest ?? "", /^sha256:[0-9a-f]{64}$/u);
  });

  test("gets one skill by its SKILL.md URI, and refuses another", async () => {
    const { body } = await rpc("skills/get", { uri: "skill://deploy/SKILL.md" });

    const { result } = z
      .object({ result: z.object({ skill: z.looseObject({}) }).loose() })
      .parse(body);

    assert.strictEqual(result.skill.uri, "skill://deploy/SKILL.md");
    const missing = await rpc("skills/get", { uri: "skill://nope/SKILL.md" });

    const { error } = z
      .object({ error: z.object({ code: z.number() }).loose() })
      .parse(missing.body);

    assert.strictEqual(error.code, -32_602);
  });

  test("serves each skill file as a resource", async () => {
    const listed = await rpc("resources/list", {});

    const { result } = z
      .object({ result: z.object({ resources: z.array(z.looseObject({ uri: z.string() })) }) })
      .parse(listed.body);

    assert.deepStrictEqual(
      result.resources.map((resource) => resource.uri),
      [
        "skill://phaser/SKILL.md",
        "skill://phaser/references/scenes.md",
        "skill://deploy/SKILL.md",
        GALLERY_URI,
      ],
    );
    const read = await rpc("resources/read", { uri: "skill://phaser/references/scenes.md" });

    const { contents } = z
      .object({ result: z.object({ contents: z.array(z.looseObject({})) }) })
      .parse(read.body).result;

    assert.deepStrictEqual(contents, [
      { mimeType: "text/markdown", text: "# Scenes", uri: "skill://phaser/references/scenes.md" },
    ]);
  });

  test("asks generate_3d for a prompt or an image", async () => {
    const { body } = await rpc("tools/call", { arguments: {}, name: "generate_3d" });
    const { result } = callResult.parse(body);
    assert.strictEqual(result.isError, true);
    assert.match(result.content[0]?.text ?? "", /prompt or an image_url/u);
  });

  test("asks generate_animate_3d for at least one clip", async () => {
    const { body } = await rpc("tools/call", {
      arguments: { animation_action_ids: [], model_url: "https://example.com/knight.glb" },
      name: "generate_animate_3d",
    });

    const { result } = callResult.parse(body);
    assert.strictEqual(result.isError, true);
  });

  test("runs the defaults the model-catalog skill names", async () => {
    const skill = await readFile(
      new URL("../../../../plugins/vibedgames/skills/model-catalog/SKILL.md", import.meta.url),
      "utf-8",
    );

    const table = skill.split("## Defaults")[1]?.split("\n## ")[0] ?? "";

    const named = [...table.matchAll(/^\|[^|]+\|\s*`(?<id>[^`]+)`\s*\|$/gmu)].map(
      (match) => match.groups?.id ?? "",
    );

    assert.deepStrictEqual(
      named.toSorted((a, b) => a.localeCompare(b)),
      Object.values(MEDIA_MODELS)
        .flat()
        .toSorted((a, b) => a.localeCompare(b)),
    );
  });

  test("never names the media provider in what an agent reads", async () => {
    const { body } = await rpc("initialize", {
      capabilities: {},
      clientInfo: { name: "test", version: "1.0.0" },
      protocolVersion: "2025-06-18",
    });

    const text = JSON.stringify([body, await listTools()]);
    assert.doesNotMatch(text, /\bfal\b(?!-)/iu);
  });

  test("lets an anonymous client initialize, list tools and read skills", async () => {
    const init = await rpc(
      "initialize",
      {
        capabilities: {},
        clientInfo: { name: "test", version: "1.0.0" },
        protocolVersion: "2025-06-18",
      },
      { session: null },
    );

    assert.strictEqual(init.response.status, 200);
    const list = await rpc("tools/list", {}, { session: null });
    assert.strictEqual(list.response.status, 200);
    const call = await rpc("tools/call", { arguments: {}, name: "skills" }, { session: null });
    assert.strictEqual(call.response.status, 200);
    const { result } = callResult.parse(call.body);
    assert.notStrictEqual(result.isError, true);
    assert.match(JSON.stringify(result), /phaser/u);
  });

  test("declares which tools need OAuth and which run anonymously", async () => {
    const tools = z
      .array(
        z.looseObject({ _meta: z.looseObject({ securitySchemes: z.unknown() }), name: z.string() }),
      )
      .parse(await listTools());

    const schemes = new Map(tools.map((tool) => [tool.name, tool._meta.securitySchemes]));
    assert.deepStrictEqual(schemes.get("skills"), [{ type: "noauth" }]);
    assert.deepStrictEqual(schemes.get("games_browse"), [{ type: "noauth" }]);
    assert.deepStrictEqual(schemes.get("deployments"), [
      { scopes: ["games:read"], type: "oauth2" },
    ]);
  });

  test("answers an anonymous call to a tool that needs an account with the protected-resource challenge", async () => {
    const { body, response } = await rpc(
      "tools/call",
      { arguments: {}, name: "deployments" },
      { session: null },
    );

    assert.strictEqual(response.status, 401);
    const challenge = response.headers.get("www-authenticate") ?? "";
    assert.match(
      challenge,
      /^Bearer resource_metadata="https:\/\/vibedgames\.com\/\.well-known\/oauth-protected-resource\/mcp"/u,
    );
    assert.match(challenge, /scope="[^"]*\bgames:write\b[^"]*"/u);
    assert.match(JSON.stringify(body), /OAuth/u);
  });

  test("marks a refused credential as an invalid token", async () => {
    const { response } = await rpc(
      "tools/call",
      { arguments: {}, name: "deployments" },
      { headers: { authorization: "Bearer not-a-token" }, session: null },
    );

    assert.strictEqual(response.status, 401);
    const challenge = response.headers.get("www-authenticate") ?? "";
    assert.match(challenge, /resource_metadata="[^"]+"/u);
    assert.match(challenge, /error="invalid_token"/u);
  });

  test("challenges a batch that calls a tool needing an account", async () => {
    const request = new Request("https://vibedgames.com/mcp", {
      body: JSON.stringify([
        { id: 1, jsonrpc: "2.0", method: "tools/list", params: {} },
        { id: 2, jsonrpc: "2.0", method: "tools/call", params: { arguments: {}, name: "deploy" } },
      ]),
      headers: {
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        "mcp-protocol-version": "2025-06-18",
      },
      method: "POST",
    });

    const response = await handleMcpRequest(request, contextWith(null), skills, apps, "full");
    assert.strictEqual(response.status, 401);
  });

  test("sends no error to a request without a credential", async () => {
    const { response } = await rpc(
      "tools/call",
      { arguments: {}, name: "deployments" },
      { session: null },
    );

    assert.doesNotMatch(response.headers.get("www-authenticate") ?? "", /error=/u);
  });

  test("answers a tool outside the token's scopes with an insufficient_scope challenge", async () => {
    const { response } = await rpc(
      "tools/call",
      { arguments: {}, name: "deployments_delete" },
      { oauthScopes: ["profile", "games:read"], session: oauthSession },
    );

    assert.strictEqual(response.status, 403);
    const challenge = response.headers.get("www-authenticate") ?? "";
    assert.match(challenge, /error="insufficient_scope"/u);
    assert.match(challenge, /scope="profile games:read games:write"/u);
  });

  test("names a scope for every tool that reaches the API", () => {
    const unscoped = Object.entries(mcpTools)
      .filter(([, tool]) => getRequiredScope(tool) === undefined)
      .map(([name]) => name);

    assert.deepStrictEqual(unscoped, ["games_browse", "skills"]);
  });

  test("runs a tool inside the token's scopes", async () => {
    const { body, response } = await rpc(
      "tools/call",
      { arguments: {}, name: "whoami" },
      { oauthScopes: ["profile"], session: oauthSession },
    );

    assert.strictEqual(response.status, 200);
    assert.notStrictEqual(callResult.parse(body).result.isError, true);
  });

  test("runs a signed-in call through the procedure", async () => {
    const { body } = await rpc("tools/call", { arguments: {}, name: "whoami" });
    const { result } = callResult.parse(body);
    assert.notStrictEqual(result.isError, true);
    assert.deepStrictEqual(result.structuredContent, {
      email: "dev@vibedgames.local",
      id: "user_1",
      name: "Dev",
      role: "user",
    });
  });

  test("builds the context without the cookie", async () => {
    const seen: Headers[] = [];
    await rpc(
      "tools/list",
      {},
      {
        headers: { authorization: "Bearer vg_test", cookie: "better-auth.session_token=abc" },
        seen,
      },
    );
    assert.strictEqual(seen[0]?.get("cookie"), null);
    assert.strictEqual(seen[0]?.get("authorization"), "Bearer vg_test");
  });

  test("answers every method but POST with 405", async () => {
    const responses = await Promise.all(
      ["GET", "DELETE"].map(
        async (method) =>
          await handleMcpRequest(
            new Request("https://vibedgames.com/mcp", { method }),
            contextWith(signedIn),
            skills,
            apps,
            "full",
          ),
      ),
    );

    for (const response of responses) {
      assert.strictEqual(response.status, 405);
      assert.strictEqual(response.headers.get("allow"), "POST");
    }
  });

  test("refuses a request from another origin, even a same-site one", async () => {
    const { response } = await rpc(
      "tools/list",
      {},
      {
        headers: { origin: "https://evil.vibedgames.com" },
      },
    );

    assert.strictEqual(response.status, 403);
  });

  test("refuses an oversized body that declares no length, without reading all of it", async () => {
    let pulled = 0;
    const chunk = new Uint8Array(1024 * 1024);

    const body = new ReadableStream<Uint8Array>({
      pull: (controller) => {
        pulled += 1;
        controller.enqueue(chunk);
      },
    });

    const request = new Request("https://vibedgames.com/mcp", {
      body,
      // @ts-expect-error -- undici needs `duplex` for a stream body; the DOM types lack it
      duplex: "half",
      headers: { "content-type": "application/json" },
      method: "POST",
    });

    const response = await handleMcpRequest(request, contextWith(null), skills, apps, "full");
    assert.strictEqual(response.status, 413);
    assert.ok(pulled <= MAX_RPC_BODY_BYTES / chunk.byteLength + 2, `pulled ${pulled} MiB`);
  });

  test("refuses a body over the RPC cap before parsing it", async () => {
    const request = new Request("https://vibedgames.com/mcp", {
      body: "x".repeat(MAX_RPC_BODY_BYTES + 1),
      headers: { "content-type": "application/json" },
      method: "POST",
    });

    const response = await handleMcpRequest(request, contextWith(null), skills, apps, "full");
    assert.strictEqual(response.status, 413);
  });
});

const CLAUDE_TOOLS = [
  "credits",
  "credits_redeem",
  "deploy",
  "deployments",
  "deployments_delete",
  "fork",
  "games_browse",
  "generate_3d",
  "generate_animate_3d",
  "generate_game_art",
  "generate_remove_background",
  "generate_status",
  "skills",
  "whoami",
];

const NOT_ON_CLAUDE = [
  "generate",
  "generate_docs",
  "generate_image",
  "generate_models",
  "generate_music",
  "generate_pricing",
  "generate_schema",
  "generate_sound",
  "generate_speech",
  "generate_upload",
  "generate_video",
];

const skillList = z
  .object({
    result: z
      .object({
        structuredContent: z.object({ skills: z.array(z.object({ name: z.string() })) }),
      })
      .loose(),
  })
  .transform(({ result }) => result.structuredContent.skills.map(({ name }) => name));

describe("mcp endpoint, Claude profile", () => {
  test("serves only the tools the connector directory allows", async () => {
    const served = await listTools("claude");
    const names = served.map((tool) => tool.name);

    assert.deepStrictEqual(names.toSorted(), CLAUDE_TOOLS.toSorted());

    for (const name of NOT_ON_CLAUDE) {
      assert.ok(!names.includes(name), `${name} is served on /mcp/claude`);
    }
  });

  test("adds nothing to /mcp but generate_game_art", async () => {
    const listed = await listTools();
    const full = new Set(listed.map((tool) => tool.name));

    assert.deepStrictEqual(
      CLAUDE_TOOLS.filter((name) => !full.has(name)),
      ["generate_game_art"],
    );
  });

  test("advertises no audio, video or any-model generation", async () => {
    const { body } = await rpc(
      "initialize",
      {
        capabilities: {},
        clientInfo: { name: "test", version: "1.0.0" },
        protocolVersion: "2025-06-18",
      },
      { profile: "claude" },
    );

    const { result } = z
      .object({ result: z.looseObject({ instructions: z.string() }) })
      .parse(body);

    const text = JSON.stringify([result.instructions, await listTools("claude")]);

    assert.doesNotMatch(text, /\b(?:music|video|speech|voice|sound|audio)\b/iu);
    assert.doesNotMatch(text, /generate_(?:image|upload|models|schema|pricing|docs)\b/u);
    assert.match(result.instructions, /generate_game_art/u);
  });

  test("refuses a tool it does not serve", async () => {
    const { body } = await rpc(
      "tools/call",
      { arguments: { prompt: "chiptune loop" }, name: "generate_music" },
      { profile: "claude" },
    );

    const refused = z
      .union([
        z.object({ error: z.looseObject({}) }),
        z.object({ result: z.looseObject({ isError: z.literal(true) }) }),
      ])
      .safeParse(body);

    assert.ok(refused.success, JSON.stringify(body));
  });

  test("leaves the audio and video skills out", async () => {
    const audio: Skill = {
      content: "---\nname: audio\n---\nMake it sound finished.",
      description: "Game audio",
      files: [],
      frontmatter: { description: "Game audio", name: "audio" },
      name: "audio",
    };

    const served = [...skills, audio];

    const claude = await rpc(
      "tools/call",
      { arguments: {}, name: "skills" },
      { profile: "claude", served },
    );

    const full = await rpc("tools/call", { arguments: {}, name: "skills" }, { served });
    const listed = await rpc("skills/list", {}, { profile: "claude", served });

    assert.deepStrictEqual(skillList.parse(claude.body), ["phaser", "deploy"]);
    assert.deepStrictEqual(skillList.parse(full.body), ["phaser", "deploy", "audio"]);
    assert.doesNotMatch(JSON.stringify(listed.body), /skill:\/\/audio\//u);
  });

  test("challenges an anonymous call with its own protected resource", async () => {
    const { response } = await rpc(
      "tools/call",
      { arguments: {}, name: "deployments" },
      { profile: "claude", session: null },
    );

    assert.strictEqual(response.status, 401);
    assert.match(
      response.headers.get("www-authenticate") ?? "",
      /^Bearer resource_metadata="https:\/\/vibedgames\.com\/\.well-known\/oauth-protected-resource\/mcp\/claude"/u,
    );
  });

  test("still needs the generate scope to follow a task", async () => {
    const { response } = await rpc(
      "tasks/get",
      { taskId: "vgt.x.y" },
      { profile: "claude", session: null },
    );

    assert.strictEqual(response.status, 401);
  });

  test("refuses game art of a photograph or a real person", async () => {
    const { body } = await rpc(
      "tools/call",
      {
        arguments: { asset_type: "sprite", prompt: "photorealistic portrait of a celebrity" },
        name: "generate_game_art",
      },
      { profile: "claude" },
    );

    const { result } = callResult.parse(body);
    assert.strictEqual(result.isError, true);
    assert.match(result.content[0]?.text ?? "", /likeness/u);
  });
});
