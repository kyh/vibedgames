import { GRID } from "../shared/constants.ts";
import { at, inside } from "../sim/map.ts";
import type { Relief } from "../sim/relief.ts";
import { lie, RISE } from "./lie.ts";

const FINE = 2;
const SIDE = GRID * FINE + 1;
const ROUND = 3;
const PACE = 0.22;
const INSET = 0.64;

/** A point along the brow of a hill: where it is, which way is out, and how far it drops. */
export interface Brow {
  x: number;
  z: number;
  nx: number;
  nz: number;
  top: number;
  foot: number;
  /** Whether stairs climb along it. */
  stairs: boolean;
  /** Whether it is the edge of a stone hill, or of a grass one. */
  stone: boolean;
  /** How far along the loop it lies, in tiles. */
  along: number;
}

type Spot = readonly [x: number, z: number];

const within = (relief: Relief, level: number) => {
  const mask = new Uint8Array(GRID * GRID);

  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      mask[at(x, y)] = (relief.level[at(x, y)] ?? 0) >= level ? 1 : 0;
    }
  }

  for (const ramp of relief.ramps) {
    const [w, h] = ramp.dx === 0 ? [ramp.wide, ramp.deep] : [ramp.deep, ramp.wide];

    for (let { y } = ramp; y < ramp.y + h; y += 1) {
      for (let { x } = ramp; x < ramp.x + w; x += 1) {
        mask[at(x, y)] = ramp.from + 1 >= level ? 1 : 0;
      }
    }
  }

  return mask;
};

const soften = (mask: Uint8Array) => {
  const out = new Float32Array(SIDE * SIDE);

  for (let j = 0; j < SIDE; j += 1) {
    for (let i = 0; i < SIDE; i += 1) {
      let sum = 0;

      for (let b = -ROUND; b < ROUND; b += 1) {
        for (let a = -ROUND; a < ROUND; a += 1) {
          const x = Math.floor(i / FINE + (a + 0.5) * 0.24);
          const y = Math.floor(j / FINE + (b + 0.5) * 0.24);
          sum += inside(x, y) ? (mask[at(x, y)] ?? 0) : 0;
        }
      }

      out[j * SIDE + i] = sum / (ROUND * 2) ** 2 - INSET;
    }
  }

  return out;
};

const cross = (a: number, b: number) => a / (a - b);

/** One level of hill: what lies inside its rounded edge, and the loops that edge runs in. */
export class Tier {
  readonly loops: Brow[][];
  readonly tops: Spot[] = [];
  private readonly level: number;
  private readonly mask: Uint8Array;
  private readonly relief: Relief;
  private readonly field: Float32Array;
  private readonly joins = new Map<number, { to: number; from: Spot; end: Spot }>();

  constructor(relief: Relief, level: number) {
    this.level = level;
    this.relief = relief;
    this.mask = within(relief, level);
    this.field = soften(this.mask);

    for (let j = 0; j < SIDE - 1; j += 1) {
      for (let i = 0; i < SIDE - 1; i += 1) {
        this.cut(i, j);
      }
    }

    this.loops = this.chain();
  }

  private cut(i: number, j: number) {
    const corners = [
      [i, j],
      [i, j + 1],
      [i + 1, j + 1],
      [i + 1, j],
    ] as const;

    const deep = corners.map(([x, y]) => this.field[y * SIDE + x] ?? -1);

    if (deep.every((d) => d <= 0)) {
      return;
    }

    const ring: Spot[] = [];
    let leaves: { key: number; spot: Spot } | null = null;
    let enters: { key: number; spot: Spot } | null = null;

    for (const [n, [x, y]] of corners.entries()) {
      const m = (n + 1) % 4;
      const [nx, ny] = corners[m] ?? [x, y];
      const [here, next] = [deep[n] ?? 0, deep[m] ?? 0];

      if (here > 0) {
        ring.push([x / FINE, y / FINE]);
      }

      if (here > 0 !== next > 0) {
        const k = cross(here, next);
        const spot = [(x + (nx - x) * k) / FINE, (y + (ny - y) * k) / FINE] as const;
        ring.push(spot);
        const key = (Math.min(y, ny) * SIDE + Math.min(x, nx)) * 2 + (x === nx ? 1 : 0);

        if (here > 0) {
          leaves = { key, spot };
        } else {
          enters = { key, spot };
        }
      }
    }

    for (let k = 1; k < ring.length - 1; k += 1) {
      this.tops.push(ring[0] ?? [0, 0], ring[k] ?? [0, 0], ring[k + 1] ?? [0, 0]);
    }

    if (leaves && enters) {
      this.joins.set(leaves.key, { end: enters.spot, from: leaves.spot, to: enters.key });
    }
  }

