import * as T from "three";
import { corners } from "./mason.ts";
import type { Look, Mason } from "./mason.ts";

const { cos, sin, PI, abs, sqrt, max, min, hypot } = Math;
const vec = (x: number, y: number, z: number) => new T.Vector3(x, y, z);

export const brass = { tint: 0xb9_84_3f, metal: 1 } satisfies Look;

/** Flat-sided turning: eight sides for a pylon, four for a plinth. */
export const faceted = (
  m: Mason,
  profile: readonly (readonly [number, number])[],
  sides: number,
  look: Look,
  spin = 0,
) => {
  for (let i = 1; i < profile.length; i += 1) {
    const [r0, y0] = profile[i - 1] ?? [0, 0];
    const [r1, y1] = profile[i] ?? [0, 0];

    for (let s = 0; s < sides; s += 1) {
      const a = -((s / sides) * 2 * PI + spin);
      const b = -(((s + 1) / sides) * 2 * PI + spin);
      const wide = 2 * max(r0, r1) * sin(PI / sides);
      m.sheet(
        (u, v, out) => {
          const r = r0 + (r1 - r0) * v;

          return out.set(
            r * (cos(a) + (cos(b) - cos(a)) * u),
            y0 + (y1 - y0) * v,
            r * (sin(a) + (sin(b) - sin(a)) * u),
          );
        },
        1,
        1,
        look,
        wide,
        hypot(r1 - r0, y1 - y0),
      );
    }
  }
};

export const tube = (
  m: Mason,
  from: T.Vector3,
  to: T.Vector3,
  r0: number,
  r1: number,
  look: Look,
  fold = 0,
  sides = 14,
) => {
  const way = to.clone().sub(from);
  const length = way.length();
  const turn = new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), way.normalize());
  m.sheet(
    (u, v, out) => {
      const a = -u * 2 * PI;
      const swell = 1 + fold * sin(7 * a + v * 5) * v;
      const r = (r0 + (r1 - r0) * v) * swell;

      return out
        .set(r * cos(a), v * length, r * sin(a))
        .applyQuaternion(turn)
        .add(from);
    },
    sides,
    5,
    look,
    2 * PI * max(r0, r1),
    length,
  );
};

const shaft = (
  m: Mason,
  r: number,
  y0: number,
  y1: number,
  look: Look,
  top: number,
  fine: number,
) => {
  const flutes = Math.round(18 * fine);
  const seed = m.random() * 50;
  m.sheet(
    (u, v, out) => {
      const a = -u * 2 * PI;
      const f = u * flutes - Math.floor(u * flutes);
      const groove = sqrt(max(0, 1 - (2 * f - 1) ** 2));
      const chip = max(0, sin(a * 3 + seed) * sin(v * 9 + seed * 2 + a) - 0.72) * 0.34;
      const width = r * (1 - (1 - top) * v ** 1.5);
      const q = width * (1 - 0.075 * groove * (1 - chip * 2)) - chip * r;

      return out.set(q * cos(a), y0 + (y1 - y0) * v, q * sin(a));
    },
    flutes * 4,
    Math.round(8 * fine),
    look,
    2 * PI * r,
    y1 - y0,
  );
};

const capital = (m: Mason, r: number, y: number, h: number, look: Look, fine: number) => {
  m.turned(
    [
      [r * 0.98, y - 0.12],
      [r * 1.06, y - 0.06],
      [r * 1.06, y],
      [r * 0.94, y + 0.05],
    ],
    Math.round(24 * fine),
    look,
  );
  m.sheet(
    (u, v, out) => {
      const a = -u * 2 * PI;
      const tier = v < 0.52 ? v / 0.52 : (v - 0.52) / 0.48;
      const shift = v < 0.52 ? 0 : 0.5;
      const leaf = abs(sin((a * 8) / 2 + shift * PI)) ** 0.6;
      const curl = tier ** 3 * 0.2 * leaf + 0.05 * leaf;
      const q = r * (0.9 + 0.3 * v ** 2.4 + curl * (1 - 0.3 * v));

      return out.set(q * cos(a), y + 0.04 + h * v - tier ** 6 * 0.05 * leaf, q * sin(a));
    },
    Math.round(56 * fine),
    Math.round(12 * fine),
    look,
    2 * PI * r,
    h,
  );
};

