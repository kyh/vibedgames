import * as T from "three";
import { GRAIN, isRamp, rampRow } from "./pixels.ts";
import type { Ramp } from "./pixels.ts";

export type Point = readonly [x: number, y: number, z: number];

export type Shade = (u: number, v: number) => Ramp | null;

/** Colour of one small face, or null to leave a hole. */
export type Paint = Ramp | Shade;

interface Brush {
  joint: number;
  group: number;
  grain: number;
}

const TAU = Math.PI * 2;

const pick = (paint: Paint, u: number, v: number) => (isRamp(paint) ? paint : paint(u, v));

interface Corner {
  at: T.Vector3;
  normal: T.Vector3;
  u: number;
  v: number;
}

/** Collects small faces, each tied to a joint, a palette ramp and an outline group. */
export class Sculpt {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly data: number[] = [];
  private brush: Brush = { grain: GRAIN.none, group: 1, joint: 0 };
  private readonly frame = new T.Matrix4();

  with(joint: number, group: number, grain = GRAIN.none) {
    this.brush = { grain, group, joint };
    this.frame.identity();

    return this;
  }

  /** Places what follows: moved to a point, then turned (radians, order YXZ). */
  set(x: number, y: number, z: number, pitch = 0, yaw = 0, roll = 0) {
    this.frame.makeRotationFromEuler(new T.Euler(pitch, yaw, roll, "YXZ")).setPosition(x, y, z);

    return this;
  }

  private corner({ at, normal, u, v }: Corner, ramp: Ramp) {
    const p = at.clone().applyMatrix4(this.frame);
    const n = normal.clone().transformDirection(this.frame);
    const { joint, group, grain } = this.brush;
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.uvs.push(u, v);
    this.data.push(rampRow(ramp), joint, group, grain);
  }

  private quad(a: Corner, b: Corner, c: Corner, d: Corner, ramp: Ramp) {
    for (const corner of [a, b, c, a, c, d]) {
      this.corner(corner, ramp);
    }
  }

  /** Any bent sheet: `at` maps the unit square to a point. */
  sheet(
    at: (u: number, v: number) => Point,
    across: number,
    along: number,
    paint: Paint,
    size: readonly [number, number] = [1, 1],
  ) {
    const spot = (u: number, v: number) => new T.Vector3(...at(u, v));
    const e = 0.004;

    const corner = (i: number, j: number) => {
      const u = i / across;
      const v = j / along;
      const va = Math.min(1 - e, Math.max(e, v));
      const du = spot(u + e, va).sub(spot(u - e, va));
      const dv = spot(u, va + e).sub(spot(u, va - e));

      return {
        at: spot(u, v),
        normal: du.cross(dv).normalize(),
        u: u * size[0],
        v: v * size[1],
      } satisfies Corner;
    };

    for (let j = 0; j < along; j += 1) {
      for (let i = 0; i < across; i += 1) {
        const ramp = pick(paint, (i + 0.5) / across, (j + 0.5) / along);

        if (ramp) {
          this.quad(corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1), ramp);
        }
      }
    }

