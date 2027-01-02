import * as T from "three";
import { randomFrom } from "./random.ts";

const { cos, sin, PI, abs, min, max } = Math;

export interface Look {
  tint: number;
  /** 1 is polished brass. */
  metal?: number;
  /** Height of a course of masonry in metres; 0 is one solid stone. */
  course?: number;
  /** 1 glows with the light of the rift. */
  rift?: number;
}

interface Chunk {
  x?: number;
  y?: number;
  z?: number;
  turn?: number;
  lean?: number;
  bevel?: number;
  rough?: number;
}

type Spread = (u: number, v: number, out: T.Vector3) => T.Vector3;

/** Corners of a block, x then y then z, low before high. */
export const corners = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 0],
  [1, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [0, 1, 1],
  [1, 1, 1],
] as const;

const faces = [
  [1, 3, 7, 5],
  [4, 6, 2, 0],
  [2, 6, 7, 3],
  [0, 1, 5, 4],
  [5, 7, 6, 4],
  [0, 2, 3, 1],
] as const;

const edges = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [0, 2],
  [1, 3],
  [4, 6],
  [5, 7],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
] as const;

const sharing = (...held: readonly number[]) => {
  const found: number[] = [];

  for (const [i, face] of faces.entries()) {
    if (held.every((corner) => new Set<number>(face).has(corner))) {
      found.push(i);
    }
  }

  return found;
};

const recessed = (
  points: readonly T.Vector3[],
  face: readonly number[],
  corner: number,
  centre: T.Vector3,
  bevel: number,
) => {
  const k = face.indexOf(corner);
  const at = points[corner] ?? centre;
  const q = at.clone();

  for (const step of [1, 3]) {
    const way = (points[face[(k + step) % 4] ?? 0] ?? centre).clone().sub(at);
    const length = way.length();
    q.addScaledVector(way, min(bevel, length * 0.45) / max(length, 1e-6));
  }

  return q;
};

