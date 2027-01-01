import { mkdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

import { writeJsonFile } from "../asset/paths.ts";
import { Bitmap } from "../image/raster.ts";
import type { RGB } from "../image/raster.ts";
import {
  describeCharacter,
  measureDrawnSize,
  paletteColors,
  readCharacter,
  writeCharacter,
} from "./character.ts";
import type { SpriteCharacter } from "./character.ts";
import { cleanChroma } from "./chroma.ts";
import { globFrames } from "./frames.ts";
import { restoreLegs, unswappedLegs } from "./leg-paint.ts";
import { normalizeCanvas } from "./normalize.ts";
import { packSpritesheet } from "./pack.ts";
import { DEFAULT_SNAP_CONFIG, snapImage } from "./pixel-snap.ts";
import type { SnapConfig } from "./pixel-snap.ts";
import { actionFacts } from "./presets.ts";
import { isLegCycle } from "./prompt.ts";
import { runQc } from "./qc.ts";
import type { QcReport } from "./qc.ts";
import { recoverFrames } from "./recover.ts";
import { buildSequenceGif } from "./sequence-gif.ts";

/** A repaired copy of a board, and which of its frames to use, counted from 1. */
export interface FramePatch {
  board: string;
  frames: readonly number[];
}

/** What `sliceSpritesheet` turns a pose board into, and how. */
export interface SliceSpritesheetOptions {
  board: string;
  action: string;
  outDir: string;
  rows: number;
  cols: number;
  /** Frames to keep; defaults to the action's own count, capped at the grid. */
  frames?: number;
  charFill?: number;
  chroma?: RGB;
  snapKColors?: number;
  pixelSnap?: boolean;
  qc?: boolean;
  /** Cut frames at their components instead of the uniform grid. */
  recover?: boolean;
  /**
   * The character's JSON file, shared by all its actions. The first action
   * writes its size and palette there; later ones are matched to it.
   */
  character?: string;
  /** Frames to take from a repaired copy of the board, in place of this board's own. */
  patch?: FramePatch;
  /** The legs' own colour, for a board drawn with painted legs. */
  legColor?: RGB;
  /** Receives each non-fatal problem; defaults to stderr. */
  warn?: (message: string) => void;
}

/** Where `sliceSpritesheet` wrote each output, and the QC verdict on the sheet. */
export interface SliceSpritesheetResult {
  action: string;
  fps: number;
  frames: number;
  slicing: "naive" | "recover";
  pixelSnap: boolean;
  spritesheet: string;
  manifest: string;
  gif: string;
  runtimeFrames: string;
  qc: QcReport | null;
  /** Null without `character`. `drawnSize` is 1.1 when this board drew the character 10% larger. */
  character: { file: string; created: boolean; drawnSize: number | null } | null;
}

const RUNTIME_CANVAS = { height: 256, width: 256 };

const frameName = (i: number) => `frame-${String(i).padStart(2, "0")}.png`;

const sliceGrid = (
  board: string,
  rows: number,
  cols: number,
  frames: number,
  outDir: string,
  warn: (message: string) => void,
) => {
  const image = Bitmap.fromFile(board);

  if (image.width % cols || image.height % rows) {
    warn(
      `board ${image.width}x${image.height} does not divide evenly into ${cols}x${rows} cells ` +
        `(${image.width % cols}px wide / ${image.height % rows}px tall remainder dropped). ` +
        "Regenerate at a divisible size or adjust --rows/--cols if frames look shifted.",
    );
  }

  const cw = Math.floor(image.width / cols);
  const ch = Math.floor(image.height / rows);
  const count = Math.min(frames, rows * cols);

  for (let i = 0; i < count; i += 1) {
    const r = Math.floor(i / cols);
    const c = i - r * cols;
    image
      .crop({ bottom: (r + 1) * ch, left: c * cw, right: (c + 1) * cw, top: r * ch })
      .toFile(path.join(outDir, frameName(i + 1)));
  }

  return count;
};

const recoverGrid = (
  board: string,
  rows: number,
  cols: number,
  frames: number,
  outDir: string,
  warn: (message: string) => void,
) => {
  try {
    const { crops } = recoverFrames(board, { cols, frames, rows, threshold: 15 });

    for (const crop of crops) {
      crop.image.toFile(path.join(outDir, `frame-${crop.label}.png`));
    }

    return crops.length;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    warn(`--recover fell back to uniform slice: ${reason}`);

    return sliceGrid(board, rows, cols, frames, outDir, warn);
  }
};

const patchFrames = (
  cellsDir: string,
  { board, frames }: FramePatch,
  count: number,
  cut: (board: string, outDir: string) => number,
) => {
  const missing = frames.find((frame) => frame < 1 || frame > count);

  if (missing !== undefined) {
    throw new Error(`cannot patch frame ${missing}: this sheet has frames 1 to ${count}`);
  }

  const patchDir = path.join(cellsDir, "_patch");
  cut(board, patchDir);

  for (const frame of frames) {
    const target = path.join(cellsDir, frameName(frame));
    const { height, width } = Bitmap.fromFile(target);
    Bitmap.fromFile(path.join(patchDir, frameName(frame)))
      .resize(width, height, "lanczos")
      .toFile(target);
  }

  rmSync(patchDir, { recursive: true });
};

const checkLegs = (
  leads: readonly (number | null)[],
  action: string,
  warn: (message: string) => void,
) => {
  const unpainted = leads.flatMap((lead, i) => (lead === null ? [i + 1] : []));

  if (unpainted.length > 0) {
    warn(`no red and blue leg found in frame ${unpainted.join(", ")}; look at those cells`);
  }

  if (isLegCycle(action)) {
    for (const [first, second] of unswappedLegs(leads)) {
      warn(
        `frames ${first} and ${second} have the same leg in front, so the ${action} limps; ` +
          `repair the one that differs from its prompt`,
      );
    }
  }
};

const readFrames = (dir: string) => globFrames(dir).map((file) => Bitmap.fromFile(file));

const pixelSnapFrames = (
  framesDir: string,
  config: Pick<SnapConfig, "kColors" | "palette" | "step">,
) => {
  const paths = globFrames(framesDir, "frame-*.png");

  if (paths.length === 0) {
    return 1;
  }

  const images = paths.map((p) => Bitmap.fromFile(p));
  const n = images.length;
  const cw = Math.max(...images.map((im) => im.width));
  const ch = Math.max(...images.map((im) => im.height));
  const strip = Bitmap.create(cw * n, ch);

  for (const [i, im] of images.entries()) {
    const x = i * cw + Math.floor((cw - im.width) / 2);
    const y = Math.floor((ch - im.height) / 2);
    strip.pasteMasked(im, x, y, im.channel(3));
  }

  const stripPath = path.join(framesDir, "_snap_strip.png");
  strip.toFile(stripPath);
  const snapped = snapImage(stripPath, { ...DEFAULT_SNAP_CONFIG, ...config });
  unlinkSync(stripPath);

  const fw = Math.floor(snapped.width / n);

  for (const [i, framePath] of paths.entries()) {
    const right = i === n - 1 ? snapped.width : (i + 1) * fw;
    snapped.crop({ bottom: snapped.height, left: i * fw, right, top: 0 }).toFile(framePath);
  }

  return strip.width / snapped.width;
};

const levelRows = (framesDir: string, cols: number) => {
  const frames = globFrames(framesDir).map((file) => ({ file, image: Bitmap.fromFile(file) }));
  const bottoms = frames.map(({ image }) => image.getBBox()?.bottom ?? 0);

  const grounds = Array.from({ length: Math.ceil(frames.length / cols) }, (_, row) =>
    Math.max(...bottoms.slice(row * cols, (row + 1) * cols)),
  );

  const ground = Math.min(...grounds.filter((y) => y > 0));

  for (const [i, { file, image }] of frames.entries()) {
    const lift = (grounds[Math.floor(i / cols)] ?? ground) - ground;
    const top = image.getBBox()?.top ?? 0;

    if (lift > 0 && lift <= top) {
      const level = Bitmap.create(image.width, image.height);
      level.paste(image, 0, -lift);
      level.toFile(file);
    }
  }
};

const readKnownCharacter = (file: string | undefined, pixelSnap: boolean) => {
  const known = file === undefined ? null : readCharacter(file);

  if (known && known.pixelArt !== pixelSnap) {
    throw new Error(
      `${file} was made ${known.pixelArt ? "with" : "without"} pixel snapping; ` +
        `process every action of a character the same way`,
    );
  }

  return known;
};

const findCharacter = (
  keyedDir: string,
  known: SpriteCharacter | null,
  warn: (message: string) => void,
) => {
  const drawn = readFrames(keyedDir);
  const drawnSize = known ? measureDrawnSize(drawn, known) : null;

  if (known && drawnSize === null) {
    warn(
      `could not find the head from ${known.action} in these frames, so their size is a guess; ` +
        `compare the two review gifs`,
    );
  }

  return { drawn, drawnSize };
};

const keyCells = (
  cellsDir: string,
  keyedDir: string,
  options: {
    action: string;
    chroma: RGB;
    legColor: RGB | undefined;
    warn: (message: string) => void;
  },
) => {
  const { action, chroma, legColor, warn } = options;

  const leads = globFrames(cellsDir, "frame-*.png").map((framePath) => {
    const cell = Bitmap.fromFile(framePath);
    const legs = legColor ? restoreLegs(cell, legColor, chroma) : { image: cell, lead: null };
    const { image } = cleanChroma(legs.image, { chroma });
    image.toFile(path.join(keyedDir, path.basename(framePath)));

    return legs.lead;
  });

  if (legColor) {
    checkLegs(leads, action, warn);
  }
};

const placeFrames = (
  keyedDir: string,
  runtimeDir: string,
  options: {
    action: string;
    charFill: number;
    characterFile: string | undefined;
    cols: number;
    known: SpriteCharacter | null;
    pixelSnap: boolean;
    snapKColors: number;
    warn: (message: string) => void;
  },
) => {
  const { action, charFill, characterFile, cols, known, pixelSnap, snapKColors, warn } = options;
  const { drawn, drawnSize } = findCharacter(keyedDir, known, warn);

  const pixelSize = pixelSnap
    ? pixelSnapFrames(keyedDir, {
        kColors: snapKColors,
        palette: known ? paletteColors(known) : undefined,
        step: known ? known.pixelSize * (drawnSize ?? 1) : undefined,
      })
    : 1;

  if (isLegCycle(action)) {
    levelRows(keyedDir, cols);
  }

  const wantedScale = known && (pixelSnap ? known.scale : known.scale / (drawnSize ?? 1));

  const { scale } = normalizeCanvas(keyedDir, runtimeDir, {
    canvas: RUNTIME_CANVAS,
    charFill,
    glob: "frame-*.png",
    pixelArt: pixelSnap,
    scale: wantedScale,
  });

  if (wantedScale !== null && scale < wantedScale) {
    warn(
      `${action} does not fit a ${RUNTIME_CANVAS.width}px frame at the character's size and was ` +
        `shrunk; start the character over with a lower char fill`,
    );
  }

  if (characterFile !== undefined && !known) {
    writeCharacter(
      characterFile,
      describeCharacter({
        action,
        drawn,
        pixelArt: pixelSnap,
        pixelSize,
        processed: readFrames(keyedDir),
        scale,
      }),
    );
  }

  return drawnSize;
};

const writeSheet = (
  outDir: string,
  runtimeDir: string,
  { action, fps, frames }: { action: string; fps: number; frames: number },
) => {
  const spritesheet = path.join(outDir, "spritesheet.png");
  const manifest = path.join(outDir, "spritesheet.json");
  const packed = packSpritesheet(runtimeDir, spritesheet, { action, fps, glob: "frame-*.png" });
  packed.sheet.toFile(spritesheet);
  writeJsonFile(manifest, packed.manifest);

  const reviewDir = path.join(outDir, "review");
  const gif = path.join(reviewDir, `${action}.gif`);
  const delayMs = Math.round(1000 / fps);

  const gifBytes = buildSequenceGif(
    Array.from({ length: frames }, (_, i) => ({
      delayMs,
      path: path.join(runtimeDir, frameName(i + 1)),
    })),
    null,
  );

  mkdirSync(reviewDir, { recursive: true });
  writeFileSync(gif, gifBytes);

  return { gif, manifest, spritesheet };
};

/**
 * Turns a generated pose board into an engine-ready animation: slices (or
 * recovers) its frames, keys out the chroma background, optionally snaps
 * them to a pixel grid, centres them on a shared canvas, packs the sheet and
 * its JSON manifest, renders a review GIF and runs sheet QC. Every output
 * lands under `outDir`, whose `cells`, `_keyed` and `runtime` folders are
 * rebuilt from scratch.
 */
export const sliceSpritesheet: (options: SliceSpritesheetOptions) => SliceSpritesheetResult = (
  options,
) => {
  const {
    action,
    board,
    charFill = 0.5,
    character: characterFile,
    chroma = [0, 255, 0],
    cols,
    legColor,
    outDir,
    patch,
    pixelSnap = true,
    qc: runSheetQc = true,
    recover = false,
    rows,
    snapKColors = 16,
    warn = (message) => process.stderr.write(`warning: ${message}\n`),
  } = options;

  const known = readKnownCharacter(characterFile, pixelSnap);
  const { defaultFrames, fps } = actionFacts(action);
  const frames = options.frames ?? Math.min(defaultFrames, rows * cols);

  const dCells = path.join(outDir, "cells");
  const dKeyed = path.join(outDir, "_keyed");
  const dRuntime = path.join(outDir, "runtime");

  for (const dir of [dCells, dKeyed, dRuntime]) {
    rmSync(dir, { force: true, recursive: true });
  }

  const cut = (from: string, to: string) =>
    (recover ? recoverGrid : sliceGrid)(from, rows, cols, frames, to, warn);

  const n = cut(board, dCells);

  if (patch) {
    patchFrames(dCells, patch, n, cut);
  }

  keyCells(dCells, dKeyed, { action, chroma, legColor, warn });

  const drawnSize = placeFrames(dKeyed, dRuntime, {
    action,
    charFill,
    characterFile,
    cols,
    known,
    pixelSnap,
    snapKColors,
    warn,
  });

  const { gif, manifest, spritesheet } = writeSheet(outDir, dRuntime, { action, fps, frames: n });

  return {
    action,
    character:
      characterFile === undefined ? null : { created: !known, drawnSize, file: characterFile },
    fps,
    frames: n,
    gif,
    manifest,
    pixelSnap,
    qc: runSheetQc ? runQc(spritesheet, null, null) : null,
    runtimeFrames: dRuntime,
    slicing: recover ? "recover" : "naive",
    spritesheet,
  };
};
