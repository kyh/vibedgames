import * as THREE from "three";

import type { SheepBreed, WolfBreed } from "../shared/breeds.ts";
import { BELLY, PAINT as P } from "./palette.ts";
import type { Fur } from "./palette.ts";
import { ball, block, cone, drum, part, ring, smoothed } from "./shapes.ts";

type Parts = THREE.BufferGeometry[];

type Spot = readonly [number, number, number];

const HALF = Math.PI / 2;

const BRASS = "#eeb04a";
const LEATHER = "#a9643f";
const LEATHER_DARK = "#7b4436";
const STRAW = "#f3cd6d";
const STRAW_DARK = "#d6a245";
const HORN = "#f6dfb4";
const HORN_DARK = "#d3a878";

interface Fleece {
  fleece: string;
  crease: string;
  skin: string;
  /** Half its width, height and depth. */
  build: Spot;
  ears: Spot;
}

/** What each breed of sheep is made of under its gear. */
export const FLEECES: Record<SheepBreed, Fleece> = {
  gardener: {
    build: [0.72, 0.68, 0.68],
    crease: "#d9c5dc",
    ears: [0.56, 1.3, 0.12],
    fleece: "#fffaf0",
    skin: "#ffdcb4",
  },
  mason: {
    build: [0.8, 0.66, 0.72],
    crease: "#cdb39f",
    ears: [0.6, 1.06, 0.16],
    fleece: "#fbe7c4",
    skin: "#f9cfa4",
  },
  tinker: {
    build: [0.71, 0.69, 0.68],
    crease: "#b98a76",
    ears: [0.58, 1.12, 0.14],
    fleece: "#ecc79c",
    skin: "#ffe0bd",
  },
  trickster: {
    build: [0.68, 0.7, 0.66],
    crease: "#8f84b8",
    ears: [0.55, 1.2, 0.12],
    fleece: "#cfc7ec",
    skin: "#ffdccb",
  },
};

interface Build {
  wide: number;
  deep: number;
  ear: readonly [long: number, wide: number, lean: number];
  arm: number;
  tail: number;
}

/** How each breed of wolf is built under its gear. */
export const BUILDS: Record<WolfBreed, Build> = {
  brute: { arm: 1.28, deep: 0.98, ear: [0.72, 0.9, -0.42], tail: 0.86, wide: 1.09 },
  packmaster: { arm: 1, deep: 0.94, ear: [1, 1, -0.3], tail: 1.16, wide: 1 },
  stalker: { arm: 0.9, deep: 0.86, ear: [1.34, 0.86, -0.18], tail: 1, wide: 0.86 },
};

/** Where gear made for a whole fleece sits on a shorn head. */
export const SHORN_AT: Spot = [0, -0.17, -0.09];

const girth = (k: number) => 0.17 - k * 0.1;

const horn = (side: number) => {
  const bands = 11;

  const spots = Array.from({ length: 22 }, (_, i) => {
    const k = i / 21;
    const a = 1.9 - k * 4.2;
    const r = 0.35 - k * 0.13;
    const out = 0.42 + Math.sin(Math.min(1, k * 1.7) * HALF) * 0.44;

    return new THREE.Vector3(side * out, 1.34 + Math.sin(a) * r, -0.08 - Math.cos(a) * r);
  });

  const line = new THREE.CatmullRomCurve3(spots);

  return [
    ...Array.from({ length: bands }, (_, i) => {
      const slice = new THREE.CatmullRomCurve3(
        Array.from({ length: 5 }, (__, n) => line.getPoint((i + n / 4) / bands)),
      );

      const g = new THREE.TubeGeometry(slice, 4, 1, 12);
      const spot = g.getAttribute("position");
      const out = g.getAttribute("normal");

      for (let v = 0; v < spot.count; v += 1) {
        const along = Math.floor(v / 13) / 4;
        const swell = 1 + Math.sin(along * Math.PI) * 0.09;
        const slim = 1 - girth((i + along) / bands) * swell;
        spot.setXYZ(
          v,
          spot.getX(v) - out.getX(v) * slim,
          spot.getY(v) - out.getY(v) * slim,
          spot.getZ(v) - out.getZ(v) * slim,
        );
      }

      return part(g, i % 2 ? HORN : HORN_DARK, { wash: 0.4 });
    }),
    part(ball(girth(1), 10), HORN_DARK, { at: line.getPoint(1).toArray(), wash: 0.4 }),
  ];
};

