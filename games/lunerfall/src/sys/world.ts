import { TILE } from "../config.ts";
import { CELL, Grid } from "./grid.ts";
import { mulberry32 } from "./rng.ts";

export type Spot = {
  x: number;
  y: number;
};

/** A continuous map. A co-op one is rebuilt anywhere from its seed alone. */
export interface World {
  grid: Grid;
  seed: number;
  spawn: Spot;
  /** Where the shrine's relics and fountain stand during a calm. */
  altars: readonly Spot[];
  fountain: Spot;
  /** Left column of each named district, for signposts and scenery. */
  districts: readonly { kind: DistrictKind | "shrine"; x0: number; width: number }[];
}

export const WORLD_ROWS = 48;

const DISTRICT_W = 34;
const SHRINE_W = 34;
const WALL = 2;
const PER_SIDE = 2;

export const WORLD_COLS = WALL * 2 + DISTRICT_W * PER_SIDE * 2 + SHRINE_W;

/** Row of the top ground tile where districts meet: every district starts and ends level with it. */
export const GROUND = 39;

const feet = (cx: number, standRow: number) => ({
  x: (cx + 0.5) * TILE,
  y: (standRow + 1) * TILE,
});

class Brush {
  private readonly grid: Grid;
  private readonly x0: number;
  private readonly width: number;
  private readonly flip: boolean;

  constructor(grid: Grid, x0: number, width: number, flip: boolean) {
    this.grid = grid;
    this.x0 = x0;
    this.width = width;
    this.flip = flip;
  }

  private paint(a: number, b: number, upLow: number, upHigh: number, v: number) {
    const left = this.flip ? this.width - 1 - b : a;
    const right = this.flip ? this.width - 1 - a : b;
    this.grid.fill(this.x0 + left, GROUND - upHigh, this.x0 + right, GROUND - upLow, v);

    return this;
  }

  solid(a: number, b: number, upLow: number, upHigh = upLow) {
    return this.paint(a, b, upLow, upHigh, CELL.solid);
  }

  oneWay(a: number, b: number, up: number) {
    return this.paint(a, b, up, up, CELL.oneWay);
  }

  pad(a: number, b: number, up = 0) {
    return this.paint(a, b, up, up, CELL.pad);
  }

  pit(a: number, b: number, depth: number) {
    this.paint(a, b, 1 - depth, 0, CELL.empty);

    return this.paint(a, b, 1 - depth, 1 - depth, CELL.spike);
  }
}

