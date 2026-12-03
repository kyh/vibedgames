import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { shipPaths } from "./cloud-run.ts";

test("ships every path an argument names, relative to here, and leaves the rest alone", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "vg-ship-"));
  mkdirSync(path.join(dir, "frames"));
  writeFileSync(path.join(dir, "frames", "a.png"), "");
  writeFileSync(path.join(dir, "ref.png"), "");
  const cwd = process.cwd();
  process.chdir(dir);

  try {
    const shipped = shipPaths([
      "frames",
      "--ref",
      path.join(dir, "ref.png"),
      "--out=sheet.png",
      "--columns",
      "4",
      "--input-dir=frames/",
      `--out-dir=${path.join(dir, "shots", "new")}`,
    ]);

    assert.deepEqual(shipped.args, [
      "frames",
      "--ref",
      "ref.png",
      "--out=sheet.png",
      "--columns",
      "4",
      "--input-dir=frames",
      "--out-dir=shots/new",
    ]);
    assert.deepEqual(shipped.inputs, ["frames", "ref.png"]);
  } finally {
    process.chdir(cwd);
  }
});
