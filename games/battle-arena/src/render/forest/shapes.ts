import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { hash2 } from "../../data/hash.ts";

const V = new THREE.Vector3();
const TOP = new THREE.Color();
const LOW = new THREE.Color();
const MIX = new THREE.Color();

/** Paint a shape from `low` at its foot to `top` at its crown. */
export const paint = (geo: THREE.BufferGeometry, low: number, top = low, power = 1) => {
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const pos = geo.getAttribute("position");
  const y0 = box?.min.y ?? 0;
  const span = Math.max(1e-3, (box?.max.y ?? 1) - y0);
  const col = new Float32Array(pos.count * 3);
  LOW.setHex(low);
  TOP.setHex(top);

  for (let i = 0; i < pos.count; i += 1) {
    MIX.copy(LOW).lerp(TOP, ((pos.getY(i) - y0) / span) ** power);
    MIX.toArray(col, i * 3);
  }

  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));

  return geo;
};

/** Join painted shapes; every part ends up with the same plain attributes. */
export const join = (parts: THREE.BufferGeometry[]) => {
  const plain = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;

    for (const name of Object.keys(g.attributes)) {
      if (name !== "position" && name !== "normal" && name !== "color") {
        g.deleteAttribute(name);
      }
    }

    return g;
  });

  const merged: THREE.BufferGeometry | null = mergeGeometries(plain);

  return merged ?? new THREE.BufferGeometry();
};

export const place = (
  geo: THREE.BufferGeometry,
  at: [number, number, number],
  turn: [number, number, number] = [0, 0, 0],
  size: [number, number, number] = [1, 1, 1],
) =>
  geo.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, "YXZ")),
      new THREE.Vector3(...size),
    ),
  );

/** A box with soft corners, one unit a side, sitting on its own centre. */
export const softBox = (cuts = 3, square = 5) => {
  const geo = new THREE.BoxGeometry(1, 1, 1, cuts, cuts, cuts);
  const pos = geo.getAttribute("position");
  const normal = geo.getAttribute("normal");

  for (let i = 0; i < pos.count; i += 1) {
    V.fromBufferAttribute(pos, i).multiplyScalar(2);
    const p = Math.abs(V.x) ** square + Math.abs(V.y) ** square + Math.abs(V.z) ** square;
    V.multiplyScalar(0.5 / p ** (1 / square));
    pos.setXYZ(i, V.x, V.y, V.z);
    V.multiplyScalar(2);
    V.set(
      Math.sign(V.x) * Math.abs(V.x) ** (square - 1),
      Math.sign(V.y) * Math.abs(V.y) ** (square - 1),
      Math.sign(V.z) * Math.abs(V.z) ** (square - 1),
    ).normalize();
    normal.setXYZ(i, V.x, V.y, V.z);
  }

  return geo;
};

/** A lumpy ball: foliage, boulders, mushroom caps. */
export const lump = (detail: number, rough: number, seed: number) => {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.getAttribute("position");
  const normal = geo.getAttribute("normal");

  const swell = (x: number, y: number, z: number) =>
    1 +
    rough *
      (Math.sin(x * 3.1 + seed) * Math.cos(y * 2.7 + seed * 1.7) +
        0.5 * Math.sin(z * 4.3 + seed * 0.6 + x * 2.2));

  for (let i = 0; i < pos.count; i += 1) {
    V.fromBufferAttribute(pos, i).normalize();
    normal.setXYZ(i, V.x, V.y, V.z);
    V.multiplyScalar(swell(V.x, V.y, V.z));
    pos.setXYZ(i, V.x, V.y, V.z);
  }

  return geo;
};

