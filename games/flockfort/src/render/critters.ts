import * as THREE from "three";

import type { SheepBreed, WolfBreed } from "../shared/breeds.ts";
import { BUILDS, FLEECES, SHEEP_GEAR, SHORN_AT, WOLF_GEAR, cuff } from "./gear.ts";
import { BELLY, FURS, PAINT as P } from "./palette.ts";
import { ball, cone, drum, part, ring, smoothed, weld } from "./shapes.ts";

const CURLS = 52;

const curls = Array.from({ length: CURLS }, (_, i) => {
  const y = 1 - ((i + 0.5) / CURLS) * 2;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.39996;

  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
});

const FACE_AT = new THREE.Vector3(0, 0.24, 0.97).normalize();

const fleece = (
  [rx, ry, rz]: readonly [number, number, number],
  curl: number,
  open: boolean,
  [wool, crease]: readonly [string, string],
) => {
  const light = new THREE.Color(wool);
  const deep = new THREE.Color(crease);
  const g = smoothed(new THREE.IcosahedronGeometry(1, 17));
  const spot = g.getAttribute("position");
  const colors = new Float32Array(spot.count * 3);
  const d = new THREE.Vector3();
  const c = new THREE.Color();

  for (let i = 0; i < spot.count; i += 1) {
    d.set(spot.getX(i), spot.getY(i), spot.getZ(i)).normalize();
    let near = 9;

    for (const at of curls) {
      near = Math.min(near, d.distanceTo(at));
    }

    const lump = Math.sqrt(Math.max(0, 1 - (near / 0.34) ** 2));
    const bare = open ? THREE.MathUtils.smoothstep(d.dot(FACE_AT), 0.72, 0.86) : 0;
    const r = 1 + curl * (lump - 0.55) * (1 - bare) - bare * 0.16;
    spot.setXYZ(i, d.x * r * rx, d.y * r * ry, d.z * r * rz);
    c.copy(deep).lerp(light, THREE.MathUtils.smoothstep(lump, 0.12, 0.62));
    colors.set([c.r, c.g, c.b], i * 3);
  }

  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();

  return g.toNonIndexed();
};

const wool = (color: string, r: number, x: number, y: number, z: number) =>
  part(ball(r, 12), color, { at: [x, y, z], wash: 0.25 });

const HOOF = "#6b4658";

export interface Limb {
  geometry: THREE.BufferGeometry;
  at: readonly [number, number, number];
}

export interface Figure {
  body: THREE.BufferGeometry;
  /** What the ink line is drawn round, where the body has marks that need none. */
  line: THREE.BufferGeometry | null;
  ears: Limb;
  arms: Limb;
  feet: Limb;
  tail: Limb;
  flap: Limb | null;
  face: {
    at: readonly [number, number, number];
    size: readonly [number, number, number];
    tilt: number;
  };
  snout: Limb | null;
  tall: number;
}

const ribbon = (color: string) => [
  part(ring(0.35, 0.1), color, {
    at: [0, 0.3, -0.66],
    turn: [Math.PI / 2 - 0.75, 0, 0],
    wash: 0.5,
  }),
  ...[1, -1].map((side) =>
    part(ball(0.2, 12), color, {
      at: [side * 0.2, 0.42, -1.04],
      scale: [1.15, 0.8, 0.5],
      turn: [0.5, 0, side * 0.5],
      wash: 0.5,
    }),
  ),
  part(ball(0.1, 10), color, { at: [0, 0.4, -1.08], wash: 0.2 }),
];

const scarf = (color: string, y: number, r: number) => [
  part(ring(r, 0.115), color, { at: [0, y, 0.03], turn: [Math.PI / 2 - 0.12, 0, 0], wash: 0.8 }),
  part(ball(0.15, 10), color, { at: [0.34, y - 0.03, r * 0.84], scale: [1.1, 0.95, 0.8] }),
];

