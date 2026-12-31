import { GRID } from "../shared/constants.ts";
import { MID, at, inside } from "./map.ts";
import type { Point } from "./map.ts";
import type { Ramp, Relief } from "./relief.ts";

const CELL = 2;
const SIDE = GRID / CELL;
const WIDE = 4;
const DEEP = 3;
const LANDING = 3;
const SMALL = 9;
const TALL = 24;

type Allows = (cx: number, cy: number) => boolean;

/** One hill: the ramps up to it, and the two best set apart. */
export interface Hill {
  level: number;
  size: number;
  /** Bare rock behind cut cliffs, or turf over earth. */
  stone: boolean;
  ramps: Ramp[];
}

const WAYS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const key = (x: number, y: number) => y * SIDE + x;

const kept = (x: number, y: number) => x >= 0 && y >= 0 && x < SIDE && y < SIDE;

const chunky = (cells: Set<number>) => {
  const out = new Set<number>();

  for (const c of cells) {
    const block = [c, c + 1, c + SIDE, c + SIDE + 1];

    if ((c % SIDE) + 1 < SIDE && block.every((b) => cells.has(b))) {
      for (const b of block) {
        out.add(b);
      }
    }
  }

  return out;
};

const biggest = (cells: Set<number>) => {
  const left = new Set(cells);
  let best = new Set<number>();

  for (const start of cells) {
    if (!left.delete(start)) {
      continue;
    }

    const body = new Set([start]);

    for (const c of body) {
      for (const [dx, dy] of WAYS) {
        const [x, y] = [(c % SIDE) + dx, Math.floor(c / SIDE) + dy];

        if (kept(x, y) && left.delete(key(x, y))) {
          body.add(key(x, y));
        }
      }
    }

    best = body.size > best.size ? body : best;
  }

  return best;
};

const blob = (rng: () => number, x: number, y: number, r: number, allows: Allows) => {
  const lobes = Array.from({ length: 2 + Math.floor(rng() * 3) }, (_, i) => {
    const a = rng() * Math.PI * 2;
    const off = i === 0 ? 0 : r * (0.5 + rng() * 0.5);

    return {
      rx: r * (0.55 + rng() * 0.5),
      ry: r * (0.55 + rng() * 0.5),
      x: x + Math.cos(a) * off,
      y: y + Math.sin(a) * off,
    };
  });

  const cells = new Set<number>();

  for (let cy = 0; cy < SIDE; cy += 1) {
    for (let cx = 0; cx < SIDE; cx += 1) {
      const within = lobes.some(
        (l) => ((cx + 0.5 - l.x) / l.rx) ** 2 + ((cy + 0.5 - l.y) / l.ry) ** 2 < 1,
      );

      if (within && allows(cx, cy)) {
        cells.add(key(cx, cy));
      }
    }
  }

  return biggest(chunky(cells));
};

const holed = (cells: Set<number>) => {
  const met = new Set([0]);

  for (const c of met) {
    for (const [dx, dy] of WAYS) {
      const [x, y] = [(c % SIDE) + dx, Math.floor(c / SIDE) + dy];

      if (kept(x, y) && !cells.has(key(x, y))) {
        met.add(key(x, y));
      }
    }
  }

  return met.size + cells.size < SIDE * SIDE;
};

const heart = ({ deep, dx, dy, wide, x, y }: Ramp) => ({
  x: x + (dx === 0 ? wide : deep) / 2,
  y: y + (dy === 0 ? wide : deep) / 2,
});

/** A spot this many tiles down from a ramp's foot, or past its top. */
export const beyond = (ramp: Ramp, end: "foot" | "top", far: number) => {
  const mid = heart(ramp);
  const off = (ramp.deep / 2 + far) * (end === "top" ? 1 : -1);

  return { x: mid.x + ramp.dx * off, y: mid.y + ramp.dy * off };
};

/** Raises hills out of flat ground, each with ramps a wolf fits on, set well apart. */
export class Hills {
  readonly made: Hill[] = [];
  private readonly relief: Relief;
  private readonly rng: () => number;
  private readonly clear: (p: Point, room: number) => boolean;
  private stone = false;

  constructor(relief: Relief, rng: () => number, clear: (p: Point, room: number) => boolean) {
    this.relief = relief;
    this.rng = rng;
    this.clear = clear;
  }

  /** Try for a hill about here, `r` tiles across; big ones may carry a second step. */
  add(x: number, y: number, r: number) {
    const free: Allows = (cx, cy) => {
      const mid = { x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL };

      return (
        cx > 1 && cy > 1 && cx < SIDE - 2 && cy < SIDE - 2 && this.clear(mid, 3) && this.low(cx, cy)
      );
    };

    const cells = blob(this.rng, x / CELL, y / CELL, r / CELL, free);

    const first = this.made.length === 0;
    this.stone = first ? Math.floor(x * 7 + y * 13) % 2 === 0 : !this.stone;

    if (!this.lift(cells, 1)) {
      this.stone = !this.stone;

      return false;
    }

    if (cells.size >= TALL && this.rng() < 0.6) {
      const inner: Allows = (cx, cy) =>
        [-1, 0, 1].every((j) => [-1, 0, 1].every((i) => cells.has(key(cx + i, cy + j))));

      this.lift(blob(this.rng, x / CELL, y / CELL, r / CELL, inner), 2);
    }

    return true;
  }