const DISTRICTS = {
  bridges: (b: Brush) => {
    b.pit(5, 14, 3)
      .pit(19, 28, 3)
      .oneWay(4, 15, 2)
      .oneWay(18, 29, 2)
      .solid(16, 17, 1, 6)
      .oneWay(2, 9, 6)
      .oneWay(24, 31, 6)
      .oneWay(12, 21, 7)
      .solid(3, 4, 10, 11)
      .solid(29, 30, 10, 11)
      .oneWay(5, 15, 11)
      .oneWay(18, 28, 11)
      .solid(16, 17, 10, 11)
      .oneWay(10, 23, 15)
      .pad(2, 2)
      .pad(31, 31);
  },
  canopy: (b: Brush) => {
    b.pit(12, 14, 2)
      .pit(20, 22, 2)
      .solid(3, 8, 3, 4)
      .solid(25, 30, 3, 4)
      .oneWay(12, 21, 5)
      .solid(9, 11, 8, 9)
      .solid(22, 26, 9, 10)
      .oneWay(3, 6, 8)
      .oneWay(13, 20, 11)
      .oneWay(27, 32, 12)
      .solid(14, 18, 15, 16)
      .oneWay(6, 11, 14)
      .oneWay(21, 26, 15)
      .pad(17, 17);
  },
  chasm: (b: Brush) => {
    b.pit(7, 26, 6)
      .solid(12, 14, -5, -1)
      .solid(19, 21, -5, -1)
      .oneWay(3, 9, 3)
      .oneWay(24, 30, 3)
      .oneWay(12, 21, 4)
      .solid(6, 9, 7, 8)
      .solid(24, 27, 7, 8)
      .oneWay(12, 21, 9)
      .oneWay(3, 8, 12)
      .oneWay(25, 30, 12)
      .solid(14, 19, 13, 14)
      .pad(4, 4)
      .pad(29, 29);
  },
  cliffs: (b: Brush) => {
    b.solid(4, 28, 1, 2)
      .solid(8, 28, 3, 5)
      .solid(13, 28, 6, 8)
      .solid(19, 28, 9, 11)
      .oneWay(29, 32, 4)
      .oneWay(29, 32, 8)
      .oneWay(1, 5, 6)
      .oneWay(4, 10, 9)
      .oneWay(1, 5, 12)
      .oneWay(8, 16, 13)
      .oneWay(19, 28, 15)
      .solid(10, 13, 17, 18)
      .oneWay(30, 32, 12)
      .pad(27, 27, 11);
  },
  hollow: (b: Brush) => {
    b.solid(6, 7, 4, 12)
      .solid(26, 27, 4, 12)
      .solid(8, 12, 12, 12)
      .solid(21, 25, 12, 12)
      .oneWay(13, 20, 12)
      .oneWay(8, 13, 4)
      .oneWay(20, 25, 4)
      .solid(15, 18, 4, 5)
      .oneWay(8, 12, 8)
      .oneWay(21, 25, 8)
      .oneWay(14, 19, 8)
      .pit(14, 19, 3)
      .oneWay(2, 5, 4)
      .oneWay(28, 31, 4)
      .oneWay(1, 5, 8)
      .oneWay(28, 32, 8)
      .oneWay(2, 5, 12)
      .oneWay(28, 31, 12)
      .oneWay(12, 21, 16)
      .pad(10, 10)
      .pad(23, 23);
  },
  pagoda: (b: Brush) => {
    b.solid(9, 10, 4, 14)
      .solid(23, 24, 4, 14)
      .oneWay(11, 22, 3)
      .oneWay(11, 22, 6)
      .oneWay(11, 22, 9)
      .oneWay(11, 22, 12)
      .solid(5, 13, 15, 15)
      .solid(20, 28, 15, 15)
      .oneWay(14, 19, 15)
      .solid(12, 21, 19, 19)
      .oneWay(3, 8, 4)
      .oneWay(25, 30, 4)
      .oneWay(3, 8, 8)
      .oneWay(25, 30, 8)
      .oneWay(1, 6, 12)
      .oneWay(27, 32, 12)
      .pad(4, 4)
      .pad(29, 29);
  },
  shaft: (b: Brush) => {
    b.solid(12, 13, 4, 16)
      .solid(20, 21, 4, 16)
      .oneWay(14, 19, 3)
      .oneWay(14, 19, 8)
      .oneWay(14, 19, 12)
      .oneWay(14, 19, 16)
      .oneWay(6, 11, 3)
      .oneWay(1, 6, 6)
      .oneWay(7, 11, 9)
      .oneWay(1, 6, 12)
      .oneWay(7, 11, 15)
      .oneWay(22, 27, 3)
      .oneWay(27, 32, 6)
      .oneWay(22, 26, 9)
      .oneWay(27, 32, 12)
      .oneWay(22, 26, 15)
      .pit(3, 4, 2)
      .pit(29, 30, 2)
      .pad(9, 9)
      .pad(24, 24);
  },
  undercroft: (b: Brush) => {
    b.solid(5, 13, 4, 5)
      .solid(20, 28, 4, 5)
      .oneWay(14, 19, 5)
      .oneWay(1, 4, 3)
      .oneWay(29, 32, 3)
      .solid(8, 9, 6, 7)
      .solid(24, 25, 6, 7)
      .oneWay(12, 21, 9)
      .oneWay(4, 9, 10)
      .oneWay(24, 29, 10)
      .oneWay(9, 13, 13)
      .oneWay(20, 24, 13)
      .solid(14, 19, 14, 14)
      .pad(16, 17);
  },
  ziggurat: (b: Brush) => {
    b.solid(4, 29, 1, 2)
      .solid(8, 25, 3, 4)
      .solid(12, 21, 5, 6)
      .oneWay(4, 9, 8)
      .oneWay(24, 29, 8)
      .oneWay(12, 15, 9)
      .oneWay(18, 21, 9)
      .oneWay(8, 13, 12)
      .oneWay(20, 25, 12)
      .solid(15, 18, 13, 14)
      .oneWay(1, 5, 11)
      .oneWay(28, 32, 11)
      .pad(16, 17, 6);
  },
} satisfies Record<string, (b: Brush) => void>;

