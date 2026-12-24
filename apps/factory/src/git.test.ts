import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { commitPhase } from "./git.ts";
import { tempDir } from "./steam.test-utils.ts";

test("installed skills stay out of the game's history, and its own ignore rules stay", (t) => {
  const workspace = tempDir(t);
  const ignored = () => readFileSync(path.join(workspace, ".gitignore"), "utf-8");

  writeFileSync(path.join(workspace, ".gitignore"), "dist");
  assert.equal(commitPhase(workspace, "first"), true);
  assert.equal(ignored(), "dist\n.vgfactory/\n");

  mkdirSync(path.join(workspace, ".agents"));
  writeFileSync(path.join(workspace, ".agents/vibedgames-skills.json"), "{}");
  commitPhase(workspace, "second");
  assert.match(ignored(), /^dist\n/u);
  assert.match(ignored(), /^\.agents\/\n\.claude\/skills\/$/mu);

  const before = ignored();

  assert.equal(commitPhase(workspace, "third"), false);
  assert.equal(ignored(), before);
});
