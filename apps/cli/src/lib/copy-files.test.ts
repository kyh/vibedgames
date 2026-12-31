import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { copyFiles } from "./copy-files.ts";

const files = [
  { content: "shared", path: "layers.ts" },
  { content: "meteor", path: "meteor/meteor.ts" },
];

test("a second effect leaves a shared file the game has changed alone", () => {
  const out = mkdtempSync(path.join(tmpdir(), "vg-copy-"));
  const first = copyFiles(files, out);
  assert.equal(first.written.length, 2);
  assert.equal(readFileSync(path.join(out, "meteor/meteor.ts"), "utf-8"), "meteor");

  writeFileSync(path.join(out, "layers.ts"), "tuned");
  const second = copyFiles(files, out);
  assert.deepEqual(second.written, []);
  assert.deepEqual(
    second.kept.map((file) => path.basename(file)),
    ["layers.ts"],
  );
  assert.equal(readFileSync(path.join(out, "layers.ts"), "utf-8"), "tuned");
});

test("a path that climbs out of the folder is refused", () => {
  const out = mkdtempSync(path.join(tmpdir(), "vg-copy-"));

  assert.throws(() => copyFiles([{ content: "", path: "../escape.ts" }], out), /outside/u);
});
