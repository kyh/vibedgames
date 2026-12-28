import type { Vec2 } from "../sim/math.ts";
import { distToLine, GRID_N, tileCenter, tileCoord, tileIndex } from "./tiles.ts";
import type { FloorType } from "./tiles.ts";

interface Disc {
  x: number;
  y: number;
  r: number;
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: FloorType;
}

const at = (x: number, y: number) => ({ x, y });

export const MOAT_INNER = 16;
export const MOAT_OUTER = 21.4;
const THRONE_HILL_R = 12.2;

/** The river enters over the falls at the hexagon's 120° corner, swells round
 *  the islet, and runs into the moat; the turned half carries it out again. */
export const RIVER_LINE = [
  at(-33, 62),
  at(-31, 52),
  at(-25, 43),
  at(-22, 34),
  at(-17, 25),
  at(-11, 17),
] as const;

const RIVER_HALF_WIDTH = 3.6;

const POOL: Disc = { r: 9.2, x: -22, y: 34 };

const ISLET: Disc = { r: 4.6, x: -22, y: 34 };

const PATHS: readonly (readonly Vec2[])[] = [
  [at(39, 22.4), at(33, 20), at(29, 13), at(24, 7), at(16, 7)],
  [at(0, 45), at(0, 38), at(2, 31), at(0, 25), at(0, 15)],
  [at(-39, 22.4), at(-33, 17), at(-28, 11), at(-24, 7), at(-16, 7)],
  [at(33, 20), at(27, 27), at(18, 30), at(9, 33), at(2, 31)],
  [at(0, 38), at(-8, 36), at(-14, 34)],
  [at(-30, 33), at(-35, 27), at(-39, 22.4)],
  [at(39, 22.4), at(41, 14), at(41, 8)],
  [at(-39, 22.4), at(-41, 14), at(-41, 8)],
  [at(18, 30), at(24, 36), at(27, 41)],
];

const PATH_HALF_WIDTH = 1.9;

const CAMP_LAWNS: readonly Disc[] = [
  { r: 8.2, x: 38.7, y: 22.4 },
  { r: 8.2, x: 0, y: 44.7 },
  { r: 8.2, x: -38.7, y: 22.4 },
];

const CLEARINGS: readonly Disc[] = [
  ...CAMP_LAWNS,
  { r: 6.4, x: 27, y: 42 },
  { r: 6.2, x: 18.5, y: 30.5 },
  { r: 27, x: 0, y: 0 },
];

const GROVES: readonly Disc[] = [
  { r: 5.4, x: 29, y: 30 },
  { r: 4.4, x: 12, y: 41 },
  { r: 4.6, x: 10, y: 27.5 },
  { r: 4.2, x: 34, y: 12 },
  { r: 5, x: -8.5, y: 29 },
  { r: 4.6, x: -10, y: 43 },
  { r: 5, x: -29, y: 22 },
  { r: 3.4, x: -34, y: 11.5 },
  { r: 4.4, x: -36, y: 35 },
  { r: 4.6, x: 18, y: 45 },
  { r: 5, x: 38, y: 36 },
  { r: 4, x: 49, y: 12 },
  { r: 4, x: -49, y: 12 },
];

const STAMPS: readonly Rect[] = [
  { t: "hill", x0: 32, x1: 48, y0: -4, y1: 4 },
  { t: "hill", x0: 36, x1: 46, y0: -6, y1: 6 },
  { t: "hillpath", x0: 36, x1: 44, y0: -2, y1: 2 },
  { t: "rampN", x0: 38, x1: 44, y0: 6, y1: 10 },
  { t: "rampE", x0: 28, x1: 32, y0: -2, y1: 2 },

  { t: "hill", x0: 4, x1: 12, y0: 32, y1: 38 },
  { t: "rampN", x0: 6, x1: 10, y0: 38, y1: 42 },
  { t: "rampE", x0: 0, x1: 4, y0: 34, y1: 38 },

  { t: "hillpath", x0: -12, x1: 12, y0: 4, y1: 10 },
  { t: "rampW", x0: 12, x1: 16, y0: 4, y1: 10 },
  { t: "bridge", x0: 16, x1: 24, y0: 4, y1: 10 },
  { t: "rampN", x0: -4, x1: 4, y0: 12, y1: 16 },
  { t: "bridge", x0: -4, x1: 4, y0: 16, y1: 22 },
  { t: "rampE", x0: -16, x1: -12, y0: 4, y1: 10 },
  { t: "bridge", x0: -24, x1: -16, y0: 4, y1: 10 },

  { t: "hedge", x0: 8, x1: 12, y0: 22, y1: 24 },
  { t: "hedge", x0: 24, x1: 26, y0: 14, y1: 20 },
  { t: "hedge", x0: -28, x1: -26, y0: 0, y1: 4 },
];