/** A fluted column of a whole height `h` on a foot of radius `r`. `broken` cuts it short and bare. */
export const column = (
  m: Mason,
  r: number,
  h: number,
  look: Look,
  { broken = false, fine = 1 } = {},
) => {
  m.turned(
    [
      [r, -0.5],
      [r, 0.3],
      [r * 0.97, 0.34],
      [r * 0.95, 0.38],
      [r * 1, 0.46],
      [r * 0.99, 0.56],
      [r * 0.88, 0.62],
      [r * 0.86, 0.7],
      [r * 0.92, 0.75],
      [r * 0.9, 0.84],
      [r * 0.8, 0.88],
    ],
    Math.round(28 * fine),
    look,
  );
  const neck = broken ? h : h - r * 1.15;
  shaft(m, r * 0.8, 0.86, neck, look, broken ? 0.93 : 0.82, fine);

  if (broken) {
    m.sheet(
      (u, v, out) => {
        const a = -u * 2 * PI;
        const q = r * 0.744 * (1 - v);

        return out.set(
          q * cos(a),
          h - 0.02 + (1 - q / r) * 0.28 * (0.6 + sin(a * 2.3 + 1) * 0.6 + sin(a * 5) * 0.25),
          q * sin(a),
        );
      },
      24,
      4,
      look,
      2,
      1,
    );

    return;
  }

  capital(m, r * 0.66, neck, r * 0.9, look, fine);
  m.block(r * 1.95, r * 0.24, r * 1.95, look, { y: h - r * 0.24, bevel: 0.06 });
};

/** Wedge stones from springer to springer, round the local origin. */
export const arch = (
  m: Mason,
  inner: number,
  thick: number,
  deep: number,
  count: number,
  look: Look,
  bevel = 0.045,
) => {
  for (let i = 0; i < count; i += 1) {
    const a0 = PI - (i / count) * PI;
    const a1 = PI - ((i + 1) / count) * PI;
    const proud = i === (count - 1) / 2 ? 0.24 : (i % 2) * 0.05;
    const outer = inner + thick + proud;
    const half = deep / 2 + proud * 0.5;
    const corner = (r: number, a: number, z: number) => vec(r * cos(a), r * sin(a), z);
    m.hewn(
      [
        corner(inner, a0, -half),
        corner(inner, a1, -half),
        corner(outer, a0, -half),
        corner(outer, a1, -half),
        corner(inner, a0, half),
        corner(inner, a1, half),
        corner(outer, a0, half),
        corner(outer, a1, half),
      ],
      look,
      bevel,
    );
  }
};

export const taper = (
  m: Mason,
  w0: number,
  w1: number,
  y0: number,
  y1: number,
  look: Look,
  bevel = 0.06,
) => {
  m.hewn(
    corners.map(([i, j, k]) => {
      const w = j === 1 ? w1 : w0;

      return vec((i - 0.5) * w, j === 1 ? y1 : y0, (k - 0.5) * w);
    }),
    look,
    bevel,
  );
};

