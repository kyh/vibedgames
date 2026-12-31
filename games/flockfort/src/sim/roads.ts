import { GRID } from "../shared/constants.ts";
import { MID, TILE, at, inPen, inside } from "./map.ts";
import type { Point } from "./map.ts";
import { Relief } from "./relief.ts";
import type { Ramp } from "./relief.ts";

const TURNS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.42],
  [1, -1, 1.42],
  [-1, 1, 1.42],
  [-1, -1, 1.42],
] as const;

const FINE = 4;
const TROD = 0.42;
const WADE = 7;
const SQUEEZE = 2.5;
const FELT = 7;
const FELT_SIDE = GRID * 2 + 1;

/** Whether a wolf fits with its middle on a tile corner. */
export const wolfFits = (
  tiles: Uint8Array,
  relief: Relief,
  x: number,
  y: number,
  bitten = false,
) => {
  if (x < 1 || y < 1 || x >= GRID || y >= GRID || relief.broken(x - 1, y - 1, x, y)) {
    return false;
  }

  return [at(x - 1, y - 1), at(x, y - 1), at(x - 1, y), at(x, y)].every(
    (i) => tiles[i] === TILE.grass || (bitten && tiles[i] === TILE.tree),
  );
};

const eased = (line: Point[]) =>
  line.map((p, i) => {
    const near = line.slice(Math.max(0, i - 2), i + 3);

    if (i === 0 || i === line.length - 1) {
      return p;
    }

    return {
      x: near.reduce((sum, q) => sum + q.x, 0) / near.length,
      y: near.reduce((sum, q) => sum + q.y, 0) / near.length,
    };
  });

const covers = (ramp: Ramp, x: number, y: number) => {
  const [w, h] = Relief.span(ramp);

  return x >= ramp.x && y >= ramp.y && x <= ramp.x + w && y <= ramp.y + h;
};

/** Worn paths: each takes the easiest way for a wolf, wanders a little, and joins an older one when it can. */
export class Roads {
  readonly trails: Point[][] = [];
  private readonly relief: Relief;
  private readonly rough: (x: number, y: number) => number;
  private readonly wet: (x: number, y: number) => boolean;
  private readonly trod = new Uint8Array(GRID * GRID);
  private readonly blank = new Uint8Array(GRID * GRID);
  private readonly far = new Float32Array(FELT_SIDE ** 2).fill(FELT);
  private shunned: Ramp | null = null;
  private readonly prices: { bare: number; more: number }[] = [];

  constructor(
    relief: Relief,
    rough: (x: number, y: number) => number,
    wet: (x: number, y: number) => boolean,
  ) {
    this.relief = relief;
    this.rough = rough;
    this.wet = wet;
  }

  /** Lay a path as it is, with no choosing. */
  lay(trail: Point[]) {
    this.trails.push(trail);

    for (const p of trail) {
      const [x, y] = [Math.round(p.x), Math.round(p.y)];

      if (inside(x, y)) {
        this.trod[at(x, y)] = 1;
      }

      this.feel(p);
    }
  }

  private feel(p: Point) {
    const [i, j] = [Math.round(p.x * 2), Math.round(p.y * 2)];

    for (let y = Math.max(0, j - FELT * 2); y <= Math.min(FELT_SIDE - 1, j + FELT * 2); y += 1) {
      for (let x = Math.max(0, i - FELT * 2); x <= Math.min(FELT_SIDE - 1, i + FELT * 2); x += 1) {
        const k = y * FELT_SIDE + x;
        this.far[k] = Math.min(this.far[k] ?? 0, Math.hypot(x / 2 - p.x, y / 2 - p.y));
      }
    }
  }

  /** How far a point lies from the nearest road, up to seven tiles. */
  near(x: number, y: number) {
    return this.far[Math.round(y * 2) * FELT_SIDE + Math.round(x * 2)] ?? FELT;
  }

  private priceOf(x: number, y: number) {
    if (!wolfFits(this.blank, this.relief, x, y)) {
      return { bare: Infinity, more: 0 };
    }

    const tight = this.relief.broken(x - 2, y - 2, x + 1, y + 1) ? SQUEEZE : 0;
    const wade = this.wet(x, y) ? WADE : 0;

    return { bare: (1 + this.rough(x, y) * 1.8) * FINE, more: (tight + wade) * FINE };
  }

  private price(x: number, y: number) {
    const cell = at(x, y);
    const known = this.prices[cell] ?? this.priceOf(x, y);
    this.prices[cell] = known;

    if (this.shunned && covers(this.shunned, x, y)) {
      return Infinity;
    }

    return known.bare * (this.trod[cell] === 1 ? TROD : 1) + known.more;
  }