const inDisc = (d: Disc, x: number, y: number) => Math.hypot(x - d.x, y - d.y) <= d.r;

const wobble = (x: number, y: number) =>
  Math.sin(x * 0.55 + y * 0.31) * 0.9 + Math.sin(y * 0.47 - x * 0.22) * 0.8;

const FOREST_EDGE = 51;
const TENT_LINE = 49.2;

const hexReach = (x: number, y: number) => {
  let d = -Infinity;

  for (let k = 0; k < 6; k += 1) {
    const a = Math.PI / 6 + (k * Math.PI) / 3;
    d = Math.max(d, x * Math.cos(a) + y * Math.sin(a));
  }

  return d;
};

const water = (x: number, y: number) => {
  const r = Math.hypot(x, y);

  if (r > MOAT_INNER && r < MOAT_OUTER) {
    return true;
  }

  if (inDisc(ISLET, x, y)) {
    return false;
  }

  return inDisc(POOL, x, y) || distToLine(x, y, RIVER_LINE) < RIVER_HALF_WIDTH;
};

const plant: (x: number, y: number) => FloorType = (x, y) => {
  if (Math.hypot(x, y) < THRONE_HILL_R) {
    return "hillpath";
  }

  if (water(x, y)) {
    return "river";
  }

  const reach = hexReach(x, y);

  const lawn = CAMP_LAWNS.some((d) => inDisc({ ...d, r: d.r + 1.5 }, x, y));

  if (reach > (lawn ? TENT_LINE : FOREST_EDGE + wobble(x, y))) {
    return "trees";
  }

  const onPath = PATHS.some((line) => distToLine(x, y, line) < PATH_HALF_WIDTH);

  if (onPath) {
    return "path";
  }

  if (CLEARINGS.some((d) => inDisc(d, x, y))) {
    return "grass";
  }

  const wild = GROVES.some((d) => inDisc({ ...d, r: d.r + wobble(x, y) * 0.7 }, x, y));

  return wild ? "trees" : "grass";
};

const TURNED = new Map<FloorType, FloorType>([
  ["rampN", "rampS"],
  ["rampS", "rampN"],
  ["rampE", "rampW"],
  ["rampW", "rampE"],
]);

/** The default map's tiles, row by row (index = `tileIndex`). */
export const buildLayout = () => {
  const tiles: FloorType[] = Array.from({ length: GRID_N * GRID_N }, () => "grass");

  const put = (cx: number, cy: number, t: FloorType) => {
    tiles[tileIndex(cx, cy)] = t;
    tiles[tileIndex(GRID_N - 1 - cx, GRID_N - 1 - cy)] = TURNED.get(t) ?? t;
  };

  for (let cy = GRID_N / 2; cy < GRID_N; cy += 1) {
    for (let cx = 0; cx < GRID_N; cx += 1) {
      put(cx, cy, plant(tileCenter(cx), tileCenter(cy)));
    }
  }

  for (const s of STAMPS) {
    for (let cy = tileCoord(s.y0 + 0.1); cy <= tileCoord(s.y1 - 0.1); cy += 1) {
      for (let cx = tileCoord(s.x0 + 0.1); cx <= tileCoord(s.x1 - 0.1); cx += 1) {
        put(cx, cy, s.t);
      }
    }
  }

  return tiles;
};