const mason = (color: string) => [
  ...horn(1),
  ...horn(-1),
  part(ball(0.4, 18), color, { at: [0, 1.52, 0], scale: [1, 0.62, 1], turn: [-0.2, 0, 0] }),
  part(ring(0.385, 0.05), P.petal, { at: [0, 1.51, 0.02], turn: [HALF - 0.2, 0, 0], wash: 0.3 }),
  part(ball(0.32, 14), color, { at: [0, 1.53, 0.36], scale: [1, 0.18, 0.75], turn: [0.1, 0, 0] }),
  part(ball(0.07, 8), P.petal, { at: [0, 1.78, -0.05], wash: 0 }),
];

const daisy = (x: number, y: number, z: number, s: number) => {
  const petals = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2;

    return part(ball(0.1 * s, 8), P.petal, {
      at: [Math.cos(a) * 0.13 * s, Math.sin(a) * 0.13 * s, 0],
      scale: [1, 1, 0.45],
      wash: 0,
    });
  });

  return [...petals, part(ball(0.085 * s, 9), BRASS, { at: [0, 0, 0.03], wash: 0 })].map((g) =>
    g.rotateX(-0.75).rotateY(0.45).translate(x, y, z),
  );
};

const gardener = (color: string) => {
  const hat = [
    part(drum(0.83, 0.88, 0.06, 26), STRAW, { wash: 0.4, wobble: 0.035 }),
    ...[0.78, 0.62].map((r, i) =>
      part(ring(r, 0.03), i ? STRAW_DARK : STRAW, {
        at: [0, 0.04, 0],
        turn: [HALF, 0, 0],
        wash: 0,
      }),
    ),
    part(ball(0.45, 18), STRAW, { at: [0, 0.05, 0], scale: [1, 0.8, 1], wash: 0.7 }),
    part(ring(0.45, 0.075), color, { at: [0, 0.1, 0], turn: [HALF, 0, 0], wash: 0.5 }),
    ...daisy(0.3, 0.26, 0.4, 1.15),
    ...[0.25, 1.1].map((a) =>
      part(ball(0.11, 8), P.leaf, {
        at: [0.3 + Math.cos(a * 2) * 0.2, 0.17, 0.42],
        scale: [1.5, 0.4, 0.8],
        turn: [0, a, 0.2],
        wash: 0.4,
      }),
    ),
  ];

  return hat.map((g) => g.rotateX(-0.3).rotateZ(-0.08).translate(0, 1.6, -0.12));
};

const lens = (side: number) => [
  part(ring(0.165, 0.05), BRASS, { at: [side * 0.2, 0, 0], wash: 0.6 }),
  part(ball(0.155, 14), "#4fd0d6", { at: [side * 0.2, 0, -0.01], scale: [1, 1, 0.42], wash: 0.9 }),
  part(ball(0.045, 8), "#f4ffff", { at: [side * 0.2 - 0.05, 0.06, 0.055], wash: 0 }),
];

const cog = (r: number, teeth: number) => [
  part(drum(r, r, 0.1, 18), BRASS, { turn: [HALF, 0, 0], wash: 0.4 }),
  part(drum(r * 0.42, r * 0.42, 0.13, 12), LEATHER_DARK, { turn: [HALF, 0, 0], wash: 0 }),
  ...Array.from({ length: teeth }, (_, i) => {
    const a = (i / teeth) * Math.PI * 2;

    return part(block(0.1, 0.1, 0.1, 0.02), BRASS, {
      at: [Math.cos(a) * (r + 0.03), Math.sin(a) * (r + 0.03), 0],
      turn: [0, 0, a],
      wash: 0.4,
    });
  }),
];