  /** Find a way, past a ramp it may not take, and wear it in. Tells whether there was one. */
  link(from: Point, to: Point, shun: Ramp | null = null) {
    this.shunned = shun;
    const path = this.search(from, to);
    this.shunned = null;

    if (path.length > 1) {
      this.lay(eased(eased(eased(path))));
    }

    return path.length > 0;
  }

  private search(from: Point, to: Point) {
    const cost = new Float32Array(GRID * GRID).fill(Infinity);
    const back = new Int32Array(GRID * GRID).fill(-1);
    const start = at(Math.round(from.x), Math.round(from.y));
    const goal = at(Math.round(to.x), Math.round(to.y));
    const buckets: number[][] = [[start]];
    cost[start] = 0;

    for (let c = 0; c < buckets.length && back[goal] === -1; c += 1) {
      for (const cell of buckets[c] ?? []) {
        if (Math.floor(cost[cell] ?? 0) === c) {
          this.spread(cell, c, { back, buckets, cost });
        }
      }

      buckets[c] = [];
    }

    const path: Point[] = [];

    for (let cell = goal; cell !== start && cell >= 0; cell = back[cell] ?? -1) {
      path.push({ x: cell % GRID, y: Math.floor(cell / GRID) });
    }

    return back[goal] === -1 ? [] : [...path, { x: start % GRID, y: Math.floor(start / GRID) }];
  }

  private spread(
    cell: number,
    c: number,
    { back, buckets, cost }: { back: Int32Array; buckets: number[][]; cost: Float32Array },
  ) {
    for (const [dx, dy, far] of TURNS) {
      const [x, y] = [(cell % GRID) + dx, Math.floor(cell / GRID) + dy];

      if (!inside(x, y) || (dx !== 0 && dy !== 0 && this.pinched(x - dx, y - dy, x, y))) {
        continue;
      }

      const next = at(x, y);
      const total = c + Math.ceil(this.price(x, y) * far);

      if (total < (cost[next] ?? 0)) {
        cost[next] = total;
        back[next] = cell;
        (buckets[total] ??= []).push(next);
      }
    }
  }

  private pinched(x0: number, y0: number, x1: number, y1: number) {
    return this.price(x0, y1) === Infinity || this.price(x1, y0) === Infinity;
  }
}

/** Every tile corner a wolf can walk to from outside the pen, biting trees down if it must. */
export const wolfReach = (tiles: Uint8Array, relief: Relief, from: Point, bitten: boolean) => {
  const reached = new Uint8Array(GRID * GRID);
  const queue = [from];
  reached[at(from.x, from.y)] = 1;

  for (let next = queue.pop(); next; next = queue.pop()) {
    for (const [dx, dy] of TURNS.slice(0, 4)) {
      const [x, y] = [next.x + dx, next.y + dy];

      if (inside(x, y) && reached[at(x, y)] === 0 && wolfFits(tiles, relief, x, y, bitten)) {
        reached[at(x, y)] = 1;
        queue.push({ x, y });
      }
    }
  }

  return reached;
};

/** Every tile a sheep can walk to from the pen's ring. */
export const sheepReach = (tiles: Uint8Array, relief: Relief) => {
  const reached = new Uint8Array(GRID * GRID);
  const queue = [{ x: MID, y: MID + 8 }];
  reached[at(MID, MID + 8)] = 1;

  for (let next = queue.pop(); next; next = queue.pop()) {
    for (const [dx, dy] of TURNS.slice(0, 4)) {
      const [x, y] = [next.x + dx, next.y + dy];

      if (
        inside(x, y) &&
        reached[at(x, y)] === 0 &&
        tiles[at(x, y)] === TILE.grass &&
        !relief.divides({ x: next.x + 0.5, y: next.y + 0.5 }, { x: x + 0.5, y: y + 0.5 })
      ) {
        reached[at(x, y)] = 1;
        queue.push({ x, y });
      }
    }
  }

  return reached;
};

/** Grass where a sheep could stand and no wolf could ever get near enough, on its level, to bite. */
export const refuges = (tiles: Uint8Array, relief: Relief, from: Point) => {
  const reached = wolfReach(tiles, relief, from, true);
  const safe: Point[] = [];

  const near = (x: number, y: number) =>
    [-1, 0, 1, 2].some((dy) =>
      [-1, 0, 1, 2].some((dx) => {
        const [cx, cy] = [x + dx, y + dy];
        const paw = { x: Math.min(cx, Math.max(cx - 1, x)), y: Math.min(cy, Math.max(cy - 1, y)) };

        return (
          inside(cx, cy) &&
          reached[at(cx, cy)] === 1 &&
          !relief.divides({ x: x + 0.5, y: y + 0.5 }, { x: paw.x + 0.5, y: paw.y + 0.5 })
        );
      }),
    );

  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (tiles[at(x, y)] === TILE.grass && !inPen(x, y) && !near(x, y)) {
        safe.push({ x, y });
      }
    }
  }

  return safe;
};
