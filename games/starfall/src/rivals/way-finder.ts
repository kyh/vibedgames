import { WORLD_W } from "../shared/constants.ts";
import type { Vec } from "../shared/constants.ts";
import type { Terrain } from "../shared/terrain.ts";

const CELL = 160;
const SIDE = WORLD_W / CELL;
const KNOWN_MS = 6000;
const ROCK_COST = 5;
const ROCK_BLOCKS = 0.3;
const PROBE = 50;

const PROBES = [-1, 0, 1].flatMap((oy) => [-1, 0, 1].map((ox) => [ox * PROBE, oy * PROBE]));

const AROUND = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
] as const;

const clampCell = (v: number) => Math.min(SIDE - 1, Math.max(0, Math.floor(v / CELL)));

const cellOf = (p: Vec) => clampCell(p.y) * SIDE + clampCell(p.x);

const middle = (cell: number) =>
  ({
    x: ((cell % SIDE) + 0.5) * CELL,
    y: (Math.floor(cell / SIDE) + 0.5) * CELL,
  }) satisfies Vec;

interface Reached {
  cell: number;
  rank: number;
}

/** A pilot's route across the map on a coarse grid: round the rock where that
 *  is short, straight through it where going round is a long way. */
export class WayFinder {
  private readonly rock = new Float32Array(SIDE * SIDE);

  private readonly lookedAt = new Float64Array(SIDE * SIDE).fill(-Infinity);

  private readonly cost = new Float32Array(SIDE * SIDE);

  private readonly from = new Int32Array(SIDE * SIDE);

  private readonly heap: Reached[] = [];

  private readonly terrain: Terrain;

  constructor(terrain: Terrain) {
    this.terrain = terrain;
  }

  /** A new map: nothing known of the old one. */
  forget() {
    this.lookedAt.fill(-Infinity);
  }

  private rockIn(cell: number, now: number) {
    if (now - (this.lookedAt[cell] ?? 0) > KNOWN_MS) {
      const at = middle(cell);
      let solid = 0;

      for (const [ox = 0, oy = 0] of PROBES) {
        solid += this.terrain.solidAt(at.x + ox, at.y + oy) ? 1 : 0;
      }

      this.rock[cell] = solid / PROBES.length;
      this.lookedAt[cell] = now;
    }

    return this.rock[cell] ?? 0;
  }

  private push(cell: number, rank: number) {
    const { heap } = this;
    let at = heap.length;
    heap.push({ cell, rank });

    while (at > 0) {
      const up = Math.floor((at - 1) / 2);
      const above = heap[up];

      if (!above || above.rank <= rank) {
        break;
      }

      heap[at] = above;
      heap[up] = { cell, rank };
      at = up;
    }
  }

  private pop() {
    const { heap } = this;
    const [top] = heap;
    const last = heap.pop();

    if (!top || !last || heap.length === 0) {
      return top;
    }

    let at = 0;

    for (;;) {
      const left = at * 2 + 1;
      const right = heap[left + 1];
      const least = right && right.rank < (heap[left]?.rank ?? Infinity) ? left + 1 : left;
      const below = heap[least];

      if (!below || below.rank >= last.rank) {
        break;
      }

      heap[at] = below;
      at = least;
    }

    heap[at] = last;

    return top;
  }

  /** The way from one point to another, as points to fly to in turn. */
  route(a: Vec, b: Vec, now: number) {
    const start = cellOf(a);
    const goal = cellOf(b);
    const end = middle(goal);
    this.cost.fill(Infinity);
    this.heap.length = 0;
    this.cost[start] = 0;
    this.from[start] = start;
    this.push(start, 0);

    for (let next = this.pop(); next; next = this.pop()) {
      const { cell, rank } = next;

      if (cell === goal) {
        break;
      }

      const at = middle(cell);
      const spent = this.cost[cell] ?? 0;

      if (rank > spent + Math.hypot(end.x - at.x, end.y - at.y) / CELL + 1e-3) {
        continue;
      }

      this.spread(cell, spent, end, now);
    }

    return this.trail(start, goal, b);
  }

  private spread(cell: number, spent: number, end: Vec, now: number) {
    const i = cell % SIDE;
    const j = Math.floor(cell / SIDE);

    for (const [di, dj, far] of AROUND) {
      const ni = i + di;
      const nj = j + dj;

      if (ni < 0 || nj < 0 || ni >= SIDE || nj >= SIDE) {
        continue;
      }

      const to = nj * SIDE + ni;
      const rock = this.rockIn(to, now);
      const total = spent + far * (rock > ROCK_BLOCKS ? 1 + rock * ROCK_COST : 1);

      if (total < (this.cost[to] ?? Infinity)) {
        const at = middle(to);
        this.cost[to] = total;
        this.from[to] = cell;
        this.push(to, total + Math.hypot(end.x - at.x, end.y - at.y) / CELL);
      }
    }
  }

  private trail(start: number, goal: number, b: Vec) {
    const out: Vec[] = [{ x: b.x, y: b.y }];
    let cell = goal;

    while (cell !== start && this.cost[cell] !== Infinity) {
      cell = this.from[cell] ?? start;

      if (cell !== start) {
        out.push(middle(cell));
      }
    }

    return out.toReversed();
  }
}