  private low(cx: number, cy: number) {
    for (let j = -4; j < CELL + 4; j += 1) {
      for (let i = -4; i < CELL + 4; i += 1) {
        const [x, y] = [cx * CELL + i, cy * CELL + j];

        if (inside(x, y) && (this.relief.level[at(x, y)] !== 0 || this.relief.isRamp(x, y))) {
          return false;
        }
      }
    }

    return true;
  }

  private lift(cells: Set<number>, level: number) {
    if (cells.size < SMALL - (level - 1) * 3 || holed(cells)) {
      return false;
    }

    const on = (x: number, y: number) =>
      inside(x, y) && cells.has(key(Math.floor(x / CELL), Math.floor(y / CELL)));

    const ramps = this.choose(this.offers(cells, on, level - 1), cells.size);

    if (ramps.length < 2) {
      return false;
    }

    for (const c of cells) {
      for (let k = 0; k < CELL * CELL; k += 1) {
        const x = (c % SIDE) * CELL + (k % CELL);
        const y = Math.floor(c / SIDE) * CELL + Math.floor(k / CELL);
        this.relief.raise(x, y, level, this.stone);
      }
    }

    for (const ramp of ramps) {
      this.relief.slope(ramp);
    }

    this.made.push({ level, ramps, size: cells.size * CELL * CELL, stone: this.stone });

    return true;
  }

  private offers(cells: Set<number>, on: (x: number, y: number) => boolean, from: number) {
    const found: Ramp[] = [];

    for (const c of cells) {
      const [x, y] = [(c % SIDE) * CELL, Math.floor(c / SIDE) * CELL];

      for (const [ox, oy] of WAYS) {
        const ramp = {
          deep: DEEP,
          dx: -ox,
          dy: -oy,
          from,
          stone: this.stone,
          wide: WIDE,
          x: ox === 0 ? x : x + (ox > 0 ? CELL : -DEEP),
          y: oy === 0 ? y : y + (oy > 0 ? CELL : -DEEP),
        };

        if (this.suits(ramp, on)) {
          found.push(ramp);
        }
      }
    }

    return found;
  }

  private suits(ramp: Ramp, on: (x: number, y: number) => boolean) {
    const { deep, dx, dy, from, wide, x, y } = ramp;

    const tile = (across: number, along: number) => {
      const back = dx + dy > 0 ? along : deep - 1 - along;

      return dx === 0 ? { x: x + across, y: y + back } : { x: x + back, y: y + across };
    };

    for (let across = 0; across < wide; across += 1) {
      for (let along = -LANDING; along < deep + 2; along += 1) {
        const t = tile(across, along);
        const mid = { x: t.x + 0.5, y: t.y + 0.5 };

        if (along >= deep) {
          if (!on(t.x, t.y)) {
            return false;
          }
        } else if (
          on(t.x, t.y) ||
          !inside(t.x, t.y) ||
          this.relief.level[at(t.x, t.y)] !== from ||
          this.relief.isRamp(t.x, t.y) ||
          (from === 0 && !this.clear(mid, 1))
        ) {
          return false;
        }
      }
    }

    return true;
  }

  private choose(offers: Ramp[], size: number) {
    const first = offers[Math.floor(this.rng() * offers.length)];
    const picked = first ? [first] : [];
    const want = size > 34 ? 3 : 2;

    for (let i = 1; i < want; i += 1) {
      let best: Ramp | null = null;
      let most = 7;

      for (const ramp of offers) {
        const a = heart(ramp);

        const far = Math.min(
          ...picked.map((p) => {
            const b = heart(p);
            const turned = p.dx === ramp.dx && p.dy === ramp.dy ? 0 : 4;

            return Math.hypot(a.x - b.x, a.y - b.y) + turned;
          }),
        );

        if (far > most) {
          best = ramp;
          most = far;
        }
      }

      if (best) {
        picked.push(best);
      }
    }

    return picked;
  }
}

/** Where to try for hills: anywhere past the pen's ring. */
export const hillSpot = (rng: () => number) => {
  const a = rng() * Math.PI * 2;
  const far = 17 + rng() * 13;

  return {
    x: Math.min(GRID - 9, Math.max(9, MID + Math.cos(a) * far)),
    y: Math.min(GRID - 9, Math.max(9, MID + Math.sin(a) * far)),
  };
};
