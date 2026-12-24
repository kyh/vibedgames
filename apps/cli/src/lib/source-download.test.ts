import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { prepareSourceTarget, sourceTarget } from "./source-download.ts";

test("sourceTarget keeps every file inside the download folder", () => {
  const dir = path.resolve("/tmp/remix");

  assert.equal(sourceTarget(dir, "src/main.ts"), path.join(dir, "src/main.ts"));
  assert.equal(sourceTarget(dir, "../escape.ts"), null);
  assert.equal(sourceTarget(dir, "src/../../escape.ts"), null);
  assert.equal(sourceTarget(dir, "/etc/passwd"), null);
  assert.equal(sourceTarget(dir, "."), null);
});

test("prepareSourceTarget refuses to write through a symlink already in the folder", () => {
  const root = mkdtempSync(path.join(tmpdir(), "vg-source-"));
  const dir = path.join(root, "out");
  const outside = path.join(root, "outside");

  mkdirSync(dir);
  mkdirSync(outside);
  writeFileSync(path.join(outside, "secret"), "keep");
  symlinkSync(outside, path.join(dir, "linked"));
  symlinkSync(path.join(outside, "secret"), path.join(dir, "secret"));
  symlinkSync(path.join(outside, "not-yet"), path.join(dir, "dangling"));

  try {
    assert.equal(prepareSourceTarget(dir, "linked/secret"), null);
    assert.equal(prepareSourceTarget(dir, "linked/deeper/file"), null);
    assert.equal(prepareSourceTarget(dir, "secret"), null);
    assert.equal(prepareSourceTarget(dir, "dangling"), null);
    assert.equal(prepareSourceTarget(dir, "src/main.ts"), path.join(dir, "src/main.ts"));
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
});
