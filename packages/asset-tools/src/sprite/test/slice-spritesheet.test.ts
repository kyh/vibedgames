import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

import { z } from "zod";

import { Bitmap } from "../../image/raster.ts";
import type { RGB } from "../../image/raster.ts";
import { sliceSpritesheet } from "../slice-spritesheet.ts";
import type { FramePatch } from "../slice-spritesheet.ts";

const dir = mkdtempSync(path.join(tmpdir(), "process-sheet-"));

after(() => {
  rmSync(dir, { force: true, recursive: true });
});

const CELL = 64;

const writeBoard = (rows: number, cols: number) => {
  const board = Bitmap.create(CELL * cols, CELL * rows);

  for (let i = 0; i < board.data.length; i += 4) {
    board.data[i + 1] = 255;
    board.data[i + 3] = 255;
  }

  for (let k = 0; k < rows * cols; k += 1) {
    const left = (k % cols) * CELL;
    const top = Math.floor(k / cols) * CELL;

    for (let y = top + 16; y < top + 52; y += 1) {
      for (let x = left + 20; x < left + 44; x += 1) {
        const i = (y * board.width + x) * 4;
        board.data[i] = 200;
        board.data[i + 1] = 40;
        board.data[i + 2] = 60;
      }
    }
  }

  const file = path.join(dir, `board-${rows}x${cols}.png`);
  board.toFile(file);

  return file;
};

test("turns a pose board into a sheet, manifest, review gif and QC verdict", () => {
  const outDir = path.join(dir, "out");

  const result = sliceSpritesheet({
    action: "walk",
    board: writeBoard(2, 4),
    cols: 4,
    outDir,
    rows: 2,
  });

  assert.equal(result.frames, 8);
  assert.equal(result.slicing, "naive");

  for (const file of [result.spritesheet, result.manifest, result.gif]) {
    assert.ok(existsSync(file), file);
  }

  const manifest = z
    .looseObject({ fps: z.number() })
    .parse(JSON.parse(readFileSync(result.manifest, "utf-8")));

  assert.equal(manifest.fps, result.fps);
  assert.ok(result.qc, "QC runs by default");
});

test("keeps the requested frames and skips QC when asked", () => {
  const result = sliceSpritesheet({
    action: "walk",
    board: writeBoard(2, 4),
    cols: 4,
    frames: 3,
    outDir: path.join(dir, "out-3"),
    pixelSnap: false,
    qc: false,
    rows: 2,
  });

  assert.equal(result.frames, 3);
  assert.equal(result.qc, null);
});

test("reports a board that does not divide into its grid", () => {
  const warnings: string[] = [];

  sliceSpritesheet({
    action: "walk",
    board: writeBoard(2, 4),
    cols: 3,
    outDir: path.join(dir, "out-uneven"),
    qc: false,
    rows: 2,
    warn: (message) => {
      warnings.push(message);
    },
  });

  assert.equal(warnings.length, 1);
  assert.match(warnings[0] ?? "", /does not divide evenly/u);
});

const HAIR: RGB = [200, 90, 20];
const FACE: RGB = [240, 190, 150];
const COAT: RGB = [20, 90, 110];

interface Pose {
  unit: number;
  bodyHeight: number;
  coat?: RGB;
  drop?: number;
}

const HEAD = 8;

const writeFigures = (name: string, cell: number, poses: Pose[], cols = poses.length) => {
  const board = Bitmap.create(cell * cols, cell * Math.ceil(poses.length / cols), [0, 255, 0, 255]);

  for (const [i, { bodyHeight, coat = COAT, drop = 0, unit }] of poses.entries()) {
    const left = (i % cols) * cell + Math.round((cell - HEAD * unit) / 2);
    const ground = (Math.floor(i / cols) + 1) * cell - 2 * unit + drop;

    const block = (x: number, y: number, width: number, height: number, color: RGB) => {
      const image = Bitmap.create(width * unit, height * unit, [...color, 255]);
      board.paste(image, left + x * unit, ground - y * unit);
    };

    block(0, bodyHeight + HEAD, HEAD, HEAD, HAIR);
    block(4, bodyHeight + 5, 4, 4, FACE);
    block(1, bodyHeight, 6, bodyHeight, coat);
  }

  const file = path.join(dir, `${name}.png`);
  board.toFile(file);

  return file;
};