/** A hooded knight at rest on a greatsword, `1` unit = one metre of a figure about six metres tall. */
export const sentinel = (m: Mason, look: Look, fine: number) => {
  const dark = { tint: 0x1c_1a_24 } satisfies Look;

  const outline: [number, number, number][] = [
    [0, 1.06, 0.98],
    [0.06, 0.98, 0.92],
    [0.3, 0.8, 0.78],
    [0.52, 0.66, 0.6],
    [0.66, 0.74, 0.58],
    [0.78, 0.9, 0.6],
    [0.86, 0.92, 0.56],
    [0.93, 0.62, 0.44],
    [1, 0.26, 0.26],
  ];

  const width = (v: number) => {
    const i = max(
      0,
      outline.findIndex(([y]) => y >= v),
    );

    const [y1, x1, z1] = outline[i] ?? [1, 0.26, 0.26];
    const [y0, x0, z0] = outline[max(0, i - 1)] ?? [0, 1, 1];
    const t = y1 > y0 ? (v - y0) / (y1 - y0) : 0;
    const s = t * t * (3 - 2 * t);

    return [x0 + (x1 - x0) * s, z0 + (z1 - z0) * s] as const;
  };

  m.sheet(
    (u, v, out) => {
      const a = -u * 2 * PI;
      const [x, z] = width(min(1, v));
      const drape = (1 - v) ** 0.7;
      const wave = sin(11 * a + 1.5 * sin(3 * a) + v * 1.6);
      const crease = abs(wave) ** 0.55 * Math.sign(wave);
      const fold = 1 + 0.085 * drape * crease + 0.025 * sin(23 * a + v * 6) * drape;

      return out.set(x * fold * cos(a), v * 5, z * fold * sin(a));
    },
    Math.round(84 * fine),
    Math.round(22 * fine),
    look,
    6,
    5,
  );

  m.sheet(
    (u, v, out) => {
      const a = (u - 0.5) * 2 * PI * 0.86 + PI;
      const hem = 1 - v;
      const flare = 1.06 + 0.3 * hem ** 1.6 + 0.07 * hem * sin(a * 9 + 2);
      const [x, z] = width(min(0.9, 0.05 + v * 0.85));

      return out.set(x * flare * sin(a), 0.24 + v * 4.3, z * flare * cos(a) - 0.02);
    },
    Math.round(40 * fine),
    Math.round(9 * fine),
    look,
    5,
    4.5,
  );

  const cowl: [number, number, number][] = [
    [4.28, 0.74, 0],
    [4.62, 0.56, 0.02],
    [4.9, 0.45, 0.05],
    [5.25, 0.48, 0.05],
    [5.55, 0.43, 0],
    [5.82, 0.27, -0.08],
    [6, 0.02, -0.18],
  ];

  const curve = new T.CatmullRomCurve3(cowl.map(([y, r, z]) => vec(r, y, z)));
  const ring = vec(0, 0, 0);
  m.sheet(
    (u, v, out) => {
      const a = -u * 2 * PI;
      curve.getPoint(min(1, max(0, v)), ring);
      const front = max(0, sin(a));

      const face =
        T.MathUtils.smoothstep(front, 0.72, 0.9) *
        T.MathUtils.smoothstep(ring.y, 4.72, 4.86) *
        (1 - T.MathUtils.smoothstep(ring.y, 5.42, 5.6));

      const brim = T.MathUtils.smoothstep(front, 0.45, 0.72) * (1 - face) * (ring.y > 4.7 ? 1 : 0);
      const drape = 1 + 0.07 * sin(9 * a + 1) * max(0, 4.95 - ring.y);
      const r = ring.x * drape * (1 + 0.1 * brim) * (1 - 0.42 * face);

      return out.set(r * cos(a) * 0.96, ring.y, ring.z + r * sin(a) * 1.08);
    },
    Math.round(40 * fine),
    Math.round(22 * fine),
    look,
    3,
    2,
  );
  m.put(0, 5.12, 0.2, 0, () => {
    m.sheet(
      (u, v, out) => {
        const a = -u * 2 * PI;
        const b = v * PI;

        return out.set(0.25 * sin(b) * cos(a), -0.36 * cos(b), 0.2 * sin(b) * sin(a));
      },
      12,
      8,
      dark,
      1,
      1,
    );
  });

  for (const side of [-1, 1]) {
    m.put(side * 0.78, 4.26, 0, 0, () => {
      m.sheet(
        (u, v, out) => {
          const a = -u * 2 * PI;
          const b = v * PI;
          const lip = v > 0.35 && v < 0.5 ? 1.08 : 1;

          return out.set(
            0.42 * lip * sin(b) * cos(a),
            -0.36 * cos(b),
            0.45 * lip * sin(b) * sin(a),
          );
        },
        20,
        12,
        look,
        2,
        1,
      );
    });
    const elbow = vec(side * 0.98, 3.28, 0.34);
    tube(m, vec(side * 0.82, 4.2, 0.05), elbow, 0.3, 0.27, look, 0.1);
    tube(m, elbow, vec(side * 0.16, 3.36, 0.98), 0.31, 0.2, look, 0.14);
    m.block(0.26, 0.34, 0.26, look, { x: side * 0.1, y: 3.18 + side * 0.1, z: 1, bevel: 0.07 });
  }

  m.block(0.14, 0.62, 0.14, brass, { y: 2.96, z: 1.02, bevel: 0.03 });
  m.block(0.24, 0.24, 0.24, brass, { y: 3.56, z: 1.02, bevel: 0.07, turn: 0.78 });
  m.block(1.3, 0.16, 0.2, brass, { y: 2.84, z: 1.02, bevel: 0.05 });
  m.hewn(
    [
      vec(-0.07, 0.02, 0.98),
      vec(0.07, 0.02, 0.98),
      vec(-0.19, 2.86, 0.98),
      vec(0.19, 2.86, 0.98),
      vec(-0.07, 0.02, 1.06),
      vec(0.07, 0.02, 1.06),
      vec(-0.19, 2.86, 1.06),
      vec(0.19, 2.86, 1.06),
    ],
    { tint: 0x8d_8c_92, metal: 0.55 },
    0.03,
  );
};

/** A floating lump of ground: flat on top, roots of rock below. */
export const island = (m: Mason, r: number, deep: number, look: Look, detail = 1) => {
  const seed = m.random() * 100;
  m.sheet(
    (u, v, out) => {
      const a = -u * 2 * PI;
      const coast = 1 + 0.16 * sin(3 * a + seed) + 0.09 * sin(7 * a + seed * 2);
      const cliff = v < 0.8 ? v / 0.8 : 1;
      const root = cliff ** 0.55;
      const crag = 0.13 * sin(a * 11 + seed + v * 17) * (1 - abs(2 * cliff - 1));
      const q = v < 0.8 ? r * coast * (root + crag) : r * coast * (1 - (v - 0.8) / 0.2);

      const y =
        v < 0.8
          ? -deep * (1 - cliff) ** 1.35 * (1 + 0.18 * sin(a * 5 + seed))
          : 0.1 * r * ((v - 0.8) / 0.2) * (0.3 + 0.2 * sin(a * 3 + seed));

      return out.set(q * cos(a), y, q * sin(a));
    },
    Math.round(30 * detail),
    Math.round(16 * detail),
    look,
    r * 4,
    deep * 1.4,
  );
};