  private nearest(x: number, z: number) {
    let best = { far: Infinity, high: this.level * RISE };

    for (let j = -1; j <= 1; j += 1) {
      for (let i = -1; i <= 1; i += 1) {
        const cx = Math.floor(x) + i;
        const cy = Math.floor(z) + j;

        if (inside(cx, cy) && this.mask[at(cx, cy)] === 1) {
          const px = Math.min(cx + 0.999, Math.max(cx + 0.001, x));
          const pz = Math.min(cy + 0.999, Math.max(cy + 0.001, z));
          const far = Math.hypot(px - x, pz - z);

          if (far < best.far) {
            best = { far, high: lie(px, pz) };
          }
        }
      }
    }

    return best;
  }

  /** How high the top of this tier is drawn; just past its edge, as high as the edge. */
  topAt(x: number, z: number) {
    return Math.min(this.level * RISE, Math.max((this.level - 1) * RISE, this.nearest(x, z).high));
  }

  /** How far outside the tier's own tiles a spot lies. */
  farFrom(x: number, z: number) {
    return Math.min(1, this.nearest(x, z).far);
  }

  private chain() {
    const loops: Brow[][] = [];

    for (const start of this.joins.keys()) {
      const spots: Spot[] = [];

      let key = start;
      let join = this.joins.get(key);

      while (join) {
        spots.push(join.from);
        this.joins.delete(key);
        key = join.to;
        join = this.joins.get(key);
      }

      if (spots.length > 6) {
        loops.push(this.brow(spots));
      }
    }

    return loops;
  }

  private brow(spots: Spot[]) {
    const ends = [0];

    for (const [i, [x, z]] of spots.entries()) {
      const [nx, nz] = spots[(i + 1) % spots.length] ?? [x, z];
      ends.push((ends[i] ?? 0) + Math.hypot(nx - x, nz - z));
    }

    const long = ends.at(-1) ?? 1;
    const many = Math.ceil(long / PACE);
    let seg = 0;

    const even = Array.from({ length: many }, (_, i) => {
      const d = (i / many) * long;

      while ((ends[seg + 1] ?? Infinity) < d) {
        seg += 1;
      }

      const [ax, az] = spots[seg] ?? [0, 0];
      const [bx, bz] = spots[(seg + 1) % spots.length] ?? [ax, az];
      const k = (d - (ends[seg] ?? 0)) / Math.max(1e-6, (ends[seg + 1] ?? 0) - (ends[seg] ?? 0));

      return [ax + (bx - ax) * k, az + (bz - az) * k] as const;
    });

    return even.map(([x, z], i) => {
      const [ax, az] = even[(i + many - 2) % many] ?? [x, z];
      const [bx, bz] = even[(i + 2) % many] ?? [x, z];
      const wide = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / wide;
      const nz = (bx - ax) / wide;

      const [ix, iz] = [Math.floor(x - nx * 0.5), Math.floor(z - nz * 0.5)];

      return {
        along: (i / many) * long,
        foot: Math.min((this.level - 1) * RISE, lie(x + nx * 0.6, z + nz * 0.6)),
        nx,
        nz,
        stairs: this.relief.isRamp(ix, iz),
        stone: this.relief.isStone(ix, iz),
        top: this.topAt(x, z),
        x,
        z,
      } satisfies Brow;
    });
  }
}
