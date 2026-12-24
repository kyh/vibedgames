import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { ROLES } from "./agents.ts";
import { prepareSkills, ROLE_SKILLS, skillsBrief, unreadSkills } from "./skills.ts";
import { tempDir } from "./steam.test-utils.ts";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const every = [...new Set(Object.values(ROLE_SKILLS).flat())];

const fakeVg = (t: TestContext, lines: string[]) => {
  const vg = path.join(tempDir(t), "vg");

  writeFileSync(vg, `#!/bin/sh\necho "$@" > args\n${lines.join("\n")}\n`);
  chmodSync(vg, 0o755);

  return vg;
};

const installs = every.flatMap((name) => [
  `mkdir -p .agents/skills/${name}`,
  `echo skill > .agents/skills/${name}/SKILL.md`,
]);

test("every role reads skills that exist", () => {
  for (const { name } of Object.values(ROLES)) {
    const files = skillsBrief(name, path.join(repoRoot, "skills")).match(/\/\S+SKILL\.md/gu) ?? [];

    assert.equal(files.length, ROLE_SKILLS[name].length);

    for (const file of files) {
      assert.ok(existsSync(file), file);
    }
  }
});

test("the skills are installed in the game's folder for Codex and Claude Code", async (t) => {
  const workspace = tempDir(t);
  const vg = fakeVg(t, installs);

  assert.deepEqual(await prepareSkills({ repoRoot: null, vg, workspace }), {
    dir: ".agents/skills",
    problem: null,
  });
  assert.equal(
    readFileSync(path.join(workspace, "args"), "utf-8"),
    "init --skills --agent codex,claude-code\n",
  );
});

test("a failed update keeps the skills already there, and says why", async (t) => {
  const workspace = tempDir(t);
  const vg = fakeVg(t, ["echo offline >&2", "exit 1"]);

  assert.deepEqual(await prepareSkills({ repoRoot: null, vg, workspace }), {
    dir: null,
    problem: "offline",
  });

  for (const name of every) {
    const dir = path.join(workspace, ".agents/skills", name);

    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "SKILL.md"), "skill");
  }

  assert.deepEqual(await prepareSkills({ repoRoot: null, vg, workspace }), {
    dir: ".agents/skills",
    problem: "offline",
  });
  assert.match(skillsBrief("qa", null), /vg skills <name>/u);
});

test("this repository's own skills are read in place", async (t) => {
  const workspace = tempDir(t);
  const vg = fakeVg(t, installs);

  const { dir } = await prepareSkills({ repoRoot, vg, workspace });

  assert.equal(dir, path.join(repoRoot, "skills"));
  assert.equal(existsSync(path.join(workspace, "args")), false);
});

test("a skill counts as read when a tool call opened its file", () => {
  assert.deepEqual(unreadSkills("shipper", ["vg deploy ./dist", "cat ship-ready/SKILL.md"]), [
    "deploy",
  ]);
  assert.deepEqual(
    unreadSkills("shipper", ["for s in ship-ready deploy; do cat $s/SKILL.md; done"]),
    [],
  );
});