    return this;
  }

  /** u runs around from the back (0) past the front (0.5); v from bottom to top. */
  ball(x: number, y: number, z: number, r: Point, paint: Paint, detail = 14) {
    return this.sheet(
      (u, v) => {
        const a = u * TAU - Math.PI;
        const b = (v - 0.5) * Math.PI;

        return [
          x + r[0] * Math.cos(b) * Math.sin(a),
          y + r[1] * Math.sin(b),
          z + r[2] * Math.cos(b) * Math.cos(a),
        ];
      },
      detail,
      Math.max(5, Math.round(detail * 0.6)),
      paint,
      [TAU * r[0], Math.PI * r[1]],
    );
  }

  /** A turned solid. Profile points are [radius, height] from bottom to top. */
  lathe(
    x: number,
    z: number,
    profile: readonly (readonly [number, number])[],
    paint: Paint,
    around = 20,
    deep = 1,
    steps = 1,
  ) {
    const rows = (profile.length - 1) * steps;
    const wide = Math.max(...profile.map(([r]) => r));
    const [low, high] = [profile[0]?.[1] ?? 0, profile.at(-1)?.[1] ?? 0];

    const ring = (v: number) => {
      const at = Math.min(profile.length - 1.0001, Math.max(0, v * (profile.length - 1)));
      const a = profile[Math.floor(at)] ?? [0, 0];
      const b = profile[Math.floor(at) + 1] ?? a;
      const t = at % 1;

      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as const;
    };

    return this.sheet(
      (u, v) => {
        const [r, y] = ring(v);
        const a = u * TAU - Math.PI;

        return [x + r * Math.sin(a), y, z + r * deep * Math.cos(a)];
      },
      around,
      rows,
      paint,
      [TAU * wide, Math.abs(high - low)],
    );
  }

  /** A bent rod through points, with a radius at each. */
  rod(points: readonly Point[], radii: readonly number[], paint: Paint, around = 7, steps = 3) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const long = curve.getLength();
    const wide = Math.max(...radii);

    const radius = (v: number) => {
      const at = Math.min(radii.length - 1.0001, Math.max(0, v * (radii.length - 1)));
      const a = radii[Math.floor(at)] ?? 1;

      return a + ((radii[Math.floor(at) + 1] ?? a) - a) * (at % 1);
    };

    return this.sheet(
      (u, v) => {
        const t = Math.min(1, Math.max(0, v));
        const at = curve.getPoint(t);
        const along = curve.getTangent(t);
        const side = Math.abs(along.x) > 0.9 ? new T.Vector3(0, 0, 1) : new T.Vector3(1, 0, 0);
        const n = side.sub(along.clone().multiplyScalar(side.dot(along))).normalize();
        const b = along.clone().cross(n);
        const a = u * TAU;
        const r = radius(t);
        at.addScaledVector(n, r * Math.cos(a)).addScaledVector(b, r * Math.sin(a));

        return [at.x, at.y, at.z];
      },
      around,
      (points.length - 1) * steps,
      paint,
      [TAU * wide, long],
    );
  }

  box(w: number, h: number, d: number, paint: Paint) {
    const sides = [
      [[0, 0, 1], [1, 0, 0], w, h, d],
      [[1, 0, 0], [0, 0, -1], d, h, w],
      [[0, 0, -1], [-1, 0, 0], w, h, d],
      [[-1, 0, 0], [0, 0, 1], d, h, w],
    ] as const;

    const middle = new T.Vector3(0, h / 2, 0);

    const face = (n: T.Vector3, s: T.Vector3, sw: number, sh: number, out: number) => {
      const t = n.clone().cross(s);

      const corner = (i: number, j: number) => ({
        at: middle
          .clone()
          .addScaledVector(n, out / 2)
          .addScaledVector(s, (i - 0.5) * sw)
          .addScaledVector(t, (j - 0.5) * sh),
        normal: n,
        u: i * sw,
        v: j * sh,
      });

      const ramp = pick(paint, 0.5, 0.5);

      if (ramp) {
        this.quad(corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1), ramp);
      }
    };

    for (const [n, s, sw, sh, out] of sides) {
      face(new T.Vector3(...n), new T.Vector3(...s), sw, sh, out);
    }

    face(new T.Vector3(0, 1, 0), new T.Vector3(1, 0, 0), w, d, h);

    return this;
  }

  /** Flat art given depth: each letter is one block, looked up in the key. Rows go top to bottom. */
  slab(rows: readonly string[], key: Readonly<Record<string, Ramp>>, cell: number, depth: number) {
    const tall = rows.length;
    const wide = Math.max(...rows.map((row) => row.length));

    const rampAt = (i: number, j: number) => {
      const letter = rows[j]?.[i];

      return letter === undefined ? undefined : key[letter];
    };

    const spot = (i: number, j: number, z: number) =>
      new T.Vector3((i - wide / 2) * cell, (tall - j) * cell, z);

    const half = depth / 2;

    const put = (points: readonly T.Vector3[], normal: T.Vector3, ramp: Ramp) => {
      const [a, b, c, d] = points.map((at) => ({ at, normal, u: at.x, v: at.y }));

      if (a && b && c && d) {
        this.quad(a, b, c, d, ramp);
      }
    };

    for (let j = 0; j < tall; j += 1) {
      for (let i = 0; i < wide; i += 1) {
        const ramp = rampAt(i, j);

        if (!ramp) {
          continue;
        }

        for (const z of [half, -half]) {
          put(
            [spot(i, j + 1, z), spot(i + 1, j + 1, z), spot(i + 1, j, z), spot(i, j, z)],
            new T.Vector3(0, 0, Math.sign(z)),
            ramp,
          );
        }

        for (const [di, dj, a, b] of [
          [1, 0, [1, 1], [1, 0]],
          [-1, 0, [0, 0], [0, 1]],
          [0, 1, [0, 1], [1, 1]],
          [0, -1, [1, 0], [0, 0]],
        ] as const) {
          if (!rampAt(i + di, j + dj)) {
            put(
              [
                spot(i + a[0], j + a[1], half),
                spot(i + b[0], j + b[1], half),
                spot(i + b[0], j + b[1], -half),
                spot(i + a[0], j + a[1], -half),
              ],
              new T.Vector3(di, -dj, 0),
              ramp,
            );
          }
        }
      }
    }

    return this;
  }

  finish() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new T.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute("data", new T.Float32BufferAttribute(this.data, 4));

    return geometry;
  }
}