const scarfFlap = (color: string) => ({
  at: [0.36, 0.45, 0.58] as const,
  geometry: weld([
    part(drum(0.07, 0.13, 0.36, 8), color, { at: [0.02, -0.16, 0], scale: [1, 1, 0.45] }),
    part(drum(0.135, 0.14, 0.06, 8), P.petal, { at: [0.02, -0.28, 0], scale: [1, 1, 0.5] }),
  ]),
});

const bow = (color: string) =>
  weld([
    part(ball(0.12, 10), color, { at: [0, 0, 0.02], scale: [1, 0.95, 0.8] }),
    ...[-1, 1].flatMap((side) => [
      part(ball(0.2, 12), color, {
        at: [side * 0.24, 0.07, 0],
        scale: [1.15, 0.72, 0.5],
        turn: [0, 0, side * 0.35],
      }),
      part(drum(0.05, 0.12, 0.34, 8), color, {
        at: [side * 0.12, -0.2, 0],
        scale: [1, 1, 0.45],
        turn: [0, 0, side * 0.35],
      }),
    ]),
  ])
    .rotateX(0.35)
    .translate(0, 1.12, -0.84);

const curlsOnTop = (color: string) => [
  wool(color, 0.2, 0, 1.56, 0.3),
  wool(color, 0.16, 0.2, 1.5, 0.34),
  wool(color, 0.16, -0.2, 1.51, 0.33),
  wool(color, 0.13, 0.03, 1.45, 0.5),
];

const leg = (long: number, wide: number) =>
  weld([
    part(drum(wide * 0.9, wide, long * 0.6, 12), HOOF, { at: [0, long * 0.42, 0.03], wash: 0.3 }),
    part(ball(wide * 0.9, 12), HOOF, { at: [0, long * 0.72, 0.03], wash: 0.3 }),
  ]);

/** A sheep in its fleece: one round woolly body with a face in it, and its breed's gear. */
export const sheepFigure = (color: string, breed: SheepBreed) => {
  const { build, crease, ears, fleece: tone, skin } = FLEECES[breed];

  const wear = () => [
    ...(breed === "gardener" || breed === "trickster" ? curlsOnTop(tone) : []),
    ...scarf(color, 0.47, 0.55),
    ...(breed === "tinker" ? [] : [bow(color)]),
    ...SHEEP_GEAR[breed](color),
  ];

  const figure: Figure = {
    arms: {
      at: [0.6, 0.6, 0.34],
      geometry: weld([
        part(ball(0.15, 10), skin, { at: [0, 0, 0], scale: [1, 1.2, 1] }),
        part(ball(0.125, 10), HOOF, { at: [0.02, -0.14, 0.04], scale: [1, 0.8, 1] }),
      ]),
    },
    body: weld([
      fleece(build, 0.17, true, [tone, crease]).translate(0, 0.9, 0),
      part(ball(0.52, 20), skin, { at: [0, 1, 0.23], scale: [1.06, 0.92, 0.92], wash: 0.35 }),
      ...wear(),
    ]),
    line: weld([fleece(build, 0.17, false, [tone, crease]).translate(0, 0.9, 0), ...wear()]),
    ears: {
      at: ears,
      geometry: weld([
        part(ball(0.22, 12), skin, {
          at: [0.2, -0.04, 0],
          scale: [1.25, 0.52, 0.72],
          turn: [0, 0, -0.3],
        }),
        part(ball(0.15, 12), "#ff9f9c", {
          at: [0.22, -0.045, 0.09],
          scale: [1.2, 0.42, 0.5],
          turn: [0, 0, -0.3],
          wash: 0,
        }),
      ]),
    },
    face: { at: [0, 1, 0.23], size: [0.565, 0.492, 0.492], tilt: -0.1 },
    feet: {
      at: [0.27, 0.14, 0.05],
      geometry: weld([
        part(ball(0.22, 12), HOOF, { at: [0, 0, 0.1], scale: [1, 0.8, 1.3] }),
        leg(0.42, 0.15),
      ]),
    },
    flap: scarfFlap(color),
    snout: null,
    tail: { at: [0, 0.74, -0.66], geometry: wool(tone, 0.2, 0, 0, -0.06) },
    tall: 1.72,
  };

  return figure;
};