const tinker = (color: string) => [
  part(new THREE.SphereGeometry(0.67, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), color, {
    at: [0, 1.03, -0.02],
    scale: [1.02, 1.02, 0.98],
    turn: [-0.42, 0, 0],
    wash: 0.6,
  }),
  part(new THREE.TorusGeometry(0.65, 0.06, 8, 28), LEATHER_DARK, {
    at: [0, 1.19, 0.05],
    scale: [1.02, 0.98, 1],
    turn: [HALF - 0.42, 0, 0],
    wash: 0.4,
  }),
  ...[-0.24, 0.24].map((x) =>
    part(new THREE.TorusGeometry(0.665, 0.035, 6, 20, 2.3).rotateY(HALF), LEATHER, {
      at: [x, 1.03 - Math.abs(x) * 0.12, -0.02],
      turn: [-1.62, 0, 0],
      wash: 0.3,
    }),
  ),
  ...[lens(1), lens(-1)].flat().map((g) => g.rotateX(-0.6).translate(0, 1.48, 0.6)),
  part(block(0.1, 0.06, 0.06, 0.02), BRASS, { at: [0, 1.48, 0.61], wash: 0 }),
  part(drum(0.27, 0.29, 0.62, 14), "#d9764a", { at: [0, 0.98, -0.82], wobble: 0.01 }),
  part(ball(0.27, 14), "#d9764a", { at: [0, 1.29, -0.82], scale: [1, 0.5, 1] }),
  part(ring(0.29, 0.04), color, { at: [0, 1.14, -0.82], turn: [HALF, 0, 0], wash: 0.3 }),
  part(ring(0.3, 0.04), color, { at: [0, 0.84, -0.82], turn: [HALF, 0, 0], wash: 0.3 }),
  part(drum(0.07, 0.07, 0.34, 9), BRASS, { at: [0.13, 1.48, -0.86] }),
  part(drum(0.12, 0.08, 0.1, 9), BRASS, { at: [0.13, 1.66, -0.86], wash: 0.3 }),
  ...cog(0.17, 8).map((g) => g.rotateY(Math.PI).translate(0, 1, -1.12)),
];

const trickster = (color: string) => {
  const tip = Array.from({ length: 6 }, (_, i) => {
    const k = i / 5;

    return part(ball(0.33 - k * 0.2, 12), color, {
      at: [Math.sin(k * 2.2) * 0.26, 1.58 + Math.sin(k * 2.3) * 0.24, -0.24 - k * 0.62],
      wash: 0.35,
    });
  });

  return [
    part(new THREE.SphereGeometry(0.66, 26, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), color, {
      at: [0, 1.03, -0.05],
      scale: [1.03, 1, 1],
      turn: [-0.75, 0, 0],
      wash: 0.5,
    }),
    part(new THREE.TorusGeometry(0.62, 0.075, 8, 28), P.petal, {
      at: [0, 1.06, 0.02],
      scale: [1.03, 1, 1],
      turn: [HALF - 0.75, 0, 0],
      wash: 0.25,
    }),
    ...tip,
    part(ball(0.12, 10), BRASS, { at: [0.22, 1.72, -0.96], wash: 0.6 }),
  ];
};

/** What each breed of sheep wears, in its player's colour. */
export const SHEEP_GEAR: Record<SheepBreed, (color: string) => Parts> = {
  gardener,
  mason,
  tinker,
  trickster,
};

const onPear = ({ deep, wide }: Build, d: THREE.Vector3, out: number) => {
  const slim = out * (1 - d.y * out * 0.16);

  return new THREE.Vector3(d.x * slim * wide, 1.14 + d.y * out, d.z * slim * deep);
};

const cord = (build: Build, out: number, thick: number, way: (turn: number) => THREE.Vector3) => {
  const loop = Array.from({ length: 40 }, (_, i) =>
    onPear(build, way((i / 40) * Math.PI * 2).normalize(), out),
  );

  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop, true), 56, thick, 8, true);
};

const stud = (at: THREE.Vector3, out: THREE.Vector3, size: number) => {
  const g = new THREE.ConeGeometry(0.1 * size, 0.27 * size, 8);
  g.translate(0, 0.08 * size, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out));

  return part(g, HORN, { at: [at.x, at.y, at.z], wash: 0.3 });
};

