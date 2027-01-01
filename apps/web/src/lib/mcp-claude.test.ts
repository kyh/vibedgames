import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { createAuth } from "@repo/service/identity/auth";
import { startD1 } from "@repo/service/d1.test-utils";
import { z } from "zod";

import { LEFT_OUT_FILES, LEFT_OUT_SKILLS, SKILL_EDITS } from "#/content/claude-skill-edits.ts";

import { claudeSkills, handleClaudeMcpRequest, LEFT_OUT_TOOLS, REWORDED } from "./mcp-claude.ts";
import type { Skill } from "./mcp-tools.ts";
import { TASK_TOOLS, tools as allTools } from "./mcp-tools.ts";
import { handleMcpRequest } from "./mcp.ts";

const SKILLS = fileURLToPath(new URL("../../../../skills/", import.meta.url));

const readSkill = async (name: string) => {
  const entries = await readdir(`${SKILLS}${name}`, { recursive: true, withFileTypes: true });

  const files = await Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map(async (entry) => {
        const file = `${entry.parentPath}/${entry.name}`;

        return {
          content: await readFile(file, "utf-8"),
          path: file.slice(SKILLS.length + name.length + 1),
        };
      }),
  );

  const content = files.find(({ path }) => path === "SKILL.md")?.content ?? "";

  const description =
    /^description: (?<quote>["'])(?<text>.*)\k<quote>$/mu.exec(content)?.groups?.text ?? "";

  assert.notEqual(description, "", `${name} has no quoted description`);

  return {
    content,
    description,
    files: files.filter(({ path }) => path !== "SKILL.md"),
    frontmatter: { description, name },
    name,
  } satisfies Skill;
};

const folders = await readdir(SKILLS, { withFileTypes: true });

const skills = await Promise.all(
  folders.filter((entry) => entry.isDirectory()).map(async ({ name }) => await readSkill(name)),
);

const textsOf = (served: readonly Skill[]) =>
  new Map<string, string>(
    served.flatMap(({ content, files, name }) => [
      [`${name}/SKILL.md`, content] as const,
      ...files.map((file) => [`${name}/${file.path}`, file.content] as const),
    ]),
  );

const source = textsOf(skills);
const edition = claudeSkills(skills);
const served = textsOf(edition);

const { close, db } = await startD1();

after(close);

const auth = createAuth({ baseURL: "http://localhost:3000", db, secret: "test-secret" });

const rpc = async (
  endpoint: typeof handleMcpRequest,
  method: string,
  params: z.infer<ReturnType<typeof z.json>> = {},
) => {
  const response = await endpoint(
    new Request("https://www.vibedgames.com/mcp/claude", {
      body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
      headers: {
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        "mcp-protocol-version": "2025-06-18",
      },
      method: "POST",
    }),
    async (headers) =>
      await Promise.resolve({
        ai: undefined,
        auth,
        billing: undefined,
        db,
        decision: undefined,
        headers,
        issueTracker: undefined,
        media: undefined,
        mediaJobs: undefined,
        oauthScopes: null,
        productionURL: undefined,
        r2: undefined,
        sendsEmail: false,
        session: null,
        signing: undefined,
      }),
    skills,
    { gallery: "" },
  );

  const text = await response.text();
  const data = text.split("\n").find((line) => line.startsWith("data:"));

  return { body: z.looseObject({}).parse(JSON.parse(data?.slice(5) ?? text)), response };
};

const toolList = z.object({
  result: z.object({
    tools: z.array(z.looseObject({ inputSchema: z.looseObject({}), name: z.string() })),
  }),
});

const listTools = async (endpoint: typeof handleMcpRequest) => {
  const { body } = await rpc(endpoint, "tools/list");

  return toolList.parse(body).result.tools;
};

const commandOf = (tool: string) => tool.replace("_", " ").replaceAll("_", "-");

const leftOutNames = [...LEFT_OUT_TOOLS].flatMap((tool) => [tool, commandOf(tool)]);

const LEFT_OUT = new RegExp(
  [
    String.raw`\b(?:${leftOutNames.join("|")})\b`,
    String.raw`\bvg generate\b(?! upload)`,
    "`generate_\\*`",
    String.raw`\bsprite-prompt\b`,
    String.raw`\b(?:endpoint|request)_id\b`,
    `\`(?:${[...LEFT_OUT_SKILLS].join("|")})\``,
    String.raw`\.\./(?:${[...LEFT_OUT_SKILLS].join("|")})/`,
  ].join("|"),
  "giu",
);

const MANIFEST_SECTION = "| `spritesheets` | Animated sprites";

const leftOutIn = (text: string) => text.replace(MANIFEST_SECTION, "").match(LEFT_OUT) ?? [];

describe("/mcp/claude", () => {
  test("serves /mcp's tools without the ones that make media with a model", async () => {
    const listed = await listTools(handleClaudeMcpRequest);
    const names = listed.map(({ name }) => name);

    assert.deepStrictEqual(
      names.toSorted(),
      Object.keys(allTools)
        .filter((name) => !LEFT_OUT_TOOLS.has(name))
        .toSorted(),
    );
    assert.deepStrictEqual(
      [...LEFT_OUT_TOOLS].filter((name) => !(name in allTools)),
      [],
    );
    assert.deepStrictEqual(
      names.filter((name) => TASK_TOOLS.has(name)),
      [],
    );
    assert.deepStrictEqual(
      names.filter((name) => name.startsWith("generate_")),
      ["generate_upload"],
      "decide whether the Claude directory takes this tool: LEFT_OUT_TOOLS in mcp-claude.ts",
    );
  });

  test("has no left-out tool to call, even by name", async () => {
    const { body } = await rpc(handleClaudeMcpRequest, "tools/call", {
      arguments: { prompt: "a fox" },
      name: "generate_image",
    });

    assert.match(JSON.stringify(body), /generate_image not found/u);
  });

  test("follows jobs by job_id alone, and offers no tasks", async () => {
    const tools = await listTools(handleClaudeMcpRequest);
    const status = tools.find(({ name }) => name === "job_status");

    const { properties } = z
      .object({ properties: z.record(z.string(), z.unknown()) })
      .parse(status?.inputSchema);

    assert.deepStrictEqual(Object.keys(properties).toSorted(), ["job_id", "wait_seconds"]);

    const { body } = await rpc(handleClaudeMcpRequest, "initialize", {
      capabilities: {},
      clientInfo: { name: "test", version: "1.0.0" },
      protocolVersion: "2025-06-18",
    });

    assert.doesNotMatch(JSON.stringify(body), /modelcontextprotocol\/tasks/u);
    assert.deepStrictEqual(leftOutIn(JSON.stringify(body)), []);
  });

  test("names nothing it leaves out in a tool's description or arguments", async () => {
    for (const tool of await listTools(handleClaudeMcpRequest)) {
      assert.deepStrictEqual(leftOutIn(JSON.stringify(tool)), [], tool.name);
    }
  });

  test("rewords phrases /mcp still uses, and serves none of them", async () => {
    const full = JSON.stringify(await listTools(handleMcpRequest));
    const claude = JSON.stringify(await listTools(handleClaudeMcpRequest));

    for (const [phrase, replacement] of REWORDED) {
      const [before, now] = [phrase, replacement].map((text) => JSON.stringify(text).slice(1, -1));

      assert.ok(full.includes(before ?? ""), `/mcp no longer says "${phrase}"`);
      assert.ok(!claude.includes(before ?? ""), `/mcp/claude still says "${phrase}"`);
      assert.ok(claude.includes(now ?? ""), `/mcp/claude does not say "${replacement}"`);
    }
  });

  test("challenges for its own address, so Claude finds its own sign-in metadata", async () => {
    const { response } = await rpc(handleClaudeMcpRequest, "tools/call", {
      arguments: {},
      name: "games_list",
    });

    assert.strictEqual(response.status, 401);
    assert.match(
      response.headers.get("www-authenticate") ?? "",
      /resource_metadata="https:\/\/www\.vibedgames\.com\/\.well-known\/oauth-protected-resource\/mcp\/claude"/u,
    );
  });
});

describe("the skills at /mcp/claude", () => {
  test("leave out skills and files that exist", () => {
    const names = new Set(skills.map(({ name }) => name));
    assert.deepStrictEqual(
      [...LEFT_OUT_SKILLS].filter((name) => !names.has(name)),
      [],
    );
    assert.deepStrictEqual(
      [...LEFT_OUT_FILES].filter((path) => !source.has(path)),
      [],
    );
    assert.strictEqual(edition.length, skills.length - LEFT_OUT_SKILLS.size);
  });

  test("edit passages that each stand once in a served file", () => {
    for (const [path, edits] of SKILL_EDITS) {
      assert.ok(served.has(path), `${path} is not served`);

      for (const [passage, replacement] of edits) {
        assert.strictEqual(
          source.get(path)?.split(passage).length,
          2,
          `${path} changed: update its edit in claude-skill-edits.ts for "${passage}"`,
        );
        assert.ok(served.get(path)?.includes(passage) === false, `${path} still has "${passage}"`);
        assert.ok(served.get(path)?.includes(replacement) === true, `${path}: "${replacement}"`);
      }
    }
  });

  test("name no left-out tool or skill", () => {
    for (const [path, text] of served) {
      assert.deepStrictEqual(
        leftOutIn(text),
        [],
        `${path} sends Claude to what /mcp/claude does not serve: add an edit to claude-skill-edits.ts`,
      );
    }

    for (const { description, frontmatter, name } of edition) {
      assert.deepStrictEqual(leftOutIn(description), [], name);
      assert.strictEqual(frontmatter.description, description);
      assert.ok(served.get(`${name}/SKILL.md`)?.includes(description) === true, name);
    }
  });

  test("point at no left-out file", () => {
    for (const [path, text] of served) {
      const folder = new URL(path, "skill:///");

      const links = [...text.matchAll(/\]\((?<href>[\w./-]+\.md)(?:#[\w-]*)?\)/gu)].map(
        ({ groups }) => new URL(groups?.href ?? "", folder).pathname.slice(1),
      );

      const mentions = [
        ...text.matchAll(
          /`(?<skill>[a-z0-9-]+)`(?:'s| skill's)?\s*(?:→\s*)?`(?<file>(?:modules|references)\/[\w.-]+\.md)`/gu,
        ),
      ].map(({ groups }) => `${groups?.skill ?? ""}/${groups?.file ?? ""}`);

      assert.deepStrictEqual(
        [...links, ...mentions].filter((target) => source.has(target) && !served.has(target)),
        [],
        path,
      );
    }
  });
});