/** Cuts and lays stone: everything it makes ends up in one geometry with one material. */
export const mason = (seed: number) => {
  const random = randomFrom(seed);
  const positions: number[] = [];
  const normals: number[] = [];
  const grain: number[] = [];
  const tints: number[] = [];
  const finish: number[] = [];
  const index: number[] = [];
  const frame = new T.Matrix4();
  const normalFrame = new T.Matrix3();
  const p = new T.Vector3();
  const n = new T.Vector3();
  const color = new T.Color();
  let look: Look = { tint: 0xff_ff_ff };
  let shade = 1;
  let shiftU = 0;
  let shiftV = 0;

  const vertex = (at: T.Vector3, normal: T.Vector3, u: number, v: number) => {
    p.copy(at).applyMatrix4(frame);
    n.copy(normal).applyMatrix3(normalFrame).normalize();
    positions.push(p.x, p.y, p.z);
    normals.push(n.x, n.y, n.z);
    grain.push(u + shiftU, v + shiftV);
    tints.push(color.r * shade, color.g * shade, color.b * shade);
    finish.push(look.metal ?? 0, look.course ?? 0, look.rift ?? 0);

    return positions.length / 3 - 1;
  };

  const start = (next: Look, vary: number) => {
    look = next;
    color.setHex(next.tint);
    shade = 1 + (random() - 0.5) * vary;
    shiftU = (next.course ?? 0) > 0 ? 0 : random() * 8;
    shiftV = (next.course ?? 0) > 0 ? 0 : random() * 8;
  };

  const within = (matrix: T.Matrix4, lay: () => void) => {
    const before = frame.clone();
    frame.multiply(matrix);
    normalFrame.getNormalMatrix(frame);
    lay();
    frame.copy(before);
    normalFrame.getNormalMatrix(frame);
  };

  const put = (
    x: number,
    y: number,
    z: number,
    turn: number,
    lay: () => void,
    tilt = 0,
    roll = 0,
    scale = 1,
  ) => {
    within(
      new T.Matrix4().compose(
        new T.Vector3(x, y, z),
        new T.Quaternion().setFromEuler(new T.Euler(tilt, turn, roll, "YXZ")),
        new T.Vector3(scale, scale, scale),
      ),
      lay,
    );
  };

  const placed = (i: number) =>
    new T.Vector3(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);

  const away = new T.Vector3();

  const triangle = (a: number, b: number, c: number) => {
    const pa = placed(a);
    const cross = placed(b).sub(pa).cross(placed(c).sub(pa));
    away.set(0, 0, 0);

    for (const i of [a, b, c]) {
      away.x += normals[i * 3] ?? 0;
      away.y += normals[i * 3 + 1] ?? 0;
      away.z += normals[i * 3 + 2] ?? 0;
    }

    if (cross.dot(away) >= 0) {
      index.push(a, b, c);
    } else {
      index.push(a, c, b);
    }
  };

  const chamfer = (key: (face: number, corner: number) => number) => {
    for (const [a, b] of edges) {
      const [f, g] = sharing(a, b);

      if (f === undefined || g === undefined) {
        continue;
      }

      triangle(key(f, a), key(f, b), key(g, b));
      triangle(key(f, a), key(g, b), key(g, a));
    }

    for (let corner = 0; corner < 8; corner += 1) {
      const [f, g, h] = sharing(corner);

      if (f !== undefined && g !== undefined && h !== undefined) {
        triangle(key(f, corner), key(g, corner), key(h, corner));
      }
    }
  };

  const hewn = (points: readonly T.Vector3[], next: Look, bevel = 0.05) => {
    start(next, 0.16);
    const centre = new T.Vector3();

    for (const point of points) {
      centre.addScaledVector(point, 1 / 8);
    }

    const inset = new Map<string, number>();

    for (const [f, face] of faces.entries()) {
      const [a, b, c, d] = face.map((i) => points[i] ?? centre);

      if (!a || !b || !c || !d) {
        continue;
      }

      const normal = new T.Vector3().crossVectors(c.clone().sub(a), d.clone().sub(b)).normalize();

      const middle = a.clone().add(b).add(c).add(d).multiplyScalar(0.25);

      if (normal.dot(middle.clone().sub(centre)) < 0) {
        normal.negate();
      }

      const flat = abs(normal.y) > 0.7;
      const right = b.distanceTo(a) > 0 ? d.clone().sub(a).normalize() : new T.Vector3(1, 0, 0);
      const up = b.clone().sub(a).normalize();

      for (const corner of face) {
        const q = recessed(points, face, corner, centre, bevel);
        const u = flat ? q.x : q.clone().sub(a).dot(right);
        const v = flat ? q.z : q.clone().sub(a).dot(up);
        inset.set(`${f}:${corner}`, vertex(q, normal, u, v));
      }
    }

    const key = (face: number, corner: number) => inset.get(`${face}:${corner}`) ?? 0;

    for (const [f, [a, b, c, d]] of faces.entries()) {
      triangle(key(f, a), key(f, b), key(f, c));
      triangle(key(f, a), key(f, c), key(f, d));
    }

    if (bevel > 0) {
      chamfer(key);
    }
  };

  const block = (w: number, h: number, d: number, next: Look, chunk: Chunk = {}) => {
    const { x = 0, y = 0, z = 0, turn = 0, lean = 0, bevel = 0.05, rough = 0 } = chunk;

    const points = corners.map(
      ([i, j, k]) =>
        new T.Vector3(
          (i - 0.5) * w + (random() - 0.5) * rough,
          j * (h + (random() - 0.5) * rough),
          (k - 0.5) * d + (random() - 0.5) * rough,
        ),
    );

    put(
      x,
      y,
      z,
      turn,
      () => {
        hewn(points, next, bevel);
      },
      0,
      lean,
    );
  };

  const sheet = (
    spread: Spread,
    across: number,
    along: number,
    next: Look,
    wide: number,
    tall: number,
  ) => {
    start(next, 0.05);
    const first = positions.length / 3;
    const e = 1e-3;
    const at = new T.Vector3();
    const du = new T.Vector3();
    const dv = new T.Vector3();
    const back = new T.Vector3();

    for (let j = 0; j <= along; j += 1) {
      for (let i = 0; i <= across; i += 1) {
        const u = i / across;
        const v = j / along;
        spread(u, v, at);
        spread(u + e, v, du).sub(spread(u - e, v, back));
        spread(u, min(1, v + e), dv).sub(spread(u, max(0, v - e), back));
        du.cross(dv);

        if (du.lengthSq() < 1e-16) {
          du.set(0, 1, 0);
        }

        vertex(at, du.normalize(), u * wide, v * tall);
      }
    }

    const row = across + 1;

    for (let j = 0; j < along; j += 1) {
      for (let i = 0; i < across; i += 1) {
        const a = first + j * row + i;
        index.push(a, a + 1, a + row + 1, a, a + row + 1, a + row);
      }
    }
  };

  const turned = (profile: readonly (readonly [number, number])[], sides: number, next: Look) => {
    for (let i = 1; i < profile.length; i += 1) {
      const low = profile[i - 1];
      const high = profile[i];

      if (!low || !high) {
        continue;
      }

      const [r0, y0] = low;
      const [r1, y1] = high;
      const length = Math.hypot(r1 - r0, y1 - y0);
      sheet(
        (u, v, out) => {
          const r = r0 + (r1 - r0) * v;
          const a = -u * 2 * PI;

          return out.set(r * cos(a), y0 + (y1 - y0) * v, r * sin(a));
        },
        sides,
        1,
        next,
        2 * PI * max(r0, r1),
        length,
      );
    }
  };

  return {
    random,
    put,
    hewn,
    block,
    sheet,
    turned,
    finish: () => {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      geometry.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
      geometry.setAttribute("grain", new T.Float32BufferAttribute(grain, 2));
      geometry.setAttribute("color", new T.Float32BufferAttribute(tints, 3));
      geometry.setAttribute("finish", new T.Float32BufferAttribute(finish, 3));
      geometry.setIndex(index);

      return geometry;
    },
  };
};

export type Mason = ReturnType<typeof mason>;