const brute = ({ dark, fur }: Fur) => [
  ...Array.from({ length: 6 }, (_, i) => {
    const a = -0.5 + i * 0.32;

    return part(cone(0.2 - Math.abs(i - 2) * 0.015, 0.62 - Math.abs(i - 2) * 0.07, 9), dark, {
      at: [0, 1.14 + Math.cos(a) * 1.12, -Math.sin(a) * 1.02],
      scale: [0.8, 1, 1.1],
      turn: [-a - 0.2, 0, 0],
      wash: 0.5,
    });
  }),
  part(
    cord(
      BUILDS.brute,
      1.03,
      0.125,
      (a) => new THREE.Vector3(Math.sin(a), Math.cos(a) * -0.17, Math.cos(a)),
    ),
    LEATHER_DARK,
    { wash: 0.5 },
  ),
  ...Array.from({ length: 11 }, (_, i) => {
    const a = Math.PI + (i - 5) * 0.47;
    const out = new THREE.Vector3(Math.sin(a), Math.cos(a) * -0.17, Math.cos(a)).normalize();

    return stud(onPear(BUILDS.brute, out, 1.12), out, 1.15);
  }),
  ...[1, -1].flatMap((side) => [
    ...[0, 1, 2].map((i) =>
      part(cone(0.15, 0.5 - i * 0.04, 8), i % 2 ? fur : dark, {
        at: [side * (0.17 + (i % 2) * 0.05), 2.16 - i * 0.07, 0.32 - i * 0.3],
        scale: [0.85, 1, 1],
        turn: [0.25 - i * 0.3, 0, side * -0.55],
        wash: 0.5,
      }),
    ),
    part(cone(0.07, 0.26, 8), P.petal, {
      at: [side * 0.3, 1, 1.1],
      turn: [0.12, 0, side * -0.14],
      wash: 0.2,
    }),
  ]),
];

/** The studded cuffs a brute wears, on an arm `size` times the ordinary. */
export const cuff = (size: number) => [
  part(ring(0.235 * size, 0.075 * size), LEATHER_DARK, {
    at: [0.03 * size, -0.11 * size, 0.04],
    turn: [HALF + 0.3, 0, 0],
    wash: 0.4,
  }),
  ...[-0.9, 0, 0.9, 1.8].map((a) => {
    const out = new THREE.Vector3(Math.cos(a), -0.1, Math.sin(a)).normalize();

    return stud(
      out
        .clone()
        .multiplyScalar(0.29 * size)
        .add(new THREE.Vector3(0.03 * size, -0.11 * size, 0.04)),
      out,
      0.8,
    );
  }),
];

const HOOD_LEAN = -0.92;
const HOOD_REACH = Math.PI * 0.47;

const hoodWay = (turn: number, down: number) =>
  new THREE.Vector3(
    Math.sin(turn) * Math.sin(down),
    Math.cos(down),
    Math.cos(turn) * Math.sin(down),
  ).applyAxisAngle(new THREE.Vector3(1, 0, 0), HOOD_LEAN);

const HOOD_PEAK = new THREE.Vector3(0, 0.74, -0.68).normalize();

const cloth = (d: THREE.Vector3, out = 1.075) => {
  const pull = Math.max(0, d.dot(HOOD_PEAK)) ** 18;

  return onPear(BUILDS.stalker, d, out + pull * 0.34).add(
    new THREE.Vector3(0, pull * 0.16, pull * -0.36),
  );
};

const hood = () => {
  const g = new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, HOOD_REACH);
  g.rotateX(HOOD_LEAN);
  const spot = g.getAttribute("position");
  const d = new THREE.Vector3();

  for (let i = 0; i < spot.count; i += 1) {
    const at = cloth(d.fromBufferAttribute(spot, i).normalize());
    spot.setXYZ(i, at.x, at.y, at.z);
  }

  return smoothed(g);
};

const seam = (ways: THREE.Vector3[], thick: number, color: string) =>
  part(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(ways.map((w) => cloth(w, 1.09))),
      30,
      thick,
      6,
    ),
    color,
    { wash: 0.3 },
  );

const stalker = ({ belt }: Fur) => [
  part(hood(), belt, { wash: 0.7 }),
  part(
    cord(BUILDS.stalker, 1.06, 0.1, (a) => hoodWay(a, HOOD_REACH)),
    belt,
    { wash: 0.4 },
  ),
  part(
    cord(BUILDS.stalker, 1.055, 0.055, (a) => hoodWay(a, HOOD_REACH * 0.84)),
    P.petal,
    { wash: 0.2 },
  ),
  ...[0, Math.PI].map((turn) =>
    seam(
      Array.from({ length: 12 }, (_, i) => hoodWay(turn, HOOD_REACH * ((i / 11) * 0.84))),
      0.045,
      P.petal,
    ),
  ),
  part(ball(0.15, 12), P.petal, {
    at: cloth(HOOD_PEAK, 1.12).toArray(),
    wash: 0.4,
  }),
  ...[0.24, -0.04, -0.3].map((y, i) =>
    seam(
      Array.from({ length: 12 }, (_, k) => {
        const turn = Math.PI + (k / 11 - 0.5) * (2.1 - i * 0.2);

        return new THREE.Vector3(
          Math.sin(turn),
          y - Math.sin((k / 11) * Math.PI) * 0.14,
          Math.cos(turn),
        ).normalize();
      }),
      0.05,
      belt,
    ),
  ),
  ...[0.12, 0.05].map((thick, i) =>
    seam(
      Array.from({ length: 14 }, (_, k) => {
        const turn = Math.PI + (k / 13 - 0.5) * 3.7;

        return new THREE.Vector3(Math.sin(turn), -0.52 - i * 0.12, Math.cos(turn)).normalize();
      }),
      thick,
      i ? P.petal : belt,
    ),
  ),
  part(drum(0.07, 0.07, 0.09, 12), BRASS, { at: [0, 0.68, 0.84], turn: [HALF, 0, 0], wash: 0.3 }),
];

