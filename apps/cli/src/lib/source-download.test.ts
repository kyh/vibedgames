import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";

import { sourceTarget } from "./source-download.ts";

test("sourceTarget keeps every file inside the download folder", () => {
  const dir = path.resolve("/tmp/remix");

  assert.equal(sourceTarget(dir, "src/main.ts"), path.join(dir, "src/main.ts"));
  assert.equal(sourceTarget(dir, "../escape.ts"), null);
  assert.equal(sourceTarget(dir, "src/../../escape.ts"), null);
  assert.equal(sourceTarget(dir, "/etc/passwd"), null);
  assert.equal(sourceTarget(dir, "."), null);
});
