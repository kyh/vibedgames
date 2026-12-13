import { MAP_H, MAP_W, TILE } from "../config";
import type { WorldMap } from "./worldmap";

// Expand each layer with its own source stride. Repeat the original 4x4
// animated sea pattern so new shorelines share the old wave phase.
export const resizeIsland = (source: WorldMap): WorldMap => ({
  ...source,
  h: MAP_H,
  sprites: [...source.sprites],
  tileLayers: source.tileLayers.map(({ name, grid, w, h }) => ({
    grid: Array.from({ length: MAP_W * MAP_H }, (_, i) => {
      const x = i % MAP_W;
      const y = Math.floor(i / MAP_W);
      // The source's half-resolution forest mask has no matching tileset.
      // Live trees supply the canopy. Reading it as atlas art paints stray shadows.
      if (name === "forest") {
        return -1;
      }
      if (x < w && y < h) {
        return grid[y * w + x] ?? -1;
      }
      return name === "sea" ? (grid[(y % 4) * w + (x % 4)] ?? -1) : -1;
    }),
    h: MAP_H,
    name,
    w: MAP_W,
  })),
  w: MAP_W,
});

// A coordinate hash keeps decoration stable when an unrelated area changes.
export const variation = (x: number, y: number) => {
  const key = x + y * MAP_W;
  /* oxlint-disable no-bitwise -- integer avalanche for identical co-op placement */
  return (
    (Math.imul(key ^ (Math.imul(key, 1_597_334_677) >>> 16), 2_246_822_507) >>> 0) / 4_294_967_296
  );
  /* oxlint-enable no-bitwise */
};

// A three-slice strip, with distinct end caps and a repeating center.
export const edgeTile = (
  first: boolean,
  last: boolean,
  start: number,
  fill: number,
  end: number,
) => {
  if (first) {
    return start;
  }
  return last ? end : fill;
};

export class Painter {
  readonly map: WorldMap;
  private readonly grids = new Map<string, number[]>();
  constructor(map: WorldMap) {
    this.map = map;
    for (const layer of map.tileLayers) {
      this.grids.set(layer.name, layer.grid);
    }
  }
  private grid(layer: string, x: number, y: number) {
    const grid = this.grids.get(layer);
    if (!grid || x < 0 || y < 0 || x >= this.map.w || y >= this.map.h) {
      throw new RangeError(`${layer} (${x},${y})`);
    }
    return grid;
  }
  read(layer: string, x: number, y: number) {
    return this.grid(layer, x, y)[y * this.map.w + x] ?? -1;
  }
  tile(layer: string, x: number, y: number, value: number) {
    this.grid(layer, x, y)[y * this.map.w + x] = value;
  }
  prop(sprite: string, x: number, y: number) {
    const def = this.map.deco[sprite];
    if (!def) {
      throw new Error(`Unknown decoration ${sprite}`);
    }
    this.map.sprites.push({
      layer: "Assets_1",
      speed: 1,
      sprite,
      sx: 1,
      sy: 1,
      x: (x + 0.5) * TILE + def.ox - def.fw / 2,
      y: (y + 1) * TILE + def.oy - def.fh,
    });
  }
  grass(left: number, top: number, right: number, bottom: number) {
    for (let x = left; x <= right; x += 1) {
      const west = x === left;
      const east = x === right;
      this.tile("land", x, top, edgeTile(west, east, 200, 196, 260));
      for (let y = top + 1; y < bottom; y += 1) {
        const noise = variation(x, y);
        const turf = noise < 0.18 ? 129 + Math.floor(noise * 32) : 193;
        this.tile("land", x, y, edgeTile(west, east, 198, turf, 259));
      }
      this.tile("land", x, bottom, edgeTile(west, east, 262, 261, 263));
      this.tile("land", x, bottom + 1, edgeTile(west, east, 149, 203, 147));
      this.tile("land", x, bottom + 2, edgeTile(west, east, 1_048_979, 148, 403));
    }
  }
  trail(x1: number, y1: number, x2: number, y2: number) {
    if (x1 !== x2 && y1 !== y2) {
      throw new Error("Trails must follow a tile axis");
    }
    const steps = Math.abs(x2 - x1) + Math.abs(y2 - y1);
    for (let i = 0; i <= steps; i += 1) {
      const x = x1 + i * Math.sign(x2 - x1);
      const y = y1 + i * Math.sign(y2 - y1);
      this.tile("paths", x, y, variation(x, y) < 0.25 ? 458 : 449);
      for (const [dx, dy, v] of [
        [0, -1, 452],
        [0, 1, 517],
        [-1, 0, 454],
        [1, 0, 515],
      ] as const) {
        if (
          x + dx >= 0 &&
          y + dy >= 0 &&
          x + dx < this.map.w &&
          y + dy < this.map.h &&
          this.read("paths", x + dx, y + dy) < 0
        ) {
          this.tile("paths", x + dx, y + dy, v);
        }
      }
    }
  }
}

// A footbridge copied from the farm's north crossing, including the end caps.
export const footbridge = (p: Painter, x: number, top: number, bottom: number): void => {
  for (let y = top; y <= bottom; y += 1) {
    const middle = y === bottom ? 20 : 14;
    const source = y === top ? 12 : middle;
    for (let dx = -1; dx <= 1; dx += 1) {
      p.tile("paths", x + dx, y, p.read("paths", 7 + dx, source));
    }
  }
};
