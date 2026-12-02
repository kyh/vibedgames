import { GRID } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";
import type { Rng } from "../shared/random.ts";

/** What stands on a cell. */
export const CELL = {
  crate: 3,
  floor: 0,
  grave: 6,
  hard: 1,
  pillar: 2,
  water: 4,
  zone: 5,
} as const;

export type CellKind = (typeof CELL)[keyof typeof CELL];

/** How a cell's floor is painted (render only). 0–3 are district tints. */
export const STYLE = { bridge: 5, pad: 4 } as const;

export interface Pool {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Pad {
  /** Centre cell. */
  x: number;
  y: number;
}

export interface GameMap {
  seed: number;
  grid: number;
  cells: Uint8Array;
  style: Uint8Array;
  spawns: number[];
  pools: Pool[];
  pads: Pad[];
}

export const idx = (x: number, y: number, grid = GRID) => y * grid + x;

export const inside = (x: number, y: number, grid = GRID) =>
  x >= 0 && y >= 0 && x < grid && y < grid;

/** Ring index of a cell: 0 on the outer edge, growing inwards. */
export const ringOf = (x: number, y: number, grid = GRID) =>
  Math.min(x, y, grid - 1 - x, grid - 1 - y);

/** Cells a body can never stand on, whatever burns. */
export const isSolid = (kind: number) =>
  kind === CELL.hard || kind === CELL.pillar || kind === CELL.water || kind === CELL.zone;

/** Cells that stop a body: the solid ones, crates and graves. */
export const isBlocking = (kind: number) => kind !== CELL.floor;

const free = (cells: Uint8Array, style: Uint8Array, x: number, y: number, grid: number) =>
  inside(x, y, grid) &&
  cells[idx(x, y, grid)] === CELL.floor &&
  style[idx(x, y, grid)] !== STYLE.pad &&
  style[idx(x, y, grid)] !== STYLE.bridge;

const areaFree = (
  cells: Uint8Array,
  style: Uint8Array,
  x0: number,
  y0: number,
  w: number,
  h: number,
  grid: number,
  margin = 1,
) => {
  for (let y = y0 - margin; y < y0 + h + margin; y += 1) {
    for (let x = x0 - margin; x < x0 + w + margin; x += 1) {
      if (ringOf(x, y, grid) < 2 || !free(cells, style, x, y, grid)) {
        return false;
      }
    }
  }

  return true;
};

const districts = (rng: Rng, grid: number, style: Uint8Array) => {
  const seeds = Array.from({ length: 9 }, (_, i) => ({
    tint: i % 4,
    x: rng() * grid,
    y: rng() * grid,
  }));

  for (let y = 0; y < grid; y += 1) {
    for (let x = 0; x < grid; x += 1) {
      let best = 0;
      let bestD = Infinity;

      for (const [i, s] of seeds.entries()) {
        const d = Math.abs(s.x - x) + Math.abs(s.y - y);

        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }

      style[idx(x, y, grid)] = seeds[best]?.tint ?? 0;
    }
  }
};

const placePads = (rng: Rng, grid: number, cells: Uint8Array, style: Uint8Array, pads: Pad[]) => {
  for (let tries = 0; tries < 80 && pads.length < 2; tries += 1) {
    const x0 = 3 + Math.floor(rng() * (grid - 12));
    const y0 = 3 + Math.floor(rng() * (grid - 12));

    if (!areaFree(cells, style, x0, y0, 7, 7, grid, 2)) {
      continue;
    }

    const gaps = new Set<number>();

    const sides = [
      idx(x0 + 3, y0, grid),
      idx(x0 + 3, y0 + 6, grid),
      idx(x0, y0 + 3, grid),
      idx(x0 + 6, y0 + 3, grid),
    ];

    const skip = Math.floor(rng() * 4);

    for (const [i, side] of sides.entries()) {
      if (i !== skip) {
        gaps.add(side);
      }
    }

    for (let y = y0; y < y0 + 7; y += 1) {
      for (let x = x0; x < x0 + 7; x += 1) {
        const at = idx(x, y, grid);
        const edge = x === x0 || y === y0 || x === x0 + 6 || y === y0 + 6;

        if (edge && !gaps.has(at)) {
          cells[at] = CELL.water;
        } else {
          cells[at] = CELL.floor;
          style[at] = edge ? STYLE.bridge : STYLE.pad;
        }
      }
    }

    pads.push({ x: x0 + 3, y: y0 + 3 });
  }
};

const placePools = (
  rng: Rng,
  grid: number,
  cells: Uint8Array,
  style: Uint8Array,
  pools: Pool[],
) => {
  const want = Math.round(grid / 9);

  for (let tries = 0; tries < 200 && pools.length < want; tries += 1) {
    const across = rng() < 0.6;
    const long = 7 + Math.floor(rng() * 8);
    const thick = rng() < 0.4 ? 2 : 1;
    const w = across ? long : thick;
    const h = across ? thick : long;
    const x0 = 2 + Math.floor(rng() * (grid - w - 4));
    const y0 = 2 + Math.floor(rng() * (grid - h - 4));

    if (!areaFree(cells, style, x0, y0, w, h, grid, 1)) {
      continue;
    }

    const bridges = new Set<number>();

    for (let k = 2 + Math.floor(rng() * 2); k < long - 1; k += 5 + Math.floor(rng() * 2)) {
      bridges.add(k);
    }

    for (let y = y0; y < y0 + h; y += 1) {
      for (let x = x0; x < x0 + w; x += 1) {
        const along = across ? x - x0 : y - y0;
        const at = idx(x, y, grid);

        if (bridges.has(along)) {
          style[at] = STYLE.bridge;
        } else {
          cells[at] = CELL.water;
        }
      }
    }

    pools.push({ h, w, x: x0, y: y0 });
  }
};

const placeVents = (rng: Rng, grid: number, cells: Uint8Array, style: Uint8Array) => {
  const want = Math.round((grid * grid) / 70);
  let placed = 0;

  for (let tries = 0; tries < want * 8 && placed < want; tries += 1) {
    const w = rng() < 0.5 ? 2 : 1 + Math.floor(rng() * 3);
    const h = rng() < 0.5 ? 2 : 1 + Math.floor(rng() * 2);
    const x0 = 2 + Math.floor(rng() * (grid - w - 4));
    const y0 = 2 + Math.floor(rng() * (grid - h - 4));

    if (!areaFree(cells, style, x0, y0, w, h, grid, 1)) {
      continue;
    }

    for (let y = y0; y < y0 + h; y += 1) {
      for (let x = x0; x < x0 + w; x += 1) {
        cells[idx(x, y, grid)] = CELL.hard;
      }
    }

    placed += 1;
  }
};

const placePillars = (rng: Rng, grid: number, cells: Uint8Array, style: Uint8Array) => {
  const want = Math.round((grid * grid) / 90);
  let placed = 0;

  for (let tries = 0; tries < want * 6 && placed < want; tries += 1) {
    const x = 2 + Math.floor(rng() * (grid - 4));
    const y = 2 + Math.floor(rng() * (grid - 4));

    if (!areaFree(cells, style, x, y, 1, 1, grid, 1)) {
      continue;
    }

    cells[idx(x, y, grid)] = CELL.pillar;
    placed += 1;
  }
};

const passable = (kind: number) => !isSolid(kind);

const floodFrom = (grid: number, cells: Uint8Array) => {
  const seen = new Uint8Array(grid * grid);
  const mid = Math.floor(grid / 2);
  let start = idx(mid, mid, grid);

  if (!passable(cells[start] ?? CELL.hard)) {
    start = cells.findIndex(
      (kind, i) => passable(kind) && ringOf(i % grid, Math.trunc(i / grid), grid) > 0,
    );
  }

  const queue = [start];
  seen[start] = 1;

  for (const at of queue) {
    const x = at % grid;
    const y = Math.trunc(at / grid);

    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;

      if (!inside(nx, ny, grid)) {
        continue;
      }

      const n = idx(nx, ny, grid);

      if (seen[n] === 0 && passable(cells[n] ?? CELL.hard)) {
        seen[n] = 1;
        queue.push(n);
      }
    }
  }

