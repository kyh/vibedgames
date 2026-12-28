import type { Vec } from "../shared/constants.ts";
import { WORLD_W } from "../shared/constants.ts";
import { NOISE_PULL_PX } from "../shared/noise.ts";
import type { Loud } from "../shared/noise.ts";
import type { Terrain } from "../shared/terrain.ts";

const CELL = 40;
const SIDE = WORLD_W / CELL;
const FAR = 0xff_ff;
const REACH = 52;
const REFRESH_MS = 320;

const PROBES: readonly (readonly [number, number])[] = [
  [0, 0],
  [-9, -9],
  [9, -9],
  [-9, 9],
  [9, 9],
];

const AROUND: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/**
 * The way through the rock to the player who seems nearest: steps to go from
 * every open cell in reach, spread outward from the players a few times a
 * second. A quiet player starts some steps behind a loud one, as enemies judge
 * it. The host steers every enemy that has rock in its way by it.
 */
export class FlowField {
  private readonly steps = new Uint16Array(SIDE * SIDE).fill(FAR);

  private queue = new Uint32Array(8192);

  private readyAt = 0;

  private readonly terrain: Terrain;

  constructor(terrain: Terrain) {
    this.terrain = terrain;
  }

  update(players: readonly Loud[], now: number) {
    if (now < this.readyAt && this.readyAt - now <= REFRESH_MS) {
      return;
    }

    this.readyAt = now + REFRESH_MS;
    this.steps.fill(FAR);
    const starts = startsOf(players);

    const reach = REACH + (starts.at(-1)?.behind ?? 0);
    let head = 0;
    let tail = 0;

    while (head < tail || starts.length > 0) {
      const reached = head < tail ? (this.steps[this.queue[head] ?? 0] ?? 0) : Infinity;
      const [start] = starts;

      if (start && start.behind <= reached) {
        starts.shift();
        tail = this.enter(start, tail);
        continue;
      }

      const cell = this.queue[head] ?? 0;
      const next = reached + 1;
      head += 1;

      if (next > reach) {
        break;
      }

      const i = cell % SIDE;
      const j = Math.floor(cell / SIDE);

      for (let k = 0; k < 4; k += 1) {
        const [di, dj] = AROUND[k] ?? [0, 0];
        const n = this.openCell(i + di, j + dj);

        if (n !== null && this.steps[n] === FAR) {
          this.steps[n] = next;
          tail = this.push(n, tail);
        }
      }
    }
  }

  private enter({ behind, cell }: Start, tail: number) {
    if (cell === null || (this.steps[cell] ?? FAR) <= behind) {
      return tail;
    }

    this.steps[cell] = behind;

    return this.push(cell, tail);
  }

  private push(cell: number, tail: number) {
    if (tail >= this.queue.length) {
      const wider = new Uint32Array(this.queue.length * 2);
      wider.set(this.queue);
      this.queue = wider;
    }

    this.queue[tail] = cell;

    return tail + 1;
  }

  private openCell(i: number, j: number) {
    if (i < 0 || j < 0 || i >= SIDE || j >= SIDE) {
      return null;
    }

    return this.openSpot(i, j) ? j * SIDE + i : null;
  }

  private openSpot(i: number, j: number) {
    for (const [ox, oy] of PROBES) {
      const x = (i + 0.5) * CELL + ox;
      const y = (j + 0.5) * CELL + oy;

      if (!this.terrain.solidAt(x, y)) {
        return { x, y } satisfies Vec;
      }
    }

    return null;
  }

  /** Whether open ground leads from here to a player. */
  reaches(x: number, y: number) {
    return this.stepsAt(Math.floor(x / CELL), Math.floor(y / CELL)) !== FAR;
  }

  private stepsAt(i: number, j: number) {
    return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? FAR : (this.steps[j * SIDE + i] ?? FAR);
  }

  /** Unit heading toward the nearest player along open ground, or null out
   *  of reach. */
  heading(x: number, y: number) {
    let i = Math.floor(x / CELL);
    let j = Math.floor(y / CELL);
    let best = this.stepsAt(i, j);

    for (let hop = 0; hop < 2; hop += 1) {
      let to: readonly [number, number] | null = null;

      for (const [di, dj] of AROUND) {
        const s = this.stepsAt(i + di, j + dj);

        const corner =
          di !== 0 &&
          dj !== 0 &&
          (this.stepsAt(i + di, j) === FAR || this.stepsAt(i, j + dj) === FAR);

        if (s < best && !corner) {
          best = s;
          to = [di, dj];
        }
      }

      if (!to) {
        break;
      }

      i += to[0];
      j += to[1];
    }

    if (best === FAR) {
      return null;
    }

    const spot = this.openSpot(i, j);

    if (!spot) {
      return null;
    }

    const dx = spot.x - x;
    const dy = spot.y - y;
    const len = Math.hypot(dx, dy);

    return len < 1 ? null : ({ x: dx / len, y: dy / len } satisfies Vec);
  }
}

const cellAt = (x: number, y: number) => {
  const i = Math.floor(x / CELL);
  const j = Math.floor(y / CELL);

  return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? null : j * SIDE + i;
};

interface Start {
  cell: number | null;
  behind: number;
}

const startsOf = (players: readonly Loud[]) => {
  const loudest = Math.max(0, ...players.map((p) => p.noise));

  return players
    .map(
      (p) =>
        ({
          behind: Math.round(((loudest - p.noise) * NOISE_PULL_PX) / CELL),
          cell: cellAt(p.x, p.y),
        }) satisfies Start,
    )
    .toSorted((a, b) => a.behind - b.behind);
};
