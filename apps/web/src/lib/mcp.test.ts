import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, describe, test } from "node:test";
import { startD1 } from "@repo/service/d1.test-utils";
import type { JsonValue } from "@repo/contract/json";
import { getRequiredScope } from "@repo/contract/base";
import { CAPABILITIES, inputFields, toolName } from "@repo/contract/surface-parity";
import type { ORPCContext } from "@repo/service/orpc";
import { createAuth } from "@repo/service/identity/auth";
import { MAX_RPC_BODY_BYTES } from "@repo/service/generate/limits";
import { z } from "zod";

import { installMcp } from "#/content/install.ts";

import { handleMcpRequest } from "./mcp.ts";
import type { McpApps } from "./mcp-gallery.ts";
import { GALLERY_URI } from "./mcp-gallery-schema.ts";
import type { Skill } from "./mcp-tools.ts";
import {
  addedGuidance,
  ADMIN_TOOLS,
  deployGuidance,
  MEDIA_MODELS,
  tools as mcpTools,
} from "./mcp-tools.ts";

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

const adminSession: Session = { ...signedIn, user: { ...signedIn.user, role: "admin" } };

const contextWith =
  (session: Session | null, seen: Headers[] = [], oauthScopes: readonly string[] | null = null) =>
  async (headers: Headers) => {
    seen.push(headers);

    return await Promise.resolve<ORPCContext>({
      ai: undefined,
      auth,
      billing: undefined,
      db,
      decision: undefined,
      issueTracker: undefined,
      mediaJobs: undefined,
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
  session?: Session | null;
  seen?: Headers[];
}

const rpc = async (
  method: string,
  params: { [key: string]: JsonValue },
  { headers = {}, oauthScopes = null, session = signedIn, seen = [] }: RpcOptions = {},
) => {
  const request = new Request("https://vibedgames.com/mcp", {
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
    skills,
    apps,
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

const listTools = async (session: Session | null = signedIn) => {
  const { body } = await rpc("tools/list", {}, { session });

  return z.object({ result: z.object({ tools: z.array(toolSchema) }) }).parse(body).result.tools;
};

const namesFor = async (session: Session | null) => {
  const tools = await listTools(session);

  return new Set(tools.map((tool) => tool.name));
};

const callResult = z.object({
  result: z.looseObject({
    content: z.array(z.looseObject({ text: z.string().optional() })),
    isError: z.boolean().optional(),
    structuredContent: z.unknown().optional(),
  }),
});

const readSkill = async (args: { [key: string]: JsonValue }) => {
  const { body } = await rpc("tools/call", { arguments: args, name: "skills" });

  return callResult.parse(body).result;
};

describe("mcp endpoint", () => {
  test("initializes as vibedgames, its instructions naming live tools and no credential", async () => {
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
    assert.doesNotMatch(result.instructions, /Bearer|VG_TOKEN|npx|`vg /u);

    const tools = await listTools();
    const live = new Set(tools.map((tool) => tool.name));

    const named =
      result.instructions.match(/\b(?:asset|blender|games|generate|playtest)_\w+/gu) ?? [];

    assert.deepStrictEqual(
      named.filter((name) => !live.has(name)),
      [],
    );
  });

  test("has a tool named for each vg command that reaches the server, taking its fields, or says why not", async () => {
    const tools = z
      .array(
        z.looseObject({
          inputSchema: z.looseObject({ properties: z.record(z.string(), z.unknown()).optional() }),
          name: z.string(),
        }),
      )
      .parse(await listTools(adminSession));

    const argumentsOf = new Map(
      tools.map((tool) => [tool.name, Object.keys(tool.inputSchema.properties ?? {}).toSorted()]),
    );

    const expected = new Map(
      Object.entries(CAPABILITIES)
        .filter(([, { noTool }]) => noTool === undefined)
        .map(([command, capability]) => [toolName(command), inputFields(capability).toSorted()]),
    );

    assert.deepStrictEqual(
      [...expected.keys()].filter((name) => !argumentsOf.has(name)),
      [],
      "add these tools, or a noTool reason to CAPABILITIES in @repo/contract/surface-parity",
    );
    assert.deepStrictEqual(
      [...argumentsOf.keys()].filter((name) => !expected.has(name)),
      [],
      "add a vg command of the same name for these tools, or drop its noTool",
    );

    for (const [name, fields] of expected) {
      assert.deepStrictEqual(argumentsOf.get(name), fields, name);
    }
  });

  test("/install/mcp names every tool, each once", async () => {
    const tools = await listTools();
    const live = tools.map((tool) => tool.name).toSorted();
    const named = installMcp.features.cards.flatMap((card) => card.tools ?? []).toSorted();
    assert.deepStrictEqual(named, live);
  });

  test("only an admin sees or can call the tool that adds to the library", async () => {
    const [anonymous, member, admin] = await Promise.all([
      namesFor(null),
      namesFor(signedIn),
      namesFor(adminSession),
    ]);

    assert.deepStrictEqual([...member], [...anonymous]);
    assert.deepStrictEqual(
      [...admin].filter((name) => !member.has(name)),
      [...ADMIN_TOOLS],
    );

    const { body } = await rpc("tools/call", {
      arguments: { image_url: "https://www.vibedgames.com/files/a.png" },
      name: "references_add",
    });

    assert.match(JSON.stringify(body), /not found/iu);
  });

  test("the tool that adds a reference says what comes next", () => {
    const added = { error: null, id: "ring", status: "ready", visibility: "private" } as const;
    assert.match(addedGuidance(added), /no tool can publish/u);
    assert.match(addedGuidance({ ...added, visibility: "public" }), /live now/u);
    assert.match(addedGuidance({ ...added, status: "processing" }), /only id "ring"/u);
    assert.match(addedGuidance({ ...added, error: "too long", status: "failed" }), /too long/u);
  });

  test("exposes no tool that picks an unlisted operation by name", async () => {
    const tools = z
      .array(
        z.looseObject({
          inputSchema: z.looseObject({ properties: z.record(z.string(), z.unknown()).optional() }),
          name: z.string(),
        }),
      )
      .parse(await listTools());

    for (const { inputSchema, name } of tools) {
      const fields = Object.keys(inputSchema.properties ?? {});
      assert.deepStrictEqual(
        fields.filter((field) => field === "input" || field === "tool"),
        [],
        name,
      );
    }
  });

  test("marks reads read-only and the delete destructive", async () => {
    const tools = await listTools();
    const byName = new Map(tools.map((tool) => [tool.name, tool]));

    for (const name of [
      "whoami",
      "credits",
      "games_list",
      "fork",
      "games_browse",
      "references_get",
      "references_search",
      "skills",
      "generate_pricing",
      "asset_inspect",
    ]) {
      assert.strictEqual(byName.get(name)?.annotations?.readOnlyHint, true, name);
    }

    assert.strictEqual(byName.get("job_status")?.annotations?.destructiveHint, true);
    assert.strictEqual(byName.get("job_status")?.annotations?.idempotentHint, true);
    assert.strictEqual(byName.get("games_delete")?.annotations?.destructiveHint, true);
    assert.strictEqual(byName.get("deploy")?.annotations?.destructiveHint, true);
    assert.strictEqual(byName.get("deploy")?.annotations?.openWorldHint, true);

    for (const name of [
      "generate_image",
      "asset_pack_spritesheet",
      "deploy",
      "asset_optimize",
      "blender_add_animations",
    ]) {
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
      { arguments: { category: "webcam" }, name: "games_browse" },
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
      files: [],
      name: "deploy",
    });
    const unknown = await rpc("tools/call", { arguments: { name: "nope" }, name: "skills" });
    const missing = callResult.parse(unknown.body);
    assert.strictEqual(missing.result.isError, true);
    assert.match(missing.result.content[0]?.text ?? "", /NOT_FOUND/u);
    assert.match(missing.result.content[0]?.text ?? "", /Call skills without a name/u);
  });

  test("names a skill's other files, and reads one as vg skills --file does", async () => {
    const skill = await readSkill({ name: "phaser" });
    assert.deepStrictEqual(z.object({ files: z.unknown() }).parse(skill.structuredContent), {
      files: ["references/scenes.md"],
    });

    const file = await readSkill({ file: "references/scenes.md", name: "phaser" });
    assert.deepStrictEqual(file.structuredContent, {
      content: "# Scenes",
      file: "references/scenes.md",
      name: "phaser",
    });

    const missing = await readSkill({ file: "references/nope.md", name: "phaser" });
    assert.strictEqual(missing.isError, true);
    assert.match(missing.content[0]?.text ?? "", /NOT_FOUND/u);

    const nameless = await readSkill({ file: "references/scenes.md" });
    assert.strictEqual(nameless.isError, true);
    assert.match(nameless.content[0]?.text ?? "", /BAD_REQUEST/u);
  });

  test("refuses an argument a tool does not take, and names the ones it does", async () => {
    const { body } = await rpc("tools/call", {
      arguments: { name: "deploy", verbose: true },
      name: "skills",
    });

    const { result } = callResult.parse(body);

    assert.strictEqual(result.isError, true);
    assert.match(
      result.content[0]?.text ?? "",
      /Unknown argument \\"verbose\\": this tool takes file, name\. Nothing ran\./u,
    );
    assert.match(result.content[0]?.text ?? "", /Call again with only file, name/u);
  });

  test("refuses any argument to a tool that takes none", async () => {
    const { body } = await rpc("tools/call", { arguments: { id: "user_2" }, name: "whoami" });
    const { result } = callResult.parse(body);

    assert.strictEqual(result.isError, true);
    assert.match(result.content[0]?.text ?? "", /this tool takes no arguments/u);
  });

  test("refuses a misspelled generation argument before anything is billed", async () => {
    const { body } = await rpc("tools/call", {
      arguments: { num_imgs: 4, prompt: "a pixel-art knight" },
      name: "generate_image",
    });

    const { result } = callResult.parse(body);

    assert.strictEqual(result.isError, true);
    assert.match(result.content[0]?.text ?? "", /Unknown argument \\"num_imgs\\"/u);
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

  test("advertises the file and scene inputs and both job identifiers", async () => {
    const tools = await listTools();

    const fields = (name: string) =>
      z
        .object({ inputSchema: z.object({ properties: z.record(z.string(), z.unknown()) }) })
        .parse(tools.find((t) => t.name === name)).inputSchema.properties;

    for (const name of ["blender_render", "blender_export"]) {
      const input = fields(name);
      assert.ok("session_id" in input && "model_url" in input);
    }

    const status = fields("job_status");
    assert.ok("job_id" in status && "endpoint_id" in status && "request_id" in status);
  });

  test("rejects mixed sources and conflicting job ids before submitting work", async () => {
    const mixed = { session_id: crypto.randomUUID(), model_url: "https://example.com/mesh.glb" };

    const cases = [
      ["blender_render", mixed],
      ["blender_export", mixed],
      [
        "job_status",
        { job_id: "rcp_blender_12345678", request_id: "request", endpoint_id: "fal-ai/test" },
      ],
    ] as const;

    await Promise.all(
      cases.map(async ([name, args]) => {
        const { body } = await rpc("tools/call", { name, arguments: args });
        assert.equal(callResult.parse(body).result.isError, true);
      }),
    );
  });

  test("asks generate_3d for a prompt or an image", async () => {
    const { body } = await rpc("tools/call", { arguments: {}, name: "generate_3d" });
    const { result } = callResult.parse(body);
    assert.strictEqual(result.isError, true);
    assert.match(result.content[0]?.text ?? "", /prompt or an image_url/u);
  });

  test("runs the defaults the model-catalog skill names", async () => {
    const skill = await readFile(
      new URL("../../../../skills/model-catalog/SKILL.md", import.meta.url),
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
    assert.deepStrictEqual(schemes.get("report_issue"), [{ type: "noauth" }]);
    assert.deepStrictEqual(schemes.get("games_list"), [{ scopes: ["games:read"], type: "oauth2" }]);
  });

  test("answers an anonymous call to a tool that needs an account with the protected-resource challenge", async () => {
    const { body, response } = await rpc(
      "tools/call",
      { arguments: {}, name: "games_list" },
      { session: null },
    );

    assert.strictEqual(response.status, 401);
    const challenge = response.headers.get("www-authenticate") ?? "";
    assert.match(
      challenge,
      /^Bearer resource_metadata="https:\/\/vibedgames\.com\/\.well-known\/oauth-protected-resource\/mcp"/u,
    );
    assert.match(challenge, /scope="[^"]*\bgames:write\b[^"]*"/u);
    assert.doesNotMatch(challenge, /credits:write/u);
    assert.match(JSON.stringify(body), /OAuth/u);
  });

  test("marks a refused credential as an invalid token", async () => {
    const { response } = await rpc(
      "tools/call",
      { arguments: {}, name: "games_list" },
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

    const response = await handleMcpRequest(request, contextWith(null), skills, apps);
    assert.strictEqual(response.status, 401);
  });

  test("sends no error to a request without a credential", async () => {
    const { response } = await rpc(
      "tools/call",
      { arguments: {}, name: "games_list" },
      { session: null },
    );

    assert.doesNotMatch(response.headers.get("www-authenticate") ?? "", /error=/u);
  });

  test("answers a tool outside the token's scopes with an insufficient_scope challenge", async () => {
    const { response } = await rpc(
      "tools/call",
      { arguments: {}, name: "games_delete" },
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

    assert.deepStrictEqual(unscoped, [
      "games_browse",
      "references_get",
      "references_search",
      "report_issue",
      "skills",
    ]);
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

    const response = await handleMcpRequest(request, contextWith(null), skills, apps);
    assert.strictEqual(response.status, 413);
    assert.ok(pulled <= MAX_RPC_BODY_BYTES / chunk.byteLength + 2, `pulled ${pulled} MiB`);
  });

  test("refuses a body over the RPC cap before parsing it", async () => {
    const request = new Request("https://vibedgames.com/mcp", {
      body: "x".repeat(MAX_RPC_BODY_BYTES + 1),
      headers: { "content-type": "application/json" },
      method: "POST",
    });

    const response = await handleMcpRequest(request, contextWith(null), skills, apps);
    assert.strictEqual(response.status, 413);
  });
});

describe("deployGuidance", () => {
  const staged = {
    bundleUpload: null,
    deploymentId: "dep_1",
    fileCount: 2,
    gameId: "game_1",
    published: false,
    sourceUpload: null,
    totalBytes: 10,
    uploads: [],
    url: null,
  };

  const upload = { headers: { "content-type": "application/gzip" }, url: "https://x.test/put" };

  test("after a bundle slot, says to PUT the tar and publish with the deployment's id", () => {
    assert.match(
      deployGuidance("pong", { ...staged, bundleUpload: upload }),
      /PUT the built game.*call deploy with slug "pong", deploymentId "dep_1" and publish: true\./u,
    );
  });

  test("after presigned uploads, says to PUT each file and publish", () => {
    assert.match(
      deployGuidance("pong", { ...staged, uploads: [{ ...upload, path: "index.html" }] }),
      /^PUT each file in uploads/u,
    );
  });

  test("uploads every staged file and the source archive before publishing", () => {
    const advice = deployGuidance("pong", {
      ...staged,
      bundleUpload: upload,
      sourceUpload: upload,
      uploads: [{ ...upload, path: "cover.png" }],
    });

    assert.match(
      advice,
      /bundleUpload\.url.*each file in uploads.*sourceUpload\.url.*publish: true/u,
    );
  });

  test("after staging files, offers to add more or publish", () => {
    assert.match(deployGuidance("pong", staged), /^Staged 2 files\./u);
  });

  test("once published, hands over the live link", () => {
    assert.equal(
      deployGuidance("pong", { ...staged, published: true, url: "https://pong.vibedgames.com" }),
      "Live at https://pong.vibedgames.com: give the person this link.",
    );
  });
});
