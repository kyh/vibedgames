import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { blackboard, migrateLegacyLayout } from "./state.ts";

test("a game started before the rename keeps its checkpoint", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "zero-"));
  t.after(() => {
    rmSync(root, { force: true, recursive: true });
  });
  mkdirSync(path.join(root, ".vgfactory"));
  writeFileSync(path.join(root, ".vgfactory", "state.json"), "{}");

  migrateLegacyLayout(root);

  assert.ok(existsSync(blackboard(root).state));
  assert.ok(!existsSync(path.join(root, ".vgfactory")));
});