/** The same sheep once caught: shorn to the skin, but for the curl on top and what it wears. */
export const shornFigure = (color: string, breed: SheepBreed) => {
  const woolly = sheepFigure(color, breed);
  const { ears, fleece: tone, skin } = FLEECES[breed];
  const [dx, dy, dz] = SHORN_AT;

  const shorn: Figure = {
    ...woolly,
    arms: { ...woolly.arms, at: [0.46, 0.54, 0.24] },
    body: weld([
      part(ball(0.56, 22), skin, { at: [0, 0.68, 0], scale: [1, 1.06, 0.96], wash: 0.5 }),
      part(ball(0.52, 20), skin, { at: [0, 0.8, 0.12], scale: [0.98, 0.86, 0.9], wash: 0 }),
      ...(breed === "trickster"
        ? [0, 0.15, -0.15].map((x) => wool(tone, x ? 0.1 : 0.13, x, x ? 1.12 : 1.15, 0.44))
        : []),
      ...Array.from({ length: 11 }, (_, i) => {
        const a = Math.PI * (0.62 + (i / 10) * 0.76);

        return wool(
          tone,
          0.13 + (i % 2) * 0.03,
          Math.sin(a) * 0.52,
          0.52 + (i % 2) * 0.05,
          Math.cos(a) * 0.5,
        );
      }),
      wool(tone, 0.12, 0.3, 0.86, -0.42),
      wool(tone, 0.1, -0.34, 0.92, -0.36),
      ...scarf(color, 0.36, 0.5),
      ...SHEEP_GEAR[breed](color).map((g) => g.scale(0.92, 0.92, 0.92).translate(dx, dy, dz)),
    ]),
    ears: { ...woolly.ears, at: [ears[0] - 0.11, ears[1] - 0.25, ears[2] - 0.07] },
    feet: {
      ...woolly.feet,
      geometry: weld([
        woolly.feet.geometry,
        ...[-0.13, 0, 0.13].map((x, i) => wool(tone, 0.1, x, 0.24, i === 1 ? 0.15 : 0.08)),
      ]),
    },
    face: { at: [0, 0.8, 0.12], size: [0.53, 0.465, 0.485], tilt: -0.1 },
    flap: null,
    line: null,
    tail: { at: [0, 0.5, -0.52], geometry: wool(tone, 0.13, 0, 0, 0) },
    tall: 1.4,
  };

  return shorn;
};

const squat = (g: THREE.BufferGeometry, amount: number) => {
  const spot = g.getAttribute("position");

  for (let i = 0; i < spot.count; i += 1) {
    const k = 1 - spot.getY(i) * amount;
    spot.setX(i, spot.getX(i) * k);
    spot.setZ(i, spot.getZ(i) * k);
  }

  g.computeVertexNormals();

  return g;
};

const jumper = (color: string) => {
  const parts = [];
  const bands = 5;

  for (let i = 0; i < bands; i += 1) {
    const from = Math.PI * (0.55 + i * 0.066);

    const g = squat(
      new THREE.SphereGeometry(1.035, 28, 3, 0, Math.PI * 2, from, Math.PI * 0.068),
      0.16,
    );

    parts.push(
      part(g, i % 2 ? P.petal : color, { at: [0, 1.12, 0], scale: [0.98, 1, 0.94], wash: 0.25 }),
    );
  }

  parts.push(
    part(ring(1, 0.085), color, {
      at: [0, 0.98, 0],
      scale: [1, 0.95, 1],
      turn: [Math.PI / 2, 0, 0],
      wash: 0.7,
    }),
    part(ring(0.78, 0.085), color, {
      at: [0, 0.28, 0],
      scale: [1, 0.95, 1],
      turn: [Math.PI / 2, 0, 0],
      wash: 0.7,
    }),
  );

  return parts;
};

