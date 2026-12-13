import { edgeTile, variation } from "./painter";
import type { Painter } from "./painter";

type Route = readonly (readonly [number, number])[];
export const trail = (p: Painter, route: Route) => {
  let [previous] = route;
  for (const point of route) {
    if (previous) {
      p.trail(previous[0], previous[1], point[0], point[1]);
    }
    previous = point;
  }
};

export const bridge = (p: Painter, left: number, right: number, y: number) => {
  for (let x = left; x <= right; x += 1) {
    p.tile("paths", x, y - 1, 744);
    p.tile("paths", x, y, 808);
    p.tile("paths", x, y + 1, 872);
  }
};

// Place the stems behind the half-height apron. Drawing just the feet in
// the row below leaves a strip of water between the post and the deck.
export const bridgePier = (p: Painter, x: number, y: number, tall = false) => {
  const hasApron = p.read("paths", x, y + 1) === 872;
  p.tile("paths", x, y + 1, 101);
  if (hasApron) {
    p.tile("shadows", x, y + 1, 872);
  }
  if (tall) {
    p.tile("decoration_01", x, y + 2, 357);
  }
  p.tile("decoration_01", x, y + (tall ? 3 : 2), 165);
};

// The north and south strips include their end tiles. Start the diagonals
// one row in to avoid a full tile of exposed water beside each corner.
export const lake = (p: Painter, left: number, top: number, right: number, bottom: number) => {
  for (let y = top; y <= bottom; y += 1) {
    const inset = Math.max(0, 3 - Math.min(y - top, bottom - y));
    const l = left + inset;
    const r = right - inset;
    for (let x = l; x <= r; x += 1) {
      let v = variation(x, y) < 0.09 ? 543 : 470;
      if (y === top) {
        v = 473;
      } else if (y === bottom) {
        v = 538;
      } else if (x === l) {
        v = edgeTile(y < top + 3, y > bottom - 3, 471, 475, 474);
      } else if (x === r) {
        v = edgeTile(y < top + 3, y > bottom - 3, 472, 536, 534);
      }
      p.tile("land", x, y, v);
    }
  }
  p.prop("spr_deco_duck_01", left + 3, top + 3);
};

// A continuous raised coast with headlands instead of repeating rectangular rooms.
// Each band gives the inclusive last column and the north/south bank elevations.
export const coast = (
  p: Painter,
  start: number,
  bands: readonly (readonly [number, number, number])[],
) => {
  let left = start;
  for (const [right, top, bottom] of bands) {
    p.grass(left, top, right, bottom);
    if (left !== start) {
      for (let y = top; y <= bottom; y += 1) {
        const west = p.read("land", left - 1, y);
        if (west === 263 && y === bottom) {
          for (const x of [left - 1, left]) {
            p.tile("land", x, y + 1, 203);
            p.tile("land", x, y + 2, 148);
          }
        }
        if (west === 259 || west === 260 || west === 263) {
          p.tile("land", left - 1, y, edgeTile(west === 260, west === 263, 196, 193, 261));
          p.tile("land", left, y, edgeTile(y === top, y === bottom, 196, 193, 261));
        }
      }
    }
    left = right + 1;
  }
};

export const cottage = (p: Painter, left: number, top: number) => {
  for (let x = 0; x < 3; x += 1) {
    for (let y = 0; y < 3; y += 1) {
      p.tile("building", left + x, top + y, p.read("building", 22 + x, 17 + y));
    }
    p.tile("shadows", left + x, top + 3, p.read("shadows", 22 + x, 20));
  }
};

export const fence = (p: Painter, x1: number, x2: number, y: number) => {
  // Mirror the solid end post. Atlas 170 looks similar, but marks an open gate.
  const rightPost = 1_048_576 + 166;
  for (let x = x1; x <= x2; x += 1) {
    p.tile("decoration_01", x, y, edgeTile(x === x1, x === x2, 166, 167, rightPost));
  }
};

// A pair of hand-drawn skyline profiles per island, one height per column.
// A one-tile change gets a diagonal cap, with a matching cliff and sea foam
// beneath it. Draw the bay and its collision from the same terrain stamps.
export const headland = (p: Painter, left: number, north: number[], south: number[]): void => {
  if (north.length !== south.length) {
    throw new RangeError("Mismatched shoreline profiles");
  }
  for (const [i, top] of north.entries()) {
    const bottom = south[i];
    if (bottom === undefined) {
      continue;
    }
    const x = left + i;
    const west = i === 0;
    const east = i === north.length - 1;
    const nw = (north[i - 1] ?? top + 1) > top;
    const ne = (north[i + 1] ?? top + 1) > top;
    const sw = (south[i - 1] ?? bottom - 1) < bottom;
    const se = (south[i + 1] ?? bottom - 1) < bottom;
    p.tile("land", x, top, edgeTile(nw, ne, 200, 196, 260));
    for (let y = top + 1; y < bottom; y += 1) {
      const noise = variation(x, y);
      const turf = noise < 0.21 ? 129 + Math.floor(noise * 28) : 193;
      p.tile("land", x, y, edgeTile(west, east, 198, turf, 259));
    }
    p.tile("land", x, bottom, edgeTile(sw, se, 262, 261, 263));
    p.tile("land", x, bottom + 1, edgeTile(sw, se, 149, 203, 147));
    p.tile("land", x, bottom + 2, edgeTile(sw, se, 1_048_979, 148, 403));
  }
};

// Round the exposed corners of dirt paths after all the branches have joined.
export const roundPaths = (
  p: Painter,
  left: number,
  top: number,
  right: number,
  bottom: number,
): void => {
  const paved = (x: number, y: number) => {
    const v = p.read("paths", x, y);
    return v === 449 || v === 458 || v === 450 || v === 451 || v === 453 || v === 513;
  };
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      if (!paved(x, y)) {
        continue;
      }
      const west = paved(x - 1, y);
      const east = paved(x + 1, y);
      const north = paved(x, y - 1);
      const south = paved(x, y + 1);
      if (west === east || north === south) {
        continue;
      }
      const upper = west ? 451 : 450;
      const lower = west ? 513 : 453;
      p.tile("paths", x, y, south ? upper : lower);
    }
  }
};