const leaf = (long: number, wide: number, arch: number) => {
  const rows = 4;
  const pos: number[] = [];

  const at = (k: number) => {
    const t = k / rows;
    const w = wide * Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.16)) * (t === 1 ? 0 : 1);

    return { w, x: long * t, y: arch * (t - t * t * 1.7) };
  };

  for (let k = 0; k < rows; k += 1) {
    const a = at(k);
    const b = at(k + 1);
    const lift = wide * 0.35;
    const left = [a.x, a.y, -a.w, b.x, b.y, -b.w, b.x, b.y + (k + 1 === rows ? 0 : lift), 0];
    pos.push(
      ...left,
      a.x,
      a.y,
      -a.w,
      b.x,
      b.y + (k + 1 === rows ? 0 : lift),
      0,
      a.x,
      a.y + lift,
      0,
      a.x,
      a.y,
      a.w,
      b.x,
      b.y + (k + 1 === rows ? 0 : lift),
      0,
      b.x,
      b.y,
      b.w,
      a.x,
      a.y,
      a.w,
      a.x,
      a.y + lift,
      0,
      b.x,
      b.y + (k + 1 === rows ? 0 : lift),
      0,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();

  return geo;
};

const TAU = Math.PI * 2;

/** Whorls of leaves round a stem: star bushes, ferns, reeds. */
export const whorl = (
  rings: { n: number; long: number; wide: number; tilt: number; y: number; arch: number }[],
  low: number,
  top: number,
  seed: number,
) => {
  const parts: THREE.BufferGeometry[] = [];

  for (const [r, ring] of rings.entries()) {
    for (let k = 0; k < ring.n; k += 1) {
      const a = ((k + (r % 2) * 0.5) / ring.n) * TAU + hash2(k + r * 13, seed) * 0.35;
      const s = 0.85 + hash2(k + r * 7, seed + 3) * 0.3;
      const g = leaf(ring.long * s, ring.wide, ring.arch);
      place(g, [0, 0, 0], [0, 0, ring.tilt]);
      place(g, [0, ring.y, 0], [0, a, 0]);
      parts.push(g);
    }
  }

  return paint(join(parts), low, top, 0.8);
};

const BARK_LOW = 0x5b_36_22;
const BARK_TOP = 0x8a_58_36;

const trunk = (h: number, r: number) =>
  paint(
    place(new THREE.CylinderGeometry(r * 0.62, r, h, 8, 1, true), [0, h / 2, 0]),
    BARK_LOW,
    BARK_TOP,
  );

const LEAF_LOW = 0x2c_6a_2e;
const LEAF_TOP = 0xb4_e0_52;

/** Round tree about 3 tall: a stack of puffs on a short trunk. */
export const roundTree = (variant: number, detail: number) => {
  const puffs: [number, number, number, number][][] = [
    [
      [0, 2.05, 0, 1.12],
      [0.72, 1.62, 0.3, 0.74],
      [-0.66, 1.7, 0.36, 0.7],
      [0.05, 1.6, -0.74, 0.76],
    ],
    [
      [0.1, 1.7, 0, 1.15],
      [-0.2, 2.55, 0.1, 0.82],
      [0.75, 1.75, -0.45, 0.64],
      [-0.75, 1.55, -0.25, 0.68],
    ],
    [
      [0, 1.55, 0, 1.05],
      [0, 2.3, 0, 0.86],
      [0.05, 2.95, 0, 0.56],
    ],
  ];

  const crown = (puffs[variant % puffs.length] ?? []).map(([x, y, z, r], i) =>
    place(lump(detail, 0.07, variant * 5 + i), [x, y, z], [0, i * 1.3, 0], [r, r * 0.86, r]),
  );

  return join([trunk(1.5, 0.27), paint(join(crown), LEAF_LOW, LEAF_TOP, 1.15)]);
};

/** Conifer about 3.6 tall: four drooping skirts. */
export const pine = () => {
  const skirts: THREE.BufferGeometry[] = [];

  for (let k = 0; k < 4; k += 1) {
    const r = 1.12 - k * 0.23;
    const g = new THREE.ConeGeometry(r, 1.25 - k * 0.1, 11, 2);
    const pos = g.getAttribute("position");

    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const edge = Math.hypot(x, z) / r;
      pos.setY(i, pos.getY(i) - edge * edge * (0.1 + 0.1 * Math.sin(Math.atan2(z, x) * 5 + k)));
    }

    g.computeVertexNormals();
    skirts.push(paint(place(g, [0, 1.25 + k * 0.68, 0], [0, k, 0]), 0x1d_5a_3c, 0x6d_b8_58, 1.3));
  }

  return join([trunk(1.1, 0.22), ...skirts]);
};

export const starBush = () =>
  whorl(
    [
      { arch: 0.24, long: 0.95, n: 9, tilt: 0.12, wide: 0.17, y: 0.05 },
      { arch: 0.2, long: 0.85, n: 8, tilt: 0.55, wide: 0.17, y: 0.1 },
      { arch: 0.12, long: 0.7, n: 6, tilt: 1, wide: 0.15, y: 0.12 },
    ],
    0x2f_7a_30,
    0xb9_e6_4f,
    3,
  );

export const reeds = () =>
  whorl(
    [
      { arch: 0.1, long: 1.25, n: 5, tilt: 1.35, wide: 0.05, y: 0 },
      { arch: 0.2, long: 0.95, n: 6, tilt: 1.1, wide: 0.05, y: 0 },
    ],
    0x4b_7c_34,
    0xc8_d8_5c,
    11,
  );

export const tuft = () =>
  whorl(
    [
      { arch: 0.05, long: 0.36, n: 4, tilt: 1.15, wide: 0.045, y: 0 },
      { arch: 0.05, long: 0.28, n: 4, tilt: 0.75, wide: 0.045, y: 0 },
    ],
    0x3f_92_33,
    0xc4_ea_5a,
    17,
  );

