import type { Vec2 } from "../sim/math.ts";

/** Side of one terrain tile (world units). Everything about the ground — what
 *  it looks like, what blocks, how high it is — is read from this grid. */
export const TILE = 2;

/** Tiles per side; the grid spans ±GRID_HALF on both axes. */
export const GRID_N = 66;
export const GRID_HALF = (GRID_N * TILE) / 2;

/** Height of a hill's top above the forest floor. */
export const HILL_H = 2;

/** What a tile can be. Trees and hedges block; ramps climb toward the compass
 *  point in their name (north is −y); everything else is walked on. */
export const FLOOR_TYPES = [
  "grass",
  "path",
  "river",
  "bridge",
  "trees",
  "hedge",
  "hill",
  "hillpath",
  "rampN",
  "rampE",
  "rampS",
  "rampW",
] as const;

export type FloorType = (typeof FLOOR_TYPES)[number];

export const tileIndex = (cx: number, cy: number) => cy * GRID_N + cx;

/** Grid column/row holding a world coordinate, clamped onto the grid. */
export const tileCoord = (v: number) =>
  Math.min(GRID_N - 1, Math.max(0, Math.floor((v + GRID_HALF) / TILE)));

/** World coordinate of a tile column/row's center. */
export const tileCenter = (c: number) => (c + 0.5) * TILE - GRID_HALF;

export const tileAt = (x: number, y: number) => tileIndex(tileCoord(x), tileCoord(y));

export const isRamp = (t: FloorType) =>
  t === "rampN" || t === "rampE" || t === "rampS" || t === "rampW";

export const isHill = (t: FloorType) => t === "hill" || t === "hillpath";

export const isBlocked = (t: FloorType) => t === "trees" || t === "hedge";

const distToSegment = (x: number, y: number, a: Vec2, b: Vec2) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));

  return Math.hypot(x - a.x - dx * t, y - a.y - dy * t);
};

export const distToLine = (x: number, y: number, line: readonly Vec2[]) => {
  let best = Infinity;

  for (let i = 1; i < line.length; i += 1) {
    const a = line[i - 1];
    const b = line[i];

    if (a && b) {
      best = Math.min(best, distToSegment(x, y, a, b));
    }
  }

  return best;
};
