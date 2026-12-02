import {
  GRID,
  ZONE_FINAL,
  ZONE_GAP_FIRST,
  ZONE_GAP_LAST,
  ZONE_START,
  ZONE_SUDDEN_DELAY,
  ZONE_SUDDEN_GAP,
  ZONE_SWEEP,
} from "../shared/constants.ts";
import { idx, ringOf } from "./map.ts";


/** The last ring of the main squeeze: inside it, `ZONE_FINAL` cells across stay open for a while. */
export const lastRing = (grid = GRID) => Math.floor((grid - ZONE_FINAL) / 2) - 1;

/** The middle cell's ring: sudden death ends there, so every round ends. */
export const centreRing = (grid = GRID) => Math.floor((grid - 1) / 2);

/** Seconds after the go that ring `k` (1 = just inside the edge) starts to fall. */
export const ringStart = (k: number, grid = GRID) => {
  const rings = Math.max(1, lastRing(grid));
  let t = ZONE_START;

  for (let i = 1; i < Math.min(k, rings); i += 1) {
    const f = (i - 1) / Math.max(1, rings - 1);
    t += ZONE_GAP_FIRST + (ZONE_GAP_LAST - ZONE_GAP_FIRST) * f;
  }

  if (k > rings) {
    t += ZONE_SWEEP + ZONE_SUDDEN_DELAY + (k - rings - 1) * ZONE_SUDDEN_GAP;
  }

  return t;
};

const alongRing = (x: number, y: number, k: number, grid: number) => {
  const lo = k;
  const hi = grid - 1 - k;
  const side = hi - lo;

  if (side <= 0) {
    return 0;
  }

  let d: number;

  if (y === lo) {
    d = x - lo;
  } else if (x === hi) {
    d = side + (y - lo);
  } else if (y === hi) {
    d = 2 * side + (hi - x);
  } else {
    d = 3 * side + (hi - y);
  }

  return d / (4 * side);
};

/** Seconds after the go that a cell is crushed (the edge ring always is). */
export const fallTime = (x: number, y: number, grid = GRID) => {
  const k = ringOf(x, y, grid);

  if (k === 0) {
    return -Infinity;
  }

  return ringStart(k, grid) + alongRing(x, y, k, grid) * ZONE_SWEEP;
};

/** Every cell's fall time, worked out once per board size. */
export const fallTable = (grid = GRID) => {
  const table = new Float32Array(grid * grid);

  for (let y = 0; y < grid; y += 1) {
    for (let x = 0; x < grid; x += 1) {
      table[idx(x, y, grid)] = fallTime(x, y, grid);
    }
  }

  return table;
};

/** The inner edge of the open play area at a time after the go: cells with ring >= this are open. */
export const openRing = (since: number, grid = GRID) => {
  let k = 1;

  while (k <= centreRing(grid) && ringStart(k, grid) + ZONE_SWEEP <= since) {
    k += 1;
  }

  return k;
};