const lock = (down: number, turn: number, size: number, color: string) => {
  const g = ball(1, 10);
  const spot = g.getAttribute("position");

  for (let i = 0; i < spot.count; i += 1) {
    const k = (spot.getY(i) + 1) / 2;
    const slim = 1 - 0.92 * k ** 1.5;
    spot.setXYZ(i, spot.getX(i) * slim * 0.27, spot.getY(i) * 0.44, spot.getZ(i) * slim * 0.17);
  }

  g.translate(0, 0.22, 0).scale(size, size, size);

  const out = new THREE.Vector3(
    Math.sin(down) * Math.sin(turn),
    Math.cos(down),
    Math.sin(down) * Math.cos(turn),
  );

  const along = new THREE.Vector3(
    Math.cos(down) * Math.sin(turn),
    -Math.sin(down),
    Math.cos(down) * Math.cos(turn),
  )
    .addScaledVector(out, 0.42)
    .normalize();

  const side = new THREE.Vector3().crossVectors(along, out).normalize();
  g.applyMatrix4(
    new THREE.Matrix4().makeBasis(side, along, new THREE.Vector3().crossVectors(side, along)),
  );
  const at = onPear(BUILDS.packmaster, out, 0.99);

  return part(smoothed(g), color, { at: [at.x, at.y, at.z], wash: 0.8 });
};

const MANE = [
  [1.12, 14, 1.2, 0.92],
  [0.86, 13, 1.12, 1],
  [0.58, 10, 1.05, 0.95],
  [0.3, 6, 1, 0.85],
] as const;

const packmaster = ({ belt, dark, fur }: Fur) => {
  const mane = MANE.flatMap(([down, many, from, size], row) =>
    Array.from({ length: many }, (_, i) => {
      const turn = from + (i / (many - 1)) * (Math.PI * 2 - from * 2);
      const big = size * (0.94 + ((i * 7 + row * 3) % 5) * 0.035);

      return lock(down + ((i * 5 + row) % 3) * 0.04, turn, big, row % 2 ? fur : dark);
    }),
  );

  const curl = Array.from({ length: 9 }, (_, i) => {
    const k = i / 8;
    const a = 0.5 + k * 2.5;

    return part(ball(0.075 + k * 0.1, 10), i === 8 ? BRASS : HORN, {
      at: [0.5 - Math.cos(a) * 0.3, 0.66 - Math.sin(a) * 0.26, 0.82 + k * 0.12],
      wash: 0.5,
    });
  });

  return [
    ...mane,
    part(
      cord(
        BUILDS.packmaster,
        1.05,
        0.06,
        (a) => new THREE.Vector3(Math.sin(a), Math.sin(a) * -0.26 - 0.42, Math.cos(a)),
      ),
      LEATHER_DARK,
      { wash: 0.3 },
    ),
    ...curl,
    part(ball(0.16, 12), belt, {
      at: [-0.46, 2.14, -0.14],
      scale: [0.5, 2.3, 0.28],
      turn: [-0.5, 0.2, 0.55],
      wash: 0.6,
    }),
    part(ball(0.1, 10), BELLY, {
      at: [-0.62, 2.38, -0.26],
      scale: [0.5, 1.5, 0.3],
      turn: [-0.5, 0.2, 0.55],
      wash: 0,
    }),
  ];
};

/** What each breed of wolf wears. */
export const WOLF_GEAR: Record<WolfBreed, (fur: Fur) => Parts> = { brute, packmaster, stalker };