  return seen;
};

const breakWallBeside = (
  grid: number,
  cells: Uint8Array,
  style: Uint8Array,
  seen: Uint8Array,
  at: number,
) => {
  const x = at % grid;
  const y = Math.trunc(at / grid);

  for (const [dx, dy] of DIRS) {
    const wx = x + dx;
    const wy = y + dy;
    const w = idx(wx, wy, grid);

    if (ringOf(wx, wy, grid) === 0 || passable(cells[w] ?? CELL.zone)) {
      continue;
    }

    const reached = DIRS.some(([ex, ey]) => {
      const e = idx(wx + ex, wy + ey, grid);

      return inside(wx + ex, wy + ey, grid) && seen[e] === 1;
    });

    if (reached) {
      if (cells[w] === CELL.water) {
        style[w] = STYLE.bridge;
      }

      cells[w] = CELL.floor;

      return true;
    }
  }

  return false;
};

const connect = (grid: number, cells: Uint8Array, style: Uint8Array) => {
  for (let pass = 0; pass < 40; pass += 1) {
    const seen = floodFrom(grid, cells);
    let opened = false;

    for (let at = 0; at < cells.length; at += 1) {
      const x = at % grid;
      const y = Math.trunc(at / grid);

      if (seen[at] === 1 || !passable(cells[at] ?? CELL.hard) || ringOf(x, y, grid) === 0) {
        continue;
      }

      if (breakWallBeside(grid, cells, style, seen, at)) {
        opened = true;
      }
    }

    if (!opened) {
      return;
    }
  }
};