const runtimeFrame = (outDir: string, frame: number) =>
  Bitmap.fromFile(path.join(outDir, "runtime", `frame-0${frame}.png`));

const hairWidth = (image: Bitmap) => {
  const xs: number[] = [];

  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const [r, g, b, a] = image.getPixel(x, y);

      if (a > 200 && Math.abs(r - 200) < 24 && Math.abs(g - 90) < 24 && Math.abs(b - 20) < 24) {
        xs.push(x);
      }
    }
  }

  return Math.max(...xs) - Math.min(...xs) + 1;
};

const stand: Pose = { bodyHeight: 16, unit: 6 };
const crouch: Pose = { bodyHeight: 6, unit: 8 };

for (const pixelSnap of [true, false]) {
  test(`a character file keeps one head size from a stand to a crouch, pixelSnap ${pixelSnap}`, () => {
    const tag = `character-${pixelSnap}`;
    const character = path.join(dir, `${tag}.json`);
    const common = { character, cols: 2, frames: 2, pixelSnap, rows: 1 };

    const first = sliceSpritesheet({
      ...common,
      action: "idle",
      board: writeFigures(`${tag}-stand`, 192, [stand, stand]),
      outDir: path.join(dir, `${tag}-stand`),
    });

    const second = sliceSpritesheet({
      ...common,
      action: "crouch",
      board: writeFigures(`${tag}-crouch`, 192, [crouch, crouch]),
      outDir: path.join(dir, `${tag}-crouch`),
    });

    assert.equal(first.character?.created, true);
    assert.equal(second.character?.created, false);
    assert.ok(Math.abs((second.character?.drawnSize ?? 0) - 8 / 6) < 0.06);

    const standing = hairWidth(runtimeFrame(path.join(dir, `${tag}-stand`), 1));
    const crouching = hairWidth(runtimeFrame(path.join(dir, `${tag}-crouch`), 1));
    const oneArtPixel = pixelSnap ? standing / HEAD : 2;
    assert.ok(Math.abs(standing - crouching) <= oneArtPixel, `${standing} and ${crouching}`);
  });
}

test("a later action is drawn in the first one's palette", () => {
  const character = path.join(dir, "palette.json");
  const common = { character, cols: 2, frames: 2, rows: 1 };

  sliceSpritesheet({
    ...common,
    action: "idle",
    board: writeFigures("palette-a", 192, [stand, stand]),
    outDir: path.join(dir, "palette-a"),
  });

  const faded = { ...stand, coat: [34, 100, 122] satisfies RGB };

  sliceSpritesheet({
    ...common,
    action: "hurt",
    board: writeFigures("palette-b", 192, [faded, faded]),
    outDir: path.join(dir, "palette-b"),
  });

  const colors = (outDir: string) => {
    const { data } = runtimeFrame(path.join(dir, outDir), 1);

    return new Set(
      Array.from({ length: data.length / 4 }, (_, i) => [...data.subarray(i * 4, i * 4 + 4)])
        .filter((pixel) => pixel[3] === 255)
        .map(String),
    );
  };

  assert.deepEqual([...colors("palette-b")].toSorted(), [...colors("palette-a")].toSorted());
});

test("a character processed both with and without pixel snapping is refused", () => {
  const character = path.join(dir, "mixed.json");
  const board = writeFigures("mixed", 192, [stand, stand]);
  const common = { board, character, cols: 2, frames: 2, outDir: path.join(dir, "mixed"), rows: 1 };
  sliceSpritesheet({ ...common, action: "idle" });

  assert.throws(
    () => sliceSpritesheet({ ...common, action: "walk", pixelSnap: false }),
    /was made with/u,
  );
});

test("a patch replaces only the frames it names", () => {
  const cut = (name: string, patch?: FramePatch) => {
    const outDir = path.join(dir, name);
    sliceSpritesheet({ action: "idle", board, cols: 3, outDir, patch, pixelSnap: false, rows: 1 });

    return [1, 2, 3].map((frame) =>
      Buffer.from(Bitmap.fromFile(path.join(outDir, "cells", `frame-0${frame}.png`)).data),
    );
  };

  const board = writeFigures("patch-a", 192, [stand, stand, stand]);
  const repaired = writeFigures("patch-b", 192, [crouch, crouch, crouch]);
  const plain = cut("patch-plain");
  const patched = cut("patch-patched", { board: repaired, frames: [2] });

  assert.deepEqual(
    patched.map((cell, i) => cell.equals(plain[i] ?? Buffer.alloc(0))),
    [true, false, true],
  );
  assert.throws(() => cut("patch-bad", { board: repaired, frames: [4] }), /cannot patch frame 4/u);
});