const spike = (x: number, y: number, z: number, lean: number, size: number, color: string) =>
  part(cone(0.2 * size, 0.5 * size, 8), color, {
    at: [x, y, z],
    scale: [1, 1, 0.7],
    turn: [0, 0, lean],
    wash: 0.4,
  });

const tuft = (dark: string) =>
  [
    [0, 2.16, 0.16, 0.2],
    [-0.16, 2.12, 0.1, -0.5],
    [0.15, 2.13, 0.06, 0.75],
  ].map(([x = 0, y = 0, z = 0, lean = 0]) =>
    part(ball(0.17, 12), dark, {
      at: [x, y, z],
      scale: [0.72, 1.35, 0.8],
      turn: [0.35, 0, -lean],
      wash: 0.4,
    }),
  );

const mantle = (dark: string) => {
  const spot: number[] = [];
  const rows = 26;
  const across = 10;

  const at = (row: number, col: number) => {
    const down = 0.16 + (row / rows) * 1.44;
    const tooth = 1 - (((row / rows) * 4.5 + 0.35) % 1);
    const half = (0.34 + tooth * 0.3) / Math.max(0.34, Math.sin(down));
    const a = Math.PI + ((col / across) * 2 - 1) * half;
    const flat = Math.sin(down) * 1.012;

    return [Math.sin(a) * flat, Math.cos(down) * 1.012, Math.cos(a) * flat];
  };

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < across; col += 1) {
      spot.push(
        ...at(row, col),
        ...at(row + 1, col),
        ...at(row, col + 1),
        ...at(row, col + 1),
        ...at(row + 1, col),
        ...at(row + 1, col + 1),
      );
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(spot, 3));

  return part(smoothed(squat(g, 0.16)), dark, {
    at: [0, 1.14, 0],
    scale: [0.98, 1, 0.92],
    wash: 0,
  });
};

/** A wolf: a great pear in a striped jumper, all snout, ears and tail, dressed as its breed. */
export const wolfFigure = (breed: WolfBreed, coat: number) => {
  const { belt: color, dark, fur } = FURS[coat % FURS.length] ?? FURS[0];
  const { arm, deep, ear, tail, wide } = BUILDS[breed];
  const [long, broad, lean] = ear;
  const fit = (g: THREE.BufferGeometry) => g.scale(wide / 0.98, 1, deep / 0.92);
  const sides = breed === "brute" ? [1, -1] : [];

  const figure: Figure = {
    arms: {
      at: [wide, 0.92, 0.32],
      geometry: weld([
        part(ball(0.25, 12), color, { at: [0, 0, 0], scale: [arm, 1.15 * arm, arm] }),
        part(ball(0.23, 12), fur, {
          at: [0.05 * arm, -0.24 * arm, 0.08],
          scale: [1.05 * arm, 0.9 * arm, 1.1 * arm],
        }),
        ...(breed === "brute" ? cuff(arm) : []),
      ]),
    },
    body: weld([
      part(squat(new THREE.SphereGeometry(1, 28, 20), 0.16), fur, {
        at: [0, 1.14, 0],
        scale: [wide, 1, deep],
        wash: 0.32,
      }),
      fit(mantle(dark)),
      ...jumper(color).map(fit),
      ...sides.flatMap((side) => [
        spike(side * (wide - 0.1), 1.36, 0.16, side * -2, 1.1, fur),
        spike(side * (wide - 0.04), 1.14, 0.14, side * -1.85, 0.9, dark),
      ]),
      ...(breed === "packmaster" ? tuft(dark) : []),
      ...WOLF_GEAR[breed]({ belt: color, dark, fur }),
    ]),
    ears: {
      at: [0.57 * wide, 1.92, -0.02],
      geometry: weld([
        part(cone(0.38, 0.8, 16), fur, {
          at: [0.08, 0.28 * long, 0],
          scale: [broad, long, 0.55],
          turn: [0, 0, lean],
        }),
        part(cone(0.24, 0.55, 16), "#ffb0a8", {
          at: [0.075, 0.23 * long, 0.1],
          scale: [broad, long, 0.5],
          turn: [0, 0, lean],
          wash: 0,
        }),
      ]),
    },
    face: { at: [0, 1.4, 0.02], size: [0.96 * wide, 0.86, 0.978 * deep], tilt: -0.1 },
    feet: {
      at: [0.45 * wide, 0.17, 0.12],
      geometry: weld([
        part(ball(0.32, 14), dark, { at: [0, 0, 0.12], scale: [arm, 0.66, 1.35] }),
        ...[-0.13, 0, 0.13].map((x) =>
          part(ball(0.06, 8), P.petal, { at: [x, -0.05, 0.51], scale: [0.9, 0.8, 1], wash: 0 }),
        ),
      ]),
    },
    flap: null,
    line: null,
    snout: {
      at: [0, 1.03, 0.935 * deep],
      geometry: weld([
        part(ball(0.34, 18), BELLY, { at: [0, 0, 0.02], scale: [1.25, 0.74, 0.8], wash: 0.3 }),
        part(ball(0.13, 12), P.ink, { at: [0, 0.2, 0.27], scale: [1.3, 0.85, 0.8], wash: 0 }),
        part(ball(0.04, 8), "#b9a4cc", {
          at: [-0.05, 0.26, 0.345],
          scale: [1.4, 0.8, 0.6],
          wash: 0,
        }),
      ]),
    },
    tail: {
      at: [0, 0.72, -0.91 * deep],
      geometry: weld([
        part(ball(0.24, 12), fur, { at: [0, 0.02, -0.12] }),
        part(ball(0.36, 14), fur, { at: [0, 0.18, -0.46], scale: [1, 1, 1.15] }),
        part(ball(0.4, 14), fur, { at: [0, 0.5, -0.78], scale: [1, 1.1, 1] }),
        ...(breed === "packmaster" ? ribbon(color) : []),
        part(ball(0.3, 14), BELLY, { at: [0, 0.86, -0.92], scale: [0.95, 1.1, 0.95] }),
        part(cone(0.2, 0.42, 10), BELLY, { at: [0, 1.16, -0.9], turn: [0.25, 0, 0], wash: 0.3 }),
      ]).scale(tail, tail, tail),
    },
    tall: 2.62,
  };

  return figure;
};