export const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const placeSpawns = (
  rng: Rng,
  grid: number,
  cells: Uint8Array,
  style: Uint8Array,
  count: number,
) => {
  const candidates: number[] = [];

  for (let y = 2; y < grid - 2; y += 1) {
    for (let x = 2; x < grid - 2; x += 1) {
      const at = idx(x, y, grid);

      if (cells[at] === CELL.floor && style[at] !== STYLE.bridge) {
        candidates.push(at);
      }
    }
  }

  const spawns: number[] = [];

  const dist = (a: number, b: number) =>
    Math.abs((a % grid) - (b % grid)) + Math.abs(Math.trunc(a / grid) - Math.trunc(b / grid));

  while (spawns.length < count && candidates.length > 0) {
    let best = -1;
    let bestScore = -1;

    for (let k = 0; k < 48; k += 1) {
      const c = candidates[Math.floor(rng() * candidates.length)] ?? 0;
      let score = Infinity;

      for (const s of spawns) {
        score = Math.min(score, dist(c, s));
      }

      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    spawns.push(best);
  }

  return spawns;
};

const clearPocket = (grid: number, cells: Uint8Array, at: number) => {
  const x = at % grid;
  const y = Math.trunc(at / grid);

  for (const [dx, dy] of [[0, 0], ...DIRS]) {
    const nx = x + dx;
    const ny = y + dy;
    const n = idx(nx, ny, grid);

    if (inside(nx, ny, grid) && cells[n] === CELL.crate) {
      cells[n] = CELL.floor;
    }
  }
};

export const generateMap = (seed: number, players: number, grid = GRID) => {
  const rng = seeded(seed);
  const cells = new Uint8Array(grid * grid);
  const style = new Uint8Array(grid * grid);
  const pools: Pool[] = [];
  const pads: Pad[] = [];

  districts(rng, grid, style);

  for (let y = 0; y < grid; y += 1) {
    for (let x = 0; x < grid; x += 1) {
      if (ringOf(x, y, grid) === 0) {
        cells[idx(x, y, grid)] = CELL.zone;
      }
    }
  }

  placePads(rng, grid, cells, style, pads);
  placePools(rng, grid, cells, style, pools);
  placeVents(rng, grid, cells, style);
  placePillars(rng, grid, cells, style);
  connect(grid, cells, style);

  const open = (at: number) =>
    cells[at] === CELL.floor && style[at] !== STYLE.pad && style[at] !== STYLE.bridge;

  const clumps = [
    [[0, 0]],
    [
      [0, 0],
      [1, 0],
    ],
    [
      [0, 0],
      [0, 1],
    ],
    [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ],
    [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
    [
      [0, 0],
      [1, 0],
      [0, 1],
    ],
  ] as const;

  let floor = 0;

  for (let at = 0; at < cells.length; at += 1) {
    if (open(at)) {
      floor += 1;
    }
  }

  let crates = 0;

  for (let tries = 0; tries < floor * 3 && crates < floor * 0.36; tries += 1) {
    const x0 = 1 + Math.floor(rng() * (grid - 2));
    const y0 = 1 + Math.floor(rng() * (grid - 2));
    const clump = clumps[Math.floor(rng() * clumps.length)] ?? clumps[0];
    const spots = clump.map(([dx, dy]) => idx(x0 + dx, y0 + dy, grid));

    if (
      !spots.every(
        (at, i) => inside(x0 + (clump[i]?.[0] ?? 0), y0 + (clump[i]?.[1] ?? 0), grid) && open(at),
      )
    ) {
      continue;
    }

    for (const at of spots) {
      cells[at] = CELL.crate;
      crates += 1;
    }
  }

  const spawns = placeSpawns(rng, grid, cells, style, players);

  for (const at of spawns) {
    clearPocket(grid, cells, at);
  }

  return { cells, grid, pads, pools, seed, spawns, style } satisfies GameMap;
};
