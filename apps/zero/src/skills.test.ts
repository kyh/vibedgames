import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { ROLES } from "./agents.ts";
import {
  goalSkillsNote,
  prepareSkills,
  ROLE_SKILLS,
  skillsBrief,
  skillsFor,
  unreadSkills,
} from "./skills.ts";
import { tempDir } from "./steam.test-utils.ts";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const cli = path.join(repoRoot, "apps/cli/src/index.ts");

const localVg = (home: string, source: string) => ({
  command: [process.execPath, cli],
  env: { HOME: home, PATH: home, USERPROFILE: home, VG_SKILLS_SOURCE: source },
});

test("every role reads skills that exist", () => {
  for (const { name } of Object.values(ROLES)) {
    const files = skillsBrief(name, path.join(repoRoot, "skills"), repoRoot)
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
  mkdirSync(path.join(workspace, ".vgzero"));
  writeFileSync(own, "the project's own");

  const vg = localVg(home, path.join(repoRoot, "skills"));
  const offline = localVg(home, path.join(home, "missing"));
  const failed = await prepareSkills({ repoRoot: null, vg: offline, workspace });

  assert.equal(failed.dir, null);
  assert.match(failed.problem ?? "", /is not a directory of skills/u);

  assert.deepEqual(await prepareSkills({ repoRoot: null, vg, workspace }), {
    dir: ".vgzero/.agents/skills",
    problem: null,
  });
  assert.equal(readFileSync(own, "utf-8"), "the project's own");

  const later = await prepareSkills({ repoRoot: null, vg: offline, workspace });

  assert.equal(later.dir, ".vgzero/.agents/skills");
  assert.match(later.problem ?? "", /is not a directory of skills/u);
});

const lineFor = (name: string) => `- ${path.join(".vgzero/.agents/skills", name, "SKILL.md")}`;

test("a skill that got another name leaves the others in use", async (t) => {
  const workspace = tempDir(t);
  const home = tempDir(t);
  const source = path.join(tempDir(t), "skills");

  cpSync(path.join(repoRoot, "skills"), source, { recursive: true });
  renameSync(path.join(source, "art-direction"), path.join(source, "picture"));
  mkdirSync(path.join(workspace, ".vgzero"));

  const { dir, problem } = await prepareSkills({
    repoRoot: null,
    vg: localVg(home, source),
    workspace,
  });

  assert.equal(dir, ".vgzero/.agents/skills");
  assert.match(problem ?? "", /names: art-direction\. Update Zero/u);

  const brief = skillsBrief("visual", ".vgzero/.agents/skills", workspace);

  assert.ok(brief.split("\n").includes(lineFor("cinematics")));
  assert.ok(!brief.includes(lineFor("art-direction")));
  assert.match(brief, /another name now: art-direction\./u);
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
  assert.deepEqual(
    unreadSkills(ROLE_SKILLS.shipper, ["vg deploy ./dist", "cat ship-ready/SKILL.md"]),
    ["deploy"],
  );
  assert.deepEqual(
    unreadSkills(ROLE_SKILLS.shipper, ["for s in ship-ready deploy; do cat $s/SKILL.md; done"]),
    [],
  );
  assert.deepEqual(
    unreadSkills(ROLE_SKILLS.look, ["cat playtest/SKILL.md game-review/SKILL.md smart-directions"]),
    ["art-direction"],
  );
});

test("a thread reads the skills its goal names beside its role's own", () => {
  const goal = `Build M2.${goalSkillsNote(["vfx", "game-feel"], ".vgzero/.agents/skills")}`;

  assert.deepEqual(skillsFor("engineer", goal), [...ROLE_SKILLS.engineer, "vfx"]);
  assert.deepEqual(skillsFor("engineer", "Read blender/SKILL.md."), ROLE_SKILLS.engineer);
});
