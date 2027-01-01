import { existsSync, readFileSync } from "node:fs";

import { isFiniteJsonNumber, isJsonObject, isJsonString, parseJsonText } from "../asset/json.ts";
import type { JsonValue } from "../asset/json.ts";
import { writeJsonFile } from "../asset/paths.ts";
import { Bitmap } from "../image/raster.ts";
import type { RGB } from "../image/raster.ts";
import { median } from "./frames.ts";

/**
 * What a character's first action settles for all its later ones. Each pose
 * board is drawn and measured on its own, so without this a crouch comes out
 * enlarged to a standing height and every action gets its own palette.
 */
export interface SpriteCharacter {
  kind: "sprite-character";
  version: 1;
  /** The action the values came from. */
  action: string;
  pixelArt: boolean;
  /** Runtime pixels per pixel of the processed frames. */
  scale: number;
  /** Board pixels in one art pixel; 1 when the frames were not snapped. */
  pixelSize: number;
  /** `#rrggbb`, empty when the frames were not snapped. */
  palette: string[];
  /** The top of the first frame, base64 PNG at board size: a head keeps its size in every pose. */
  head: string;
}

const HEAD_FRACTION = 0.36;
const OPAQUE = 128;

const toHex = (value: number) => value.toString(16).padStart(2, "0");

const paletteOf = (frames: Bitmap[]) => {
  const colors = new Set<string>();

  for (const { data } of frames) {
    for (let p = 0; p < data.length; p += 4) {
      if ((data[p + 3] ?? 0) > 0) {
        colors.add(`#${toHex(data[p] ?? 0)}${toHex(data[p + 1] ?? 0)}${toHex(data[p + 2] ?? 0)}`);
      }
    }
  }

  return [...colors].toSorted();
};

const headOf = (frame: Bitmap) => {
  const box = frame.getBBox(OPAQUE);

  if (!box) {
    return null;
  }

  const top = frame.crop({
    ...box,
    bottom: box.top + Math.max(4, Math.round((box.bottom - box.top) * HEAD_FRACTION)),
  });

  const tight = top.getBBox(OPAQUE);

  return tight ? top.crop(tight) : null;
};

/** `drawn` are the keyed frames as the board drew them; `processed` are the same after snapping. */
export const describeCharacter: (options: {
  action: string;
  drawn: Bitmap[];
  processed: Bitmap[];
  pixelArt: boolean;
  pixelSize: number;
  scale: number;
}) => SpriteCharacter = ({ action, drawn, pixelArt, pixelSize, processed, scale }) => {
  const head = drawn.map(headOf).find((found) => found !== null);

  if (!head) {
    throw new Error("cannot describe a character from empty frames");
  }

  return {
    action,
    head: head.toBuffer().toString("base64"),
    kind: "sprite-character",
    palette: pixelArt ? paletteOf(processed) : [],
    pixelArt,
    pixelSize,
    scale,
    version: 1,
  };
};

export const writeCharacter = (file: string, character: SpriteCharacter) => {
  writeJsonFile(file, character);
};

