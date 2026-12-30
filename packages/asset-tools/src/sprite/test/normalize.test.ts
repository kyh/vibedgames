import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

import { Bitmap } from "../../image/raster.ts";
import { normalizeCanvas } from "../normalize.ts";

const dir = mkdtempSync(path.join(tmpdir(), "normalize-"));

after(() => {
  rmSync(dir, { force: true, recursive: true });
});

const RED: [number, number, number, number] = [200, 40, 60, 255];
const BLUE: [number, number, number, number] = [20, 60, 220, 255];

const writeCheckerFrame = (inputDir: string) => {
  const frame = Bitmap.create(16, 24);

  for (let y = 2; y < 22; y += 1) {
    for (let x = 3; x < 13; x += 1) {
      frame.putPixel(x, y, (x + y) % 2 === 0 ? RED : BLUE);
    }
  }

  frame.toFile(path.join(inputDir, "frame-0.png"));
};

const colours = (image: Bitmap) => {
  const seen = new Set<string>();

  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i + 3] !== 0) {
      seen.add(`${image.data[i]},${image.data[i + 1]},${image.data[i + 2]}`);
    }
  }

  return seen;
};

test("pixelArt scales by a whole multiple with nearest sampling", () => {
  const inputDir = path.join(dir, "in");
  const outDir = path.join(dir, "out");
  mkdirSync(inputDir, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  writeCheckerFrame(inputDir);

  const {
    written: [written],
  } = normalizeCanvas(inputDir, outDir, { pixelArt: true });

  assert.ok(written !== undefined);

  const out = Bitmap.fromFile(written);
  const box = out.getBBox();
  assert.ok(box !== null);
  assert.equal((box.right - box.left) % 10, 0);
  assert.equal((box.bottom - box.top) % 20, 0);
  assert.deepEqual([...colours(out)].toSorted(), ["20,60,220", "200,40,60"]);
});
