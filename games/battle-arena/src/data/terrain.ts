import { buildLayout } from "./layout.ts";
import {
  FLOOR_TYPES,
  GRID_HALF,
  GRID_N,
  HILL_H,
  isHill,
  isRamp,
  TILE,
  tileAt,
  tileCenter,
  tileCoord,
  tileIndex,
} from "./tiles.ts";
import type { FloorType } from "./tiles.ts";

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));

  return t * t * (3 - 2 * t);
};

/** Depth of the river bed below the forest floor, and where its surface sits. */
export const RIVER_DEPTH = 0.85;
export const WATER_Y = -0.3;
const BRIDGE_Y = 0.22;

/** Thickness of the grass laid over the earth. */
export const LAWN = 0.1;

/** Samples per tile side in the smoothed fields below. */
export const FIELD_SUB = 4;
export const FIELD_N = GRID_N * FIELD_SUB + 1;
export const FIELD_STEP = TILE / FIELD_SUB;

/** Every client carries the same tiles; the editor repaints them in place. */
export const TILES: FloorType[] = buildLayout();

/** A 0–1 field over the grid's corners: where `inside` holds, blurred so tile
 *  steps become round shores. A straight edge stays on its tile line at 0.5. */
export const smoothField = (inside: (t: FloorType) => boolean, reach = 2) => {
  const at = (i: number) => {
    const t = TILES[i];

    return t !== undefined && inside(t) ? 1 : 0;
  };

  let src = new Float32Array(FIELD_N * FIELD_N);

  for (let j = 0; j < FIELD_N; j += 1) {
    const cy1 = Math.min(GRID_N - 1, Math.floor(j / FIELD_SUB));
    const cy0 = j % FIELD_SUB === 0 ? Math.max(0, cy1 - 1) : cy1;
    const topY = j === FIELD_N - 1 ? GRID_N - 1 : cy1;

    for (let i = 0; i < FIELD_N; i += 1) {
      const cx1 = Math.min(GRID_N - 1, Math.floor(i / FIELD_SUB));
      const cx0 = i % FIELD_SUB === 0 ? Math.max(0, cx1 - 1) : cx1;
      src[j * FIELD_N + i] =
        (at(tileIndex(cx0, cy0)) +
          at(tileIndex(cx1, cy0)) +
          at(tileIndex(cx0, topY)) +
          at(tileIndex(cx1, topY))) /
        4;
    }
  }

  for (let pass = 0; pass < 2; pass += 1) {
    for (const stride of [1, FIELD_N]) {
      const dst = new Float32Array(src.length);

      for (let j = 0; j < FIELD_N; j += 1) {
        for (let i = 0; i < FIELD_N; i += 1) {
          const along = stride === 1 ? i : j;
          const here = j * FIELD_N + i;
          let sum = 0;

          for (let k = -reach; k <= reach; k += 1) {
            const to = Math.min(FIELD_N - 1, Math.max(0, along + k));
            sum += src[here + (to - along) * stride] ?? 0;
          }

          dst[here] = sum / (reach * 2 + 1);
        }
      }

      src = dst;
    }
  }

  return src;
};

/** Bilinear read of a `smoothField` at a world position. */
export const readField = (field: Float32Array, x: number, y: number) => {
  const fx = Math.min(FIELD_N - 1.001, Math.max(0, (x + GRID_HALF) / FIELD_STEP));
  const fy = Math.min(FIELD_N - 1.001, Math.max(0, (y + GRID_HALF) / FIELD_STEP));
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const u = fx - i;
  const v = fy - j;
  const row = j * FIELD_N + i;
  const top = (field[row] ?? 0) * (1 - u) + (field[row + 1] ?? 0) * u;
  const low = (field[row + FIELD_N] ?? 0) * (1 - u) + (field[row + FIELD_N + 1] ?? 0) * u;

  return top * (1 - v) + low * v;
};

const isWet = (t: FloorType) => t === "river" || t === "bridge";

/** How much river there is at a point: 0 on land, 0.5 at the bank's middle. */
export const riverField = smoothField(isWet);

/** Repaint one tile (editor) or a whole map; call `settleTiles` after. */
export const paintTile = (index: number, t: FloorType) => {
  if (index >= 0 && index < TILES.length) {
    TILES[index] = t;
  }
};

const watchers = new Set<() => void>();

/** Run after the tiles change: derived grids (walls, routes) hang on this. */
export const onTilesChanged = (run: () => void) => {
  watchers.add(run);
};

/** Recompute everything derived from TILES. */
export const settleTiles = () => {
  riverField.set(smoothField(isWet));

  for (const run of watchers) {
    run();
  }
};

/** Put the authored map back. */
export const resetTiles = () => {
  for (const [i, t] of buildLayout().entries()) {
    TILES[i] = t;
  }

  settleTiles();
};

export const floorAt = (x: number, y: number) => TILES[tileAt(x, y)] ?? "trees";

/** Land height of the river's bank and bed, wherever that is. */
export const bedHeight = (x: number, y: number) =>
  -RIVER_DEPTH * smoothstep(0.32, 0.92, readField(riverField, x, y));

const RAMP_DIR = {
  rampE: { x: 1, y: 0 },
  rampN: { x: 0, y: -1 },
  rampS: { x: 0, y: 1 },
  rampW: { x: -1, y: 0 },
} as const;

export const rampDir = (t: FloorType) => (isRamp(t) ? RAMP_DIR[t] : null);

/** How far up its ramp a point is, 0 at the foot and 1 at the top. A ramp is
 *  the run of like tiles along its own direction. */
export const rampClimb = (x: number, y: number) => {
  const cx = tileCoord(x);
  const cy = tileCoord(y);
  const t = TILES[tileIndex(cx, cy)] ?? "grass";
  const dir = rampDir(t);

  if (!dir) {
    return 0;
  }

  let behind = 0;
  let ahead = 0;

  while (TILES[tileIndex(cx - dir.x * (behind + 1), cy - dir.y * (behind + 1))] === t) {
    behind += 1;
  }

  while (TILES[tileIndex(cx + dir.x * (ahead + 1), cy + dir.y * (ahead + 1))] === t) {
    ahead += 1;
  }

  const inTile = ((x - tileCenter(cx)) * dir.x + (y - tileCenter(cy)) * dir.y) / TILE + 0.5;

  return Math.min(1, Math.max(0, (behind + inTile) / (behind + 1 + ahead)));
};

/** Render height of the ground at sim-plane (x, y): hill tops, ramps, bridge
 *  decks, and the river's bed. */
export const terrainHeight = (x: number, y: number) => {
  const t = floorAt(x, y);

  if (isHill(t)) {
    return HILL_H + LAWN / 2;
  }

  if (isRamp(t)) {
    return HILL_H * rampClimb(x, y);
  }

  if (t === "bridge") {
    return BRIDGE_Y;
  }

  return bedHeight(x, y) + (t === "grass" ? LAWN : 0);
};

/** Height things float or lie at: the ground, or the water over it. */
export const surfaceHeight = (x: number, y: number) => Math.max(WATER_Y, terrainHeight(x, y));

export const isWater = (x: number, y: number) =>
  floorAt(x, y) !== "bridge" && terrainHeight(x, y) < WATER_Y;

export const isFloorName = (v: string): v is FloorType => FLOOR_TYPES.some((t) => t === v);