/** One plump blade curling over the grass's edge, out along +x. */
export const fringe = () => {
  const g = leaf(0.34, 0.12, 0.02);
  place(g, [-0.08, 0, 0], [0, 0, -0.35]);

  return paint(g, 0x4f_a3_34, 0x9a_d8_48);
};

export const hedgeBlock = (detail: number) =>
  join(
    [
      [0, 0.55, 0, 1, 0.62, 1],
      [0.5, 0.9, 0.42, 0.5, 0.42, 0.5],
      [-0.5, 0.92, -0.4, 0.52, 0.42, 0.52],
      [-0.42, 0.88, 0.5, 0.46, 0.4, 0.46],
      [0.48, 0.86, -0.48, 0.46, 0.4, 0.46],
    ].map(([x = 0, y = 0, z = 0, a = 1, b = 1, c = 1], i) =>
      paint(
        place(
          lump(i === 0 ? detail : detail - 1, 0.05, i + 40),
          [x, y, z],
          [0, i, 0],
          [a * 1.08, b, c * 1.08],
        ),
        i === 0 ? 0x2b_6d_30 : 0x4a_96_38,
        i === 0 ? 0x5a_a6_3c : 0xa6_dc_4e,
      ),
    ),
  );

export const boulder = () =>
  paint(
    place(softBox(4, 3.4), [0, 0.32, 0], [0.12, 0.3, -0.08], [1.15, 0.8, 0.95]),
    0x7a_70_66,
    0xc2_bb_ac,
  );

export const pebble = () =>
  paint(place(lump(1, 0.1, 3), [0, 0.05, 0], [0, 0, 0], [0.16, 0.1, 0.13]), 0x9a_8a_76, 0xd8_cc_b6);

export const flower = () => {
  const parts: THREE.BufferGeometry[] = [];

  for (const [fx, fz, h] of [
    [0, 0, 0.42],
    [0.22, 0.12, 0.3],
    [-0.16, 0.2, 0.34],
  ] as const) {
    parts.push(
      paint(
        place(new THREE.CylinderGeometry(0.014, 0.02, h, 4, 1, true), [fx, h / 2, fz]),
        0x4a_96_38,
      ),
    );

    for (let k = 0; k < 5; k += 1) {
      const a = (k / 5) * TAU;
      parts.push(
        paint(
          place(
            new THREE.IcosahedronGeometry(1, 0),
            [fx + Math.cos(a) * 0.07, h, fz + Math.sin(a) * 0.07],
            [0, -a, 0],
            [0.065, 0.025, 0.045],
          ),
          0xff_ff_ff,
        ),
      );
    }

    parts.push(
      paint(
        place(
          new THREE.IcosahedronGeometry(1, 0),
          [fx, h + 0.02, fz],
          [0, 0, 0],
          [0.04, 0.03, 0.04],
        ),
        0xff_c8_3c,
      ),
    );
  }

  return join(parts);
};

export const mushroom = () =>
  join(
    [
      [0, 0, 1],
      [0.28, 0.16, 0.6],
    ].flatMap(([x = 0, z = 0, s = 1]) => [
      paint(
        place(new THREE.CylinderGeometry(0.07 * s, 0.1 * s, 0.3 * s, 8), [x, 0.15 * s, z]),
        0xf0_e2_c4,
      ),
      paint(
        place(
          new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2),
          [x, 0.27 * s, z],
          [0, 0, 0],
          [0.24 * s, 0.2 * s, 0.24 * s],
        ),
        0xc2_3a_2a,
        0xf0_5c_3c,
      ),
      ...[0, 1, 2, 3].map((k) =>
        paint(
          place(
            new THREE.IcosahedronGeometry(1, 0),
            [
              x + Math.cos(k * 1.7) * 0.13 * s,
              (0.27 + 0.165) * s,
              z + Math.sin(k * 1.7) * 0.13 * s,
            ],
            [0, 0, 0],
            [0.035 * s, 0.02 * s, 0.035 * s],
          ),
          0xff_f4_dc,
        ),
      ),
    ]),
  );

/** Log end-grain toward ±x, one long, one thick. */
export const log = () =>
  join([
    paint(
      place(new THREE.CylinderGeometry(0.5, 0.5, 1, 9, 1, true), [0, 0, 0], [0, 0, Math.PI / 2]),
      0x6e_45_2a,
      0xa8_72_44,
    ),
    paint(place(new THREE.CircleGeometry(0.5, 9), [0.5, 0, 0], [0, Math.PI / 2, 0]), 0xe0_b8_7c),
    paint(place(new THREE.CircleGeometry(0.5, 9), [-0.5, 0, 0], [0, -Math.PI / 2, 0]), 0xe0_b8_7c),
  ]);

export const lilyPad = () => {
  const pad = new THREE.CircleGeometry(0.42, 14, 0.25, TAU - 0.5);
  place(pad, [0, 0, 0], [-Math.PI / 2, 0, 0]);

  return paint(pad, 0x5a_b0_46);
};