test("a walk's board rows share one ground line", () => {
  const outDir = path.join(dir, "level");
  const low = { ...stand, drop: 9 };

  sliceSpritesheet({
    action: "walk",
    board: writeFigures("level", 192, [stand, stand, low, low], 2),
    cols: 2,
    frames: 4,
    outDir,
    pixelSnap: false,
    rows: 2,
  });

  const [first, , third] = [1, 2, 3].map((frame) => runtimeFrame(outDir, frame).getBBox()?.bottom);
  assert.equal(third, first);
});

const TROUSERS: RGB = [90, 40, 70];
const TEAL: RGB = [30, 118, 116];
const BLUE_PAINT: RGB = [15, 71, 245];

const writePaintedLegs = (name: string, redLeads: boolean[], blue: RGB) => {
  const cell = 128;
  const board = Bitmap.create(cell * redLeads.length, cell, [0, 255, 0, 255]);

  for (const [i, leads] of redLeads.entries()) {
    const block = (x: number, y: number, width: number, height: number, color: RGB) => {
      board.paste(Bitmap.create(width, height, [...color, 255]), i * cell + x, y);
    };

    block(40, 20, 48, 50, HAIR);
    block(leads ? 70 : 40, 70, 18, 40, [252, 32, 30]);
    block(leads ? 40 : 70, 70, 18, 40, blue);
    block(40, 20, 10, 10, TEAL);
    block(leads ? 70 : 40, 100, 18, 10, [126, 16, 15]);
  }

  const file = path.join(dir, `${name}.png`);
  board.toFile(file);

  return file;
};

const processLegs = (
  name: string,
  redLeads: boolean[],
  { blue = BLUE_PAINT, patch }: { blue?: RGB; patch?: FramePatch } = {},
) => {
  const warnings: string[] = [];
  const outDir = path.join(dir, name);

  sliceSpritesheet({
    action: "walk",
    board: writePaintedLegs(name, redLeads, blue),
    cols: redLeads.length,
    frames: redLeads.length,
    legColor: TROUSERS,
    outDir,
    patch,
    pixelSnap: false,
    qc: false,
    rows: 1,
    warn: (message) => {
      warnings.push(message);
    },
  });

  return { cell: Bitmap.fromFile(path.join(outDir, "_keyed", "frame-01.png")), warnings };
};

test("painted legs get the costume's colour, the far one in shadow, and keep their shading", () => {
  const { cell, warnings } = processLegs("legs-good", [true, false]);

  assert.deepEqual(warnings, []);
  assert.deepEqual(cell.getPixel(79, 80), [...TROUSERS, 255]);
  assert.deepEqual(cell.getPixel(79, 101), [45, 20, 35, 255]);
  assert.deepEqual(cell.getPixel(49, 80), [63, 28, 55, 255]);
  assert.deepEqual(cell.getPixel(60, 40), [...HAIR, 255]);
});

test("a paler or darker blue than the prompt asks for still comes off, and teal cloth stays", () => {
  const paints: RGB[] = [
    [26, 86, 196],
    [24, 60, 168],
    [28, 112, 246],
  ];

  for (const [i, blue] of paints.entries()) {
    const { cell, warnings } = processLegs(`legs-blue-${i}`, [true, false], { blue });

    assert.deepEqual(warnings, []);
    assert.deepEqual(cell.getPixel(49, 80), [63, 28, 55, 255]);
    assert.deepEqual(cell.getPixel(44, 24), [...TEAL, 255]);
  }
});

test("a walk that leads with the same leg twice is reported, and a patch cures it", () => {
  assert.match(
    processLegs("legs-bad", [true, true]).warnings.join("\n"),
    /frames 1 and 2 have the same/u,
  );

  const board = writePaintedLegs("legs-repaired", [true, false], BLUE_PAINT);
  const patch = { board, frames: [2] };
  assert.deepEqual(processLegs("legs-cured", [true, true], { patch }).warnings, []);
});