const isPalette = (value: JsonValue | undefined): value is string[] =>
  Array.isArray(value) &&
  value.every((color) => isJsonString(color) && /^#[\da-f]{6}$/iu.test(color));

/** Reads a character file, or null when this is the character's first action. */
export const readCharacter: (file: string) => SpriteCharacter | null = (file) => {
  if (!existsSync(file)) {
    return null;
  }

  const data = parseJsonText(readFileSync(file, "utf-8"));

  if (!isJsonObject(data) || data.kind !== "sprite-character") {
    throw new Error(`not a character file written by slice-spritesheet --character: ${file}`);
  }

  const { action, head, palette, pixelArt, pixelSize, scale } = data;

  if (
    !isJsonString(action) ||
    !isJsonString(head) ||
    !isPalette(palette) ||
    !isFiniteJsonNumber(scale) ||
    !isFiniteJsonNumber(pixelSize) ||
    scale <= 0 ||
    pixelSize <= 0
  ) {
    throw new Error(`character file is damaged, delete it to start over: ${file}`);
  }

  return {
    action,
    head,
    kind: "sprite-character",
    palette,
    pixelArt: pixelArt === true,
    pixelSize,
    scale,
    version: 1,
  };
};

export const paletteColors = (character: SpriteCharacter) =>
  character.palette.map(
    (hex) =>
      [
        Number.parseInt(hex.slice(1, 3), 16),
        Number.parseInt(hex.slice(3, 5), 16),
        Number.parseInt(hex.slice(5, 7), 16),
      ] satisfies RGB,
  );

interface Match {
  score: number;
  scale: number;
  x: number;
  y: number;
}

const mismatch = (image: Bitmap, template: Bitmap, left: number, top: number, limit: number) => {
  const pixels = template.width * template.height;
  const give = limit * pixels;
  let total = 0;

  for (let y = 0; y < template.height; y += 1) {
    for (let x = 0; x < template.width; x += 1) {
      const t = template.index(x, y);
      const drawn = (template.data[t + 3] ?? 0) >= OPAQUE;
      const inside = image.contains(left + x, top + y);
      const i = inside ? image.index(left + x, top + y) : 0;
      const present = inside && (image.data[i + 3] ?? 0) >= OPAQUE;

      if (drawn !== present) {
        total += 1;
      } else if (drawn) {
        const distance =
          Math.abs((template.data[t] ?? 0) - (image.data[i] ?? 0)) +
          Math.abs((template.data[t + 1] ?? 0) - (image.data[i + 1] ?? 0)) +
          Math.abs((template.data[t + 2] ?? 0) - (image.data[i + 2] ?? 0));

        total += Math.min(1, distance / 256);
      }
    }

    if (total > give) {
      return Infinity;
    }
  }

  return total / pixels;
};

const resizeBy = (image: Bitmap, factor: number) =>
  image.resize(
    Math.max(1, Math.round(image.width * factor)),
    Math.max(1, Math.round(image.height * factor)),
    "bilinear",
  );

const COARSE_HEIGHT = 20;
const FINE_HEIGHT = 48;
const SCALE_STEP = 1.05;
const SCALE_STEPS = 12;
const MAX_MISMATCH = 0.42;

const findHead = (frame: Bitmap, head: Bitmap) => {
  const box = frame.getBBox(OPAQUE);

  if (!box) {
    return null;
  }

  const body = frame.crop(box);

  const search = (
    height: number,
    scales: number[],
    around: { x: number; y: number; reach: number } | null,
  ) => {
    const working = height / head.height;
    const image = resizeBy(body, working);
    let best: Match = { scale: 1, score: Infinity, x: 0, y: 0 };

    for (const scale of scales) {
      const template = resizeBy(head, working * scale);

      const from = around
        ? { x: Math.round(around.x * working), y: Math.round(around.y * working) }
        : { x: 0, y: 0 };

      const reach = around
        ? { x: around.reach, y: around.reach }
        : { x: image.width - 1, y: image.height - 1 };

      for (let y = around ? from.y - reach.y : -2; y <= from.y + reach.y; y += 1) {
        for (let x = around ? from.x - reach.x : -2; x <= from.x + reach.x; x += 1) {
          const score = mismatch(image, template, x, y, best.score);

          if (score < best.score) {
            best = { scale, score, x: x / working, y: y / working };
          }
        }
      }
    }

    return best;
  };

  const coarse = search(
    COARSE_HEIGHT,
    Array.from({ length: SCALE_STEPS * 2 + 1 }, (_, i) => SCALE_STEP ** (i - SCALE_STEPS)),
    null,
  );

  return search(
    FINE_HEIGHT,
    Array.from({ length: 13 }, (_, i) => coarse.scale * (1 + (i - 6) * 0.01)),
    { reach: 4, x: coarse.x, y: coarse.y },
  );
};

/**
 * How large these frames draw the character next to its first action: 1.1
 * means 10% larger. Null when no frame shows the head clearly enough to say.
 */
export const measureDrawnSize = (frames: Bitmap[], character: SpriteCharacter) => {
  const head = Bitmap.fromBuffer(Buffer.from(character.head, "base64"));

  const matches = frames
    .flatMap((frame) => {
      const match = findHead(frame, head);

      return match && match.score <= MAX_MISMATCH ? [match] : [];
    })
    .toSorted((a, b) => a.score - b.score)
    .slice(0, 5);

  return matches.length === 0 ? null : median(matches.map((match) => match.scale));
};
