import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { ROLES } from "./agents.ts";
import { prepareSkills, ROLE_SKILLS, skillsBrief, unreadSkills } from "./skills.ts";
import { tempDir } from "./steam.test-utils.ts";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const cli = path.join(repoRoot, "apps/cli/src/index.ts");

const localVg = (home: string, source: string) => ({
  command: [process.execPath, cli],
  env: { HOME: home, PATH: home, USERPROFILE: home, VG_SKILLS_SOURCE: source },
});

test("every role reads skills that exist", () => {
  for (const { name } of Object.values(ROLES)) {
    const files = skillsBrief(name, path.join(repoRoot, "skills"))
      .split("\n")
      .filter((line) => line.startsWith("- "))
      .map((line) => line.slice(2));

    assert.equal(files.length, ROLE_SKILLS[name].length);

    for (const file of files) {
      assert.ok(existsSync(file), file);
    }
  }
});

test("vg installs the skills beside the project's own, and a failed update keeps them", async (t) => {
  const workspace = tempDir(t);
  const home = tempDir(t);
  const own = path.join(workspace, ".agents/skills/playtest/SKILL.md");

  mkdirSync(path.dirname(own), { recursive: true });
  mkdirSync(path.join(workspace, ".vgfactory"));
  writeFileSync(own, "the project's own");

  const vg = localVg(home, path.join(repoRoot, "skills"));
  const offline = localVg(home, path.join(home, "missing"));
  const failed = await prepareSkills({ repoRoot: null, vg: offline, workspace });

  assert.equal(failed.dir, null);
  assert.match(failed.problem ?? "", /is not a directory of skills/u);

  assert.deepEqual(await prepareSkills({ repoRoot: null, vg, workspace }), {
    dir: ".vgfactory/.agents/skills",
    problem: null,
  });
  assert.equal(readFileSync(own, "utf-8"), "the project's own");

  const later = await prepareSkills({ repoRoot: null, vg: offline, workspace });

  assert.equal(later.dir, ".vgfactory/.agents/skills");
  assert.match(later.problem ?? "", /is not a directory of skills/u);
});

test("this repository's own skills are read in place", async (t) => {
  const workspace = tempDir(t);

  assert.deepEqual(await prepareSkills({ repoRoot, workspace }), {
    dir: path.join(repoRoot, "skills"),
    problem: null,
  });
  assert.deepEqual(readdirSync(workspace), []);
});

test("a skill counts as read when a tool call opened its file", () => {
  assert.deepEqual(unreadSkills("shipper", ["vg deploy ./dist", "cat make-ship-ready/SKILL.md"]), [
    "deploy",
  ]);
  assert.deepEqual(
    unreadSkills("shipper", ["for s in make-ship-ready deploy; do cat $s/SKILL.md; done"]),
    [],
  );
});