/** The grin on the snout while the mouth is shut. */
export const grin = () => {
  const parts = [];

  for (const side of [-1, 1]) {
    parts.push(
      part(new THREE.TorusGeometry(0.17, 0.022, 5, 12, Math.PI * 0.9), P.ink, {
        at: [side * 0.165, 0.02, 0.3],
        turn: [0.25, side * 0.42, Math.PI * (side > 0 ? 1.02 : 1.08)],
        wash: 0,
      }),
      part(cone(0.055, 0.14, 7), P.petal, {
        at: [side * 0.24, -0.14, 0.27],
        turn: [Math.PI, 0, 0],
        wash: 0,
      }),
    );
  }

  return weld(parts);
};

const tooth = (x: number, y: number, r: number, h: number, down: boolean) =>
  part(cone(r, h, 9), P.petal, { at: [x, y, 0.2], turn: [down ? Math.PI : 0, 0, 0], wash: 0 });

/** The open mouth under the snout: a soft lower lip, a tongue, a few blunt teeth. */
export const maw = () =>
  weld([
    part(ball(0.43, 20), BELLY, { at: [0, -0.06, -0.06], scale: [0.98, 0.96, 0.6], wash: 0.35 }),
    part(ball(0.38, 20), "#8d2f4c", { at: [0, 0.03, 0.03], scale: [1, 0.96, 0.62], wash: 0 }),
    part(ball(0.24, 14), "#ff8f9e", { at: [0, -0.16, 0.13], scale: [1.05, 0.62, 0.6], wash: 0 }),
    tooth(-0.2, 0.2, 0.075, 0.19, true),
    tooth(0.2, 0.2, 0.075, 0.19, true),
    tooth(-0.13, -0.27, 0.055, 0.11, false),
    tooth(0.13, -0.27, 0.055, 0.11, false),
  ]);
