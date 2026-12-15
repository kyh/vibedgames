import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test, afterEach } from "node:test";

import { makeCleanups, makeTmpDir } from "../../test/_helpers.ts";

const { cleanups, drain } = makeCleanups();

afterEach(drain);

const init = (...args: string[]) => {
  const cwd = makeTmpDir(cleanups);
  const home = makeTmpDir(cleanups);
  const source = makeTmpDir(cleanups);
  mkdirSync(path.join(source, "deploy"));
  writeFileSync(path.join(source, "deploy", "SKILL.md"), "Deploy");

  const run = spawnSync(
    process.execPath,
    [path.resolve(import.meta.dirname, "../index.ts"), "init", ...args],
    {
      cwd,
      encoding: "utf-8",
      env: { HOME: home, USERPROFILE: home, PATH: cwd, VG_SKILLS_SOURCE: source },
    },
  );

  assert.match(run.stdout + run.stderr, /to update the vg CLI/u);

  assert.match(run.stdout + run.stderr, /npx vibedgames/u);
  assert.equal(run.status, 0, run.stdout + run.stderr);

  return { cwd, home };
};

test("plain init leaves the project and home free of skill installs", () => {
  const { cwd, home } = init();

  for (const dir of [cwd, home]) {
    assert.equal(existsSync(path.join(dir, ".agents")), false);
    assert.equal(existsSync(path.join(dir, ".claude")), false);
  }
});

test("offline and agent flags request local copies in the selected scope", () => {
  for (const args of [["--skills"], ["--agent", "codex"], ["--global"]]) {
    const { cwd, home } = init(...args);
    const global = args.includes("--global");
    const skill = ".agents/skills/deploy/SKILL.md";
    assert.equal(existsSync(path.join(cwd, skill)), !global);
    assert.equal(existsSync(path.join(home, skill)), global);
  }
});