export type DistrictKind = keyof typeof DISTRICTS;

export const DISTRICT_KINDS: readonly DistrictKind[] = [
  "bridges",
  "canopy",
  "chasm",
  "cliffs",
  "hollow",
  "pagoda",
  "shaft",
  "undercroft",
  "ziggurat",
];

const shrine = (b: Brush) => {
  b.solid(9, 24, 1)
    .solid(12, 21, 2)
    .oneWay(2, 7, 4)
    .oneWay(26, 31, 4)
    .oneWay(8, 13, 7)
    .oneWay(20, 25, 7)
    .oneWay(13, 20, 10)
    .oneWay(3, 8, 11)
    .oneWay(25, 30, 11);
};

const shuffled = (seed: number) => {
  const roll = mulberry32(seed);
  const kinds = [...DISTRICT_KINDS];

  for (let i = kinds.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll() * (i + 1));
    const a = kinds[i];
    const b = kinds[j];

    if (a !== undefined && b !== undefined) {
      kinds[i] = b;
      kinds[j] = a;
    }
  }

  return { kinds, roll };
};

/** The whole survival map for one run: a shrine with two districts on each side, no walls between them. */
export const genWorld: (seed: number) => World = (seed) => {
  const grid = new Grid(WORLD_COLS, WORLD_ROWS);
  grid.rim = WALL;
  const { kinds, roll } = shuffled(seed);
  grid.fill(0, GROUND, WORLD_COLS - 1, WORLD_ROWS - 1, CELL.solid);
  grid.fill(0, 0, WALL - 1, WORLD_ROWS - 1, CELL.solid);
  grid.fill(WORLD_COLS - WALL, 0, WORLD_COLS - 1, WORLD_ROWS - 1, CELL.solid);

  const order: (DistrictKind | "shrine")[] = [
    ...kinds.slice(0, PER_SIDE),
    "shrine",
    ...kinds.slice(PER_SIDE, PER_SIDE * 2),
  ];

  const districts: { kind: DistrictKind | "shrine"; x0: number; width: number }[] = [];
  let x0 = WALL;

  for (const kind of order) {
    const width = kind === "shrine" ? SHRINE_W : DISTRICT_W;
    const brush = new Brush(grid, x0, width, kind !== "shrine" && roll() < 0.5);

    if (kind === "shrine") {
      shrine(brush);
    } else {
      DISTRICTS[kind](brush);
    }

    districts.push({ kind, width, x0 });
    x0 += width;
  }

  const centre = WALL + DISTRICT_W * PER_SIDE + SHRINE_W / 2;
  const dais = GROUND - 3;

  return {
    altars: [-3, 0, 3].map((d) => ({ x: (centre + d) * TILE, y: (dais + 1) * TILE })),
    districts,
    fountain: { x: (centre - 7) * TILE, y: (dais + 2) * TILE },
    grid,
    seed,
    spawn: { x: (centre + 6) * TILE, y: (dais + 2) * TILE },
  };
};

/** The versus arena, and the rock round it that a touch screen's buttons may cover. */
export const DUEL = { cols: 32, rows: 17, side: 7, under: 5 } as const;

/** The versus arena: small, mirrored, always the same. */
export const duelWorld: () => World = () => {
  const { cols, rows, side, under } = DUEL;
  const grid = new Grid(cols + side * 2, rows + under);
  const last = side + cols - 1;
  grid.fill(0, 0, side, rows - 1, CELL.solid);
  grid.fill(last, 0, last + side, rows - 1, CELL.solid);
  grid.fill(side, 0, last, 0, CELL.solid);
  grid.fill(0, rows - 2, last + side, rows + under - 1, CELL.solid);
  grid.fill(side + 14, 13, side + 17, 13, CELL.solid);
  grid.fill(side + 4, 12, side + 9, 13, CELL.solid);
  grid.fill(side + 22, 12, side + 27, 13, CELL.solid);
  grid.fill(side + 12, 9, side + 19, 9, CELL.oneWay);
  const spawn = feet(side + 11, 14);

  return { altars: [], districts: [], fountain: spawn, grid, seed: 0, spawn };
};
