import { FIELD_N, FIELD_STEP } from "../../data/terrain.ts";
import { GRID_HALF } from "../../data/tiles.ts";

const CHUNK_CELLS = 44;
export const CHUNKS = Math.ceil((FIELD_N - 1) / CHUNK_CELLS);

export interface RimPoint {
  x: number;
  y: number;
  /** Unit normal pointing out of the patch. */
  nx: number;
  ny: number;
  /** Vertex this point is in the fill. */
  vertex: number;
}

export interface Patch {
  /** x, y per vertex. */
  points: number[];
  /** Triangle indices, split by map chunk so far ones can be culled. */
  chunks: number[][];
  /** Closed outlines, in order, patch on the left. */
  rims: RimPoint[][];
}

const chunkOf = (i: number, j: number) =>
  Math.floor(j / CHUNK_CELLS) * CHUNKS + Math.floor(i / CHUNK_CELLS);

const slopeAt = (field: Float32Array, i: number, j: number) => {
  const cell = (x: number, y: number) =>
    field[
      Math.min(FIELD_N - 1, Math.max(0, y)) * FIELD_N + Math.min(FIELD_N - 1, Math.max(0, x))
    ] ?? 0;

  return {
    x: cell(i + 1, j) - cell(i - 1, j),
    y: cell(i, j + 1) - cell(i, j - 1),
  };
};

const linkRims = (
  after: Map<number, number>,
  points: number[],
  normals: Map<number, [number, number]>,
) => {
  const rims: RimPoint[][] = [];

  while (after.size > 0) {
    const [start] = after.keys();
    const rim: RimPoint[] = [];
    let at = start;

    while (at !== undefined) {
      const [nx, ny] = normals.get(at) ?? [0, 0];
      rim.push({ nx, ny, vertex: at, x: points[at * 2] ?? 0, y: points[at * 2 + 1] ?? 0 });
      const next: number | undefined = after.get(at);
      after.delete(at);
      at = next;
    }

    rims.push(rim);
  }

  return rims;
};

/** Fill where `field` > `level`; `skip` drops cells nothing will ever see. */
export const fillPatch = (
  field: Float32Array,
  level: number,
  skip: (row: number) => boolean = () => false,
) => {
  const points: number[] = [];
  const chunks: number[][] = Array.from({ length: CHUNKS * CHUNKS }, () => []);
  const corners = new Map<number, number>();
  const crossings = new Map<number, number>();
  const normals = new Map<number, [number, number]>();
  const after = new Map<number, number>();

  const at = (i: number, j: number) => field[j * FIELD_N + i] ?? 0;

  const push = (i: number, j: number) => {
    points.push(i * FIELD_STEP - GRID_HALF, j * FIELD_STEP - GRID_HALF);

    return points.length / 2 - 1;
  };

  const corner = (i: number, j: number) => {
    const key = j * FIELD_N + i;
    const known = corners.get(key);

    if (known !== undefined) {
      return known;
    }

    const v = push(i, j);
    corners.set(key, v);

    return v;
  };

  const crossing = (i0: number, j0: number, i1: number, j1: number) => {
    const flip = i1 < i0 || j1 < j0;
    const [i, j, di, dj] = flip ? [i1, j1, i0 - i1, j0 - j1] : [i0, j0, i1 - i0, j1 - j0];
    const key = (j * FIELD_N + i) * 2 + (dj === 0 ? 0 : 1);
    const known = crossings.get(key);

    if (known !== undefined) {
      return known;
    }

    const a = at(i, j);
    const b = at(i + di, j + dj);
    const t = Math.min(0.98, Math.max(0.02, (level - a) / (b - a || 1)));
    const v = push(i + di * t, j + dj * t);
    const s0 = slopeAt(field, i, j);
    const s1 = slopeAt(field, i + di, j + dj);
    const nx = -(s0.x * (1 - t) + s1.x * t);
    const ny = -(s0.y * (1 - t) + s1.y * t);
    const len = Math.hypot(nx, ny) || 1;
    normals.set(v, [nx / len, ny / len]);
    crossings.set(key, v);

    return v;
  };

  for (let j = 0; j < FIELD_N - 1; j += 1) {
    for (let i = 0; i < FIELD_N - 1; i += 1) {
      if (skip(j * FIELD_N + i)) {
        continue;
      }

      const ring = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1],
      ] as const;

      const poly: number[] = [];
      let leaving = -1;
      let firstEntry = -1;

      for (let k = 0; k < 4; k += 1) {
        const [ai, aj] = ring[k] ?? [i, j];
        const [bi, bj] = ring[(k + 1) % 4] ?? [i, j];
        const inA = at(ai, aj) > level;
        const inB = at(bi, bj) > level;

        if (inA) {
          poly.push(corner(ai, aj));
        }

        if (inA === inB) {
          continue;
        }

        const v = crossing(ai, aj, bi, bj);
        poly.push(v);

        if (inA) {
          leaving = v;
        } else if (leaving === -1) {
          firstEntry = v;
        } else {
          after.set(leaving, v);
          leaving = -1;
        }
      }

      if (leaving !== -1 && firstEntry !== -1) {
        after.set(leaving, firstEntry);
      }

      const out = chunks[chunkOf(i, j)];

      for (let k = 2; k < poly.length; k += 1) {
        out?.push(poly[0] ?? 0, poly[k] ?? 0, poly[k - 1] ?? 0);
      }
    }
  }

  return { chunks, points, rims: linkRims(after, points, normals) } satisfies Patch;
};

/** Walk an outline in even steps. */
export const walkRim = (
  rim: readonly RimPoint[],
  step: number,
  visit: (p: { x: number; y: number; nx: number; ny: number }, n: number) => void,
) => {
  let left = step / 2;
  let n = 0;

  for (let k = 0; k < rim.length; k += 1) {
    const a = rim[k];
    const b = rim[(k + 1) % rim.length];

    if (!a || !b) {
      continue;
    }

    const len = Math.hypot(b.x - a.x, b.y - a.y);

    if (len > FIELD_STEP * 2) {
      continue;
    }

    while (left <= len) {
      const t = left / (len || 1);
      visit(
        {
          nx: a.nx + (b.nx - a.nx) * t,
          ny: a.ny + (b.ny - a.ny) * t,
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
        },
        n,
      );
      n += 1;
      left += step;
    }

    left -= len;
  }
};
