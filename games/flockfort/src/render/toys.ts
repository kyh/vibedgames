import * as THREE from "three";

import type { PieceKind } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";
import { PAINT as P } from "./palette.ts";
import { crown, hedgerow, leafy, moss, skirt } from "./foliage.ts";
import { ball, block, cone, crag, drum, hewn, part, ring, slab, weld } from "./shapes.ts";

type Parts = THREE.BufferGeometry[];

/** How worn a piece is drawn: 0 whole, 1 bitten, 2 nearly gone. */
export type Wear = 0 | 1 | 2;

const HALF = Math.PI / 2;

const straws = (n: number, seed: number, y: number, r: number) =>
  Array.from({ length: n }, (_, i) => {
    const a = i * 2.4 + seed;
    const d = r * (0.6 + ((i * 7) % 5) * 0.1);

    return part(cone(0.045, 0.42, 4), i % 2 ? P.hayLight : P.hayDark, {
      at: [Math.cos(a) * d, y, Math.sin(a) * d],
      turn: [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1],
      wash: 0,
    });
  });

const STRAP = "#c98456";

const hayBlock = (x: number, z: number, y: number, tall: number, seed: number) => [
  part(block(0.98, tall, 1.94, 0.17), seed % 2 ? P.hay : "#dda53c", {
    at: [x, y + tall / 2, z],
    turn: [0, (seed % 3) * 0.02 - 0.02, 0],
    wobble: 0.035,
  }),
  ...[-0.46, 0.46].map((d) =>
    part(block(1.03, tall + 0.05, 0.1, 0.05), STRAP, { at: [x, y + tall / 2, z + d], wash: 0.5 }),
  ),
  ...strewn(x, z, y, tall, seed),
];

const strewn = (x: number, z: number, y: number, tall: number, seed: number) => {
  const rng = seeded(seed * 31 + 7);
  const tone = () => [P.hayLight, P.hayLight, P.hayDark, "#f7d98a"][Math.floor(rng() * 4)] ?? P.hay;

  const lying = Array.from({ length: 22 }, () => {
    const long = 0.26 + rng() * 0.3;

    return part(new THREE.CircleGeometry(long / 2, 4), tone(), {
      at: [x + (rng() - 0.5) * 0.66, y + tall + 0.02, z + (rng() - 0.5) * 1.5],
      scale: [0.13, 1, 1],
      turn: [-HALF, 0, (rng() - 0.5) * 0.9],
      wash: 0,
      wobble: 0.035,
    });
  });

  const facing = [-1, 1].flatMap((end) =>
    Array.from({ length: 9 }, () =>
      part(new THREE.CircleGeometry(0.1 + rng() * 0.1, 4), tone(), {
        at: [x + (rng() - 0.5) * 0.7, y + tall * (0.2 + rng() * 0.6), z + end * 0.985],
        scale: [1, 0.2, 1],
        turn: [0, end > 0 ? 0 : Math.PI, (rng() - 0.5) * 1.1],
        wash: 0,
        wobble: 0.035,
      }),
    ),
  );

  const along = [-1, 1].flatMap((side) =>
    Array.from({ length: 12 }, () =>
      part(new THREE.CircleGeometry(0.13 + rng() * 0.12, 4), tone(), {
        at: [x + side * 0.505, y + tall * (0.2 + rng() * 0.6), z + (rng() - 0.5) * 1.5],
        scale: [1, 0.17, 1],
        turn: [0, side * HALF, (rng() - 0.5) * 0.8],
        wash: 0,
        wobble: 0.035,
      }),
    ),
  );

  const ends = [-1, 1].flatMap((end) =>
    Array.from({ length: 6 }, (_, i) =>
      part(cone(0.03, 0.24 + rng() * 0.14, 3), tone(), {
        at: [x + (i - 2.5) * 0.15, y + tall * (0.8 + rng() * 0.14), z + end * 0.98],
        turn: [end * (0.7 + rng() * 0.7), 0, (rng() - 0.5) * 1.2],
        wash: 0,
      }),
    ),
  );

  return [...lying, ...facing, ...along, ...ends];
};

const turned = (parts: Parts, by: number) => parts.map((g) => g.rotateY(by));

const STONES = ["#b2b3c1", "#c3c3cc", "#a3a3b6", "#babac5"] as const;
const BRICKS = ["#e6ad97", "#f3c6ae", "#d39884", "#ebb8a2"] as const;

type Hewn = readonly [x: number, y: number, z: number, w: number, h: number, d: number];

const FOOT: Hewn[] = [
  [0, 0.36, 0.5, 1.9, 0.76, 0.94],
  [-0.5, 0.36, -0.5, 0.96, 0.76, 0.94],
  [0.5, 0.33, -0.5, 0.94, 0.7, 0.98],
];

const MIDDLE: Hewn[] = [
  [-0.48, 1.02, 0.02, 0.96, 0.62, 1.78],
  [0.48, 0.98, 0.46, 0.9, 0.62, 0.86],
  [0.46, 1, -0.44, 0.92, 0.6, 0.88],
];

const CROWN: Hewn[] = [
  [0, 1.52, 0.44, 1.76, 0.52, 0.86],
  [-0.44, 1.5, -0.45, 0.88, 0.5, 0.84],
  [0.46, 1.52, -0.42, 0.86, 0.54, 0.86],
];

const MERLONS: Hewn[] = [-0.62, 0.62].flatMap((x) =>
  [-0.62, 0.62].map((z) => [x, 1.98, z, 0.52, 0.5, 0.52] satisfies Hewn),
);

const LAID: Hewn[][][] = [
  [FOOT, MIDDLE],
  [FOOT, MIDDLE, CROWN],
  [FOOT, MIDDLE, CROWN],
];

const FOOT_TOO: Hewn[] = [
  [-0.42, 0.4, 0.48, 1.14, 0.84, 0.96],
  [0.56, 0.36, 0.5, 0.8, 0.72, 0.9],
  [0.1, 0.36, -0.5, 1.86, 0.76, 0.96],
];

const MIDDLE_TOO: Hewn[] = [
  [0.4, 1, 0.04, 1.14, 0.62, 1.8],
  [-0.54, 1.02, 0.02, 0.78, 0.6, 1.74],
];

const laidStones = (rows: Hewn[][]) =>
  rows.flatMap((course, row) =>
    course.map(([x, y, z, w, h, d], i) =>
      part(hewn(w, h, d, i * 3.1 + row * 7.3 + 26), BRICKS[(i * 3 + row + 2) % 4] ?? P.stone, {
        at: [x, y, z],
        turn: [0, (((i * 5 + row) % 5) - 2) * 0.035, ((i % 3) - 1) * 0.03],
        wash: 0.8,
      }),
    ),
  );

const rubble = (wear: Wear, colors: readonly string[]) =>
  Array.from({ length: wear * 4 }, (_, i) =>
    part(crag(0.2, i, 0), colors[i % colors.length] ?? P.stone, {
      at: [Math.cos(i * 2.4) * 1.05, 0.1, Math.sin(i * 2.4) * 1.05],
    }),
  );

const stoneWall = (tier: number, wear: Wear, other: boolean) => {
  const rows = LAID[tier - 1] ?? [FOOT];
  const laid = other && tier < 3 ? [FOOT_TOO, MIDDLE_TOO, ...rows.slice(2)] : rows;
  const left = laid.slice(0, Math.max(1, laid.length - wear));
  const top = left.length > 1 ? 1.24 : 0.7;

  return weld([
    skirt(0.99, 52, 0.7),
    ...laidStones(tier === 3 && wear === 0 && !other ? [...left, MERLONS] : left),
    ...(tier < 3 ? moss(0.24, other ? -0.5 : 0.62, top, 0.66) : []),
    ...(tier > 1 && wear === 0
      ? [-0.99, 0.99].map((z) =>
          part(ball(0.17, 12), P.gold, { at: [0, 1.52, z * 0.9], scale: [1, 1, 0.45], wash: 0.3 }),
        )
      : []),
    ...rubble(wear, BRICKS),
  ]);
};

const HEDGE = ["#2f8f5b", "#58b64a", "#a5d84e"] as const;

const BLOOMS = [P.petal, "#ff8fb8", "#ffd45c"] as const;

const bloom = (x: number, y: number, z: number, s: number, color: string) => [
  ...Array.from({ length: 5 }, (_, k) =>
    part(new THREE.CircleGeometry(0.105 * s, 6), color, {
      at: [x + Math.cos(k * 1.257) * 0.1 * s, y + 0.04, z + Math.sin(k * 1.257) * 0.1 * s],
      turn: [-HALF + Math.sin(k * 1.257) * 0.3, Math.cos(k * 1.257) * 0.3, 0],
      wash: 0,
    }),
  ),
  part(ball(0.06 * s, 6), P.gold, { at: [x, y + 0.05 * s, z], wash: 0 }),
];

const wicker = (wear: Wear) => [
  ...[-0.88, 0, 0.88].flatMap((x) =>
    [-0.88, 0.88].map((z) =>
      part(drum(0.07, 0.09, 0.78, 7), P.wood, {
        at: [x, 0.37, z],
        turn: [wear * 0.08 * (x + 0.4), 0, wear * 0.1 * z],
      }),
    ),
  ),
  ...[0.16, 0.34, 0.52].slice(0, 3 - wear).flatMap((y, i) =>
    [-0.9, 0.9].flatMap((d) => [
      part(slab(1.94, 0.13, 0.12, 0.05), i % 2 ? P.woodLight : P.rope, {
        at: [0, y, d],
        wash: 0.5,
        wobble: 0.03,
      }),
      part(slab(0.12, 0.13, 1.94, 0.05), i % 2 ? P.rope : P.woodLight, {
        at: [d, y, 0],
        wash: 0.5,
        wobble: 0.03,
      }),
    ]),
  ),
];

const hedgeWall = (tier: number, wear: Wear, other: boolean) => {
  const high = ([0.94, 1.36, 1.8][tier - 1] ?? 1) - wear * 0.24;
  const seed = tier * 10 + wear + (other ? 5 : 0);
  const rng = seeded(seed + 400);

  const blooms = Array.from({ length: tier * 3 + 1 - wear }, (_, i) => {
    const side = i % 3 === 0 ? -1 : 1;
    const out = (rng() - 0.5) * 1.3;
    const top = i % 2 === 0;

    return bloom(
      top ? out : side * 0.98,
      top ? high + 0.16 : high * (0.62 + rng() * 0.3),
      top ? (rng() - 0.5) * 1.4 : out,
      1.15,
      BLOOMS[(i + (other ? 1 : 0)) % 3] ?? P.petal,
    );
  }).flat();

  return weld([
    leafy(hedgerow(high, wear, seed), HEDGE),
    ...wicker(wear),
    ...blooms,
    ...(tier === 3
      ? [-0.6, 0.6].flatMap((x) =>
          [-0.6, 0.6].flatMap((z) => bloom(x, high + 0.08, z, 1.7, wear ? P.petal : "#ff8fb8")),
        )
      : []),
    skirt(0.99, 46, 0.9),
  ]);
};

const PINE = "#c98a5a";
const PINE_LIGHT = "#e2b27c";
const IRON = "#6b6488";

const crateBox = (y: number, w: number, h: number, turn: number, worn: boolean) => {
  const half = w / 2;

  const parts: Parts = [
    part(new THREE.BoxGeometry(w * 0.94, h * 0.96, w * 0.94), P.woodDark, {
      at: [0, y + h / 2, 0],
    }),
  ];

  for (const [i, a] of [0, HALF, Math.PI, -HALF].entries()) {
    const face = [
      ...[-0.3, 0, 0.3].slice(worn && i % 2 ? 1 : 0).map((v, k) =>
        part(new THREE.BoxGeometry(w * 0.9, h * 0.27, 0.07), (k + i) % 2 ? PINE : PINE_LIGHT, {
          at: [0, y + h * (0.5 + v), half * 0.96],
          wobble: 0.012,
        }),
      ),
      ...[-1, 1].map((e) =>
        part(slab(0.17, h, 0.12, 0.04), P.wood, { at: [e * half * 0.89, y + h / 2, half * 0.98] }),
      ),
      part(new THREE.BoxGeometry(0.13, Math.hypot(w * 0.8, h * 0.7), 0.1), P.wood, {
        at: [0, y + h / 2, half * 0.99],
        turn: [0, 0, Math.atan2(w * 0.74, h * 0.74) * (i % 2 ? 1 : -1)],
      }),
      ...[-1, 1].flatMap((e) =>
        [0.13, 0.87].map((v) =>
          part(new THREE.BoxGeometry(0.1, 0.1, 0.05), IRON, {
            at: [e * half * 0.89, y + h * v, half * 1.05],
            wash: 0,
          }),
        ),
      ),
    ];

    parts.push(...face.map((g) => g.rotateY(a)));
  }

  for (const [k, x] of [-0.68, -0.23, 0.23, 0.68].entries()) {
    parts.push(
      part(slab(w * 0.225, 0.09, w * 0.98, 0.03), k % 2 ? PINE_LIGHT : "#efc792", {
        at: [x * half * 1.08, y + h + 0.01, 0],
        wash: 0.4,
        wobble: 0.012,
      }),
    );
  }

  for (const x of [-1, 1]) {
    parts.push(
      part(slab(0.13, 0.05, w * 1, 0.02), IRON, { at: [x * half * 0.62, y + h + 0.07, 0] }),
    );
  }

  return parts.map((g) => g.rotateY(turn));
};

const splinters = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    part(cone(0.08, 0.5, 4), i % 2 ? PINE_LIGHT : PINE, {
      at: [Math.cos(i * 2.1) * 0.98, 0.1, Math.sin(i * 2.1) * 1],
      turn: [HALF, i, 0],
    }),
  );

const crateWall = (tier: number, wear: Wear, other: boolean) => {
  const boxes = [
    crateBox(0, 1.92, 0.98, other ? 0.012 : -0.012, wear > 0),
    crateBox(1.04, 1.9, 0.62, other ? -0.014 : 0.01, wear > 0),
    crateBox(1.7, 1.88, 0.5, other ? 0.01 : -0.014, wear > 0),
  ].slice(0, Math.max(1, tier - (tier > wear ? wear : tier - 1)));

  return weld([...boxes.flat(), ...splinters(wear * 5), skirt(0.99, 46, 0.9)]);
};

const mouth = (y: number, r: number) =>
  [0, 1, 2, 3].flatMap((i) => {
    const a = i * HALF;
    const at = (d: number, up: number) => [Math.sin(a) * d, up, Math.cos(a) * d] as const;

    return [
      part(ring(r, 0.09), P.rope, { at: at(0.99, y), turn: [0, a, 0], wash: 0.5 }),
      part(drum(r, r, 0.12, 18), "#4a2c44", { at: at(0.94, y), turn: [HALF, 0, -a], wash: 0 }),
    ];
  });

const hollowWall = (tier: number, wear: Wear, other: boolean) => {
  const top = 0.94 + (tier - 1) * 0.42 - wear * 0.2;
  const across = tier > 1 && wear < 2;

  return weld([
    ...hayBlock(-0.49, 0, 0, 0.92, other ? 4 : 2),
    ...hayBlock(0.49, 0, 0, 0.94, other ? 5 : 1),
    ...(across
      ? turned(
          [
            ...hayBlock(-0.46, 0, 0.93, top - 0.94, other ? 7 : 3),
            ...hayBlock(0.46, 0, 0.93, top - 0.94, other ? 8 : 6),
          ].map((g) => g.scale(0.96, 1, 0.94)),
          HALF,
        )
      : []),
    ...mouth(0.5, 0.36),
    ...straws(4 + wear * 5, wear * 5 + 2, Math.max(0.95, top), 0.7),
    ...straws(9 + wear * 5, 6, 0.1, 1.2),
    skirt(0.97, 54, 0.9),
  ]);
};

const HEAD = "#fff3d6";

const keep = (wear: Wear = 0) => {
  const parts: Parts = [
    part(block(3.6, 0.5, 3.6, 0.16), P.stoneDark, { at: [0, 0.22, 0], wobble: 0.04 }),
    part(block(3.1, 1.9, 3.1, 0.14), P.stoneLight, { at: [0, 1.15, 0], wobble: 0.03 }),
    part(block(3.4, 0.3, 3.4, 0.1), P.stone, { at: [0, 2.14, 0], wobble: 0.03 }),
    part(block(1.5, 1.5, 0.2, 0.3), P.stoneDark, { at: [0, 0.84, 1.55] }),
    part(block(1.2, 1.26, 0.24, 0.24), P.wood, { at: [0, 0.78, 1.6] }),
    ...[-0.3, 0, 0.3].map((x) =>
      part(block(0.05, 1.16, 0.06, 0.02), P.woodDark, { at: [x, 0.78, 1.73], wash: 0 }),
    ),
    ...[0.46, 1.04].map((y) =>
      part(block(1.16, 0.12, 0.08, 0.03), P.gold, { at: [0, y, 1.74], wash: 0.3 }),
    ),
    part(ring(0.11, 0.035), P.gold, { at: [0.36, 0.74, 1.8], wash: 0 }),
  ];

  const rng = seeded(71);

  for (let i = 0; i < 26; i += 1) {
    const a = Math.floor(rng() * 4) * HALF;
    const x = (rng() - 0.5) * 2.4;
    const y = 0.65 + rng() * 1.2;
    const front = Math.abs(a) < 0.1 && Math.abs(x) < 0.9;

    if (!front) {
      parts.push(
        part(slab(0.34 + rng() * 0.24, 0.2, 0.08), STONES[i % 4] ?? P.stone, {
          at: [x, y, 1.55],
          wash: 0.3,
        }).rotateY(a),
      );
    }
  }

  for (const [i, [x, z]] of (
    [
      [-1.45, 1.45],
      [1.45, 1.45],
      [1.45, -1.45],
      [-1.45, -1.45],
    ] as const
  ).entries()) {
    const lost = i + 1 < wear * 2;
    const high = lost ? 1.9 : 2.75;
    parts.push(
      part(drum(0.44, 0.54, high, 12), i % 2 ? P.stone : "#b9b9c8", {
        at: [x, high / 2, z],
        wobble: 0.03,
      }),
      ...(lost
        ? [
            part(crag(0.42, i, 0), P.stone, { at: [x, high, z], scale: [1, 0.5, 1] }),
            ...[0, 1, 2, 3, 4].map((k) =>
              part(slab(0.26, 0.2 + (k % 3) * 0.16, 0.12, 0.03), P.stoneLight, {
                at: [x + Math.cos(k * 1.26) * 0.42, high + 0.08, z + Math.sin(k * 1.26) * 0.42],
                turn: [0, HALF - k * 1.26, (k % 2 ? 1 : -1) * 0.12],
              }),
            ),
            part(cone(0.5, 0.8, 9), P.red, {
              at: [x * 1.28, 0.3, z * 1.28],
              turn: [Math.sign(z) * 1.25, 0, Math.sign(x) * -0.5],
              wobble: 0.05,
            }),
            ...[0, 1, 2].map((k) =>
              part(crag(0.2, k + i, 0), P.stoneDark, {
                at: [x * (1.05 + k * 0.16), 0.12, z * (1.4 - k * 0.14)],
              }),
            ),
          ]
        : [
            part(drum(0.56, 0.48, 0.24, 12), P.stoneLight, { at: [x, 2.72, z] }),
            part(cone(0.66, 1, 12), P.red, { at: [x, 3.3, z], wobble: 0.02 }),
            part(cone(0.36, 0.56, 12), P.redLight, { at: [x, 3.54, z], wobble: 0.02 }),
            part(ball(0.1, 9), P.gold, { at: [x, 3.86, z], wash: 0 }),
            part(ball(0.13, 9), P.ink, {
              at: [x * 1.24, 2, z * 1.24],
              scale: [1, 1.6, 1],
              wash: 0,
            }),
          ]),
    );
  }

  for (let i = 0; i < 4; i += 1) {
    for (const x of [-0.62, 0, 0.62].slice(wear > 1 ? 2 : 0)) {
      parts.push(
        part(slab(0.4, 0.42, 0.4, 0.08), STONES[i] ?? P.stone, {
          at: [x, 2.44, 1.42],
          wobble: 0.02,
        }).rotateY(i * HALF),
      );
    }
  }

  if (wear < 2) {
    parts.push(
      part(drum(0.05, 0.06, 1.7, 7), P.woodDark, { at: [0, 3, 0] }),
      part(block(0.95, 0.6, 0.06, 0.03), P.gold, { at: [0.5, 3.5, 0], turn: [0, 0.2, 0.06] }),
      part(ball(0.19, 12), HEAD, { at: [0.5, 3.52, 0.02], scale: [1.1, 0.9, 0.3], wash: 0 }),
      part(ball(0.1, 9), P.gold, { at: [0, 3.88, 0], wash: 0 }),
    );
  }

  parts.push(skirt(1.92, 90, 0.9));

  return weld(parts);
};

const spikes = () =>
  weld([
    part(drum(0.5, 0.62, 0.34, 12), P.wood, { at: [0, 0.18, 0], wobble: 0.03 }),
    part(ring(0.6, 0.07), P.rope, { at: [0, 0.3, 0], turn: [HALF, 0, 0], wash: 0.4 }),
    part(ring(0.62, 0.07), P.rope, { at: [0, 0.18, 0], turn: [HALF, 0, 0], wash: 0.4 }),
    ...Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      const low = i % 2 === 0;
      const lean = low ? 1.08 : 0.55;
      const long = low ? 1.05 : 1.2;
      const [out, up] = [Math.sin(lean), Math.cos(lean)];

      const at = (d: number) =>
        [Math.cos(a) * (0.3 + out * d), 0.3 + up * d, Math.sin(a) * (0.3 + out * d)] as const;

      const pole = (g: THREE.BufferGeometry, d: number, color: string) =>
        part(g.rotateZ(-lean).rotateY(-a), color, { at: at(d), wash: 0.5 });

      return [
        pole(drum(0.1, 0.12, long * 0.7, 8), long * 0.35, i % 2 ? P.woodLight : P.wood),
        pole(cone(0.13, 0.42, 8), long * 0.7 + 0.18, "#fff0cf"),
        pole(ring(0.115, 0.03).rotateX(HALF), long * 0.62, P.red),
      ];
    }).flat(),
  ]);

const gable = (y: number, w: number, d: number) =>
  [-1, 1].flatMap((side) =>
    [0, 1, 2].flatMap((row) =>
      [0, 1, 2].map((i) =>
        part(slab(w * 0.44, 0.13, d * 0.36, 0.05), (i + row) % 2 ? P.red : P.redLight, {
          at: [side * (w * 0.5 - row * w * 0.17), y + row * w * 0.17, (i - 1) * d * 0.33],
          turn: [0, 0, side * -0.76],
          wobble: 0.015,
        }),
      ),
    ),
  );

const bell = () =>
  weld([
    ...laidStones([FOOT]),
    part(block(1.8, 0.18, 1.8, 0.07), P.wood, { at: [0, 0.82, 0], wobble: 0.02 }),
    ...[-0.72, 0.72].flatMap((x) =>
      [-0.72, 0.72].map((z) =>
        part(drum(0.1, 0.13, 2, 8), P.woodDark, { at: [x, 1.86, z], wobble: 0.03 }),
      ),
    ),
    ...[-0.72, 0.72].map((z) =>
      part(block(1.7, 0.14, 0.14, 0.05), P.wood, { at: [0, 2.78, z], wobble: 0.02 }),
    ),
    ...[-0.72, 0.72].map((x) =>
      part(block(0.14, 0.14, 1.6, 0.05), P.wood, { at: [x, 2.78, 0], wobble: 0.02 }),
    ),
    ...gable(2.96, 1.9, 2.1),
    part(drum(0.12, 0.12, 2.1, 9), P.gold, { at: [0, 3.86, 0], turn: [HALF, 0, 0] }),
    part(ball(0.17, 10), P.gold, { at: [0, 3.86, 1.08], wash: 0 }),
    part(ball(0.17, 10), P.gold, { at: [0, 3.86, -1.08], wash: 0 }),
    part(block(0.2, 0.16, 1.5, 0.06), P.woodDark, { at: [0, 2.62, 0] }),
    skirt(0.99, 46, 0.9),
  ]);

/** The bell itself, hung apart so it can swing; its foot is the pivot. */
export const clapper = () =>
  weld([
    part(drum(0.24, 0.4, 0.4, 16), P.gold, { at: [0, -0.3, 0] }),
    part(drum(0.4, 0.5, 0.4, 16), P.gold, { at: [0, -0.66, 0] }),
    part(drum(0.5, 0.64, 0.2, 16), "#ffcf62", { at: [0, -0.94, 0] }),
    part(ball(0.25, 14), P.gold, { at: [0, -0.12, 0], scale: [1, 0.7, 1] }),
    part(ring(0.44, 0.04), "#c97a2b", { at: [0, -0.58, 0], turn: [HALF, 0, 0], wash: 0 }),
    part(ball(0.15, 10), P.woodDark, { at: [0, -1.06, 0] }),
  ]);

const BELLOW = "#d9694a";
const BRASS = "#f2b63c";

const paddle = (scale: number, thick: number) => {
  const board = new THREE.Shape();
  board.moveTo(-0.16, 0.95);
  board.bezierCurveTo(-0.3, 0.5, -0.82 * scale, 0.45, -0.82 * scale, -0.12);
  board.bezierCurveTo(-0.82 * scale, -0.62 * scale, -0.4, -0.84 * scale, 0, -0.84 * scale);
  board.bezierCurveTo(0.4, -0.84 * scale, 0.82 * scale, -0.62 * scale, 0.82 * scale, -0.12);
  board.bezierCurveTo(0.82 * scale, 0.45, 0.3, 0.5, 0.16, 0.95);

  return new THREE.ExtrudeGeometry(board, {
    bevelSegments: 2,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    curveSegments: 8,
    depth: thick,
  })
    .rotateX(HALF)
    .translate(0, thick, -0.78);
};

const bellows = () => {
  const folds = 7;

  const wedge = [
    part(paddle(1, 0.12), P.wood, { wash: 0.4 }),
    ...Array.from({ length: folds }, (_, i) =>
      part(paddle(i % 2 ? 0.98 : 0.84, 0.03), i % 2 ? BELLOW : "#8d3f45", {
        turn: [((i + 1) / (folds + 1)) * 0.62, 0, 0],
        wash: 0.3,
      }),
    ),
    ...[
      part(paddle(1.02, 0.13), P.woodLight, { wash: 0.4 }),
      part(drum(0.13, 0.13, 0.62, 10), P.woodDark, { at: [0, 0.07, -1.82], turn: [HALF, 0, 0] }),
      part(ball(0.17, 12), BRASS, { at: [0, 0.07, -2.14], wash: 0.3 }),
      part(ring(0.3, 0.06), BRASS, { at: [0, 0.16, -0.95], turn: [HALF, 0, 0], wash: 0.3 }),
    ].map((g) => g.rotateX(0.62)),
    part(drum(0.12, 0.12, 0.5, 10), P.woodDark, { at: [0, 0.06, -1.76], turn: [HALF, 0, 0] }),
    part(drum(0.24, 0.2, 0.26, 14), BRASS, { at: [0, 0.1, 0.2], turn: [HALF, 0, 0] }),
    part(drum(0.1, 0.17, 0.46, 12), "#ffd063", { at: [0, 0.1, 0.5], turn: [HALF, 0, 0] }),
    part(drum(0.17, 0.12, 0.16, 14), "#ffd063", { at: [0, 0.1, 0.78], turn: [HALF, 0, 0] }),
    part(drum(0.11, 0.11, 0.02, 12), "#5a2c2a", {
      at: [0, 0.1, 0.865],
      turn: [HALF, 0, 0],
      wash: 0,
    }),
  ].map((g) => g.scale(0.94, 1, 0.8).translate(0, 0.42, 0.42).rotateY(0.75));

  return weld([
    part(block(1.5, 0.18, 1.6, 0.07), P.woodDark, { at: [0, 0.11, 0], wobble: 0.02 }),
    ...[-0.5, 0.5].map((z) =>
      part(block(1.1, 0.24, 0.2, 0.05), P.wood, { at: [0, 0.3, z], wobble: 0.02 }),
    ),
    ...wedge,
  ]);
};

const COPPER = "#d8794f";
const VERDIGRIS = "#4fb6a2";

const coil = () =>
  weld([
    part(block(1.8, 0.3, 1.8, 0.1), P.wood, { at: [0, 0.17, 0], wobble: 0.02 }),
    part(block(1.3, 0.34, 1.3, 0.1), IRON, { at: [0, 0.48, 0] }),
    part(drum(0.26, 0.4, 1.9, 12), P.woodDark, { at: [0, 1.5, 0] }),
    ...Array.from({ length: 7 }, (_, i) =>
      part(ring(0.5 - i * 0.035, 0.09), i % 3 === 1 ? VERDIGRIS : COPPER, {
        at: [0, 0.82 + i * 0.24, 0],
        turn: [HALF + 0.05, 0, 0],
        wash: 0.6,
      }),
    ),
    ...[0, 1, 2, 3].map((i) =>
      part(block(0.1, 1.5, 0.1, 0.03), BRASS, {
        at: [Math.cos(i * HALF + 0.78) * 0.72, 1.22, Math.sin(i * HALF + 0.78) * 0.72],
        turn: [Math.sin(i * HALF + 0.78) * -0.17, 0, Math.cos(i * HALF + 0.78) * 0.17],
      }),
    ),
    part(drum(0.44, 0.3, 0.2, 14), BRASS, { at: [0, 2.52, 0] }),
    part(ball(0.52, 18), "#bff4ff", { at: [0, 3, 0], wash: 0 }),
    part(ball(0.2, 12), "#ffffff", { at: [-0.2, 3.24, 0.32], scale: [1, 1.2, 0.6], wash: 0 }),
    part(ring(0.54, 0.05), BRASS, { at: [0, 3, 0], turn: [0, 0.6, 0], wash: 0.2 }),
    part(cone(0.08, 0.4, 8), BRASS, { at: [0, 3.66, 0] }),
    ...[-1, 1].map((x) =>
      part(drum(0.2, 0.2, 0.14, 8), x < 0 ? BRASS : COPPER, {
        at: [x * 0.42, 0.5, 0.68],
        turn: [HALF, 0, 0],
      }),
    ),
    skirt(0.99, 40, 0.9),
  ]);

const FACE = "#f6c99b";

const decoy = () =>
  weld([
    part(block(1.1, 0.14, 0.24, 0.05), P.wood, { at: [0, 0.08, 0], turn: [0, 0.7, 0] }),
    part(block(1.1, 0.14, 0.24, 0.05), P.wood, { at: [0, 0.1, 0], turn: [0, -0.87, 0] }),
    part(drum(0.09, 0.11, 0.9, 7), P.woodDark, { at: [0, 0.4, 0] }),
    part(ball(0.6, 16), P.cream, { at: [0, 1.2, -0.06], scale: [1.08, 0.92, 0.95], wash: 0.5 }),
    ...Array.from({ length: 26 }, (_, i) => {
      const y = 1 - ((i + 0.5) / 26) * 1.86;
      const a = i * 2.4;
      const r = Math.sqrt(1 - y * y);
      const front = Math.sin(a) * r > 0.52 && y < 0.7;

      return part(ball(front ? 0.05 : 0.2, 8), i % 4 ? P.cream : "#f4e3c4", {
        at: [Math.cos(a) * r * 0.58, 1.2 + y * 0.5, Math.sin(a) * r * 0.5 - 0.06],
        wash: 0.4,
      });
    }),
    part(ball(0.42, 18), FACE, { at: [0, 1.2, 0.3], scale: [1, 0.92, 0.78], wash: 0.2 }),
    ...[-1, 1].flatMap((x) => [
      part(ball(0.2, 12), FACE, {
        at: [x * 0.72, 1.32, 0.12],
        scale: [1.35, 0.55, 0.6],
        turn: [0, 0, x * -0.4],
        wash: 0.3,
      }),
      part(drum(0.1, 0.1, 0.06, 12), "#5a3a52", {
        at: [x * 0.17, 1.27, 0.61],
        turn: [HALF - 0.1, 0, x * -0.25],
        wash: 0,
      }),
      part(ball(0.03, 6), P.cream, { at: [x * 0.17 - 0.03, 1.31, 0.65], wash: 0 }),
      part(ball(0.075, 8), "#ff9f8c", {
        at: [x * 0.29, 1.1, 0.53],
        scale: [1, 0.7, 0.4],
        wash: 0,
      }),
    ]),
    part(ball(0.05, 8), "#e8787f", { at: [0, 1.15, 0.63], scale: [1.4, 0.8, 0.6], wash: 0 }),
    ...[-0.08, 0.08].map((x) =>
      part(block(0.13, 0.035, 0.04, 0.015), "#5a3a52", {
        at: [x, 1.05, 0.6],
        turn: [0, 0, Math.sign(x) * 0.45],
        wash: 0,
      }),
    ),
    ...[-0.14, 0, 0.14].map((x) =>
      part(ball(0.17, 10), P.cream, { at: [x, 1.66 - Math.abs(x) * 0.4, 0.16], wash: 0.3 }),
    ),
    ...Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2;

      return part(cone(0.07, 0.42, 4), i % 2 ? P.hayLight : P.hayDark, {
        at: [Math.cos(a) * 0.26, 0.62, Math.sin(a) * 0.26],
        turn: [Math.PI - Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8],
        wash: 0,
      });
    }),
    part(ring(0.36, 0.11), P.red, { at: [0, 0.8, 0.04], turn: [HALF, 0, 0], wash: 0.4 }),
    part(block(0.18, 0.36, 0.08, 0.04), P.red, { at: [0.22, 0.6, 0.44], turn: [0, 0, 0.2] }),
  ]);

const burrow = () =>
  weld([
    part(ball(1.06, 18), "#9a6650", { at: [0, 0.1, -0.12], scale: [1, 0.86, 0.9], wobble: 0.05 }),
    ...moss(0.86, 0, 0.72, -0.24),
    ...moss(0.4, -0.52, 0.62, 0.3),
    part(ring(0.46, 0.12), P.woodLight, { at: [0, 0.48, 0.8], turn: [-0.22, 0, 0] }),
    part(ball(0.45, 16), "#38203a", { at: [0, 0.48, 0.74], scale: [1, 1, 0.32], wash: 0 }),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) =>
      part(crag(0.13, i, 0), STONES[i % 4] ?? P.stone, {
        at: [Math.cos(i * 0.9 + 3.4) * 0.8, 0.07, 0.75 + Math.sin(i * 0.9) * 0.2],
      }),
    ),
    part(drum(0.05, 0.06, 0.9, 7), P.woodDark, { at: [0.7, 0.72, 0.5], turn: [0, 0, -0.1] }),
    part(block(0.6, 0.28, 0.08, 0.03), P.woodLight, { at: [0.74, 1.06, 0.52], turn: [0, 0, 0.08] }),
    part(cone(0.1, 0.2, 3), P.red, { at: [0.74, 1.06, 0.58], turn: [HALF * 2, 0, 0], wash: 0 }),
    ...bloom(-0.5, 0.86, 0.12, 1.2, P.petal),
    ...bloom(0.3, 1.04, -0.1, 1, "#ff8fb8"),
    skirt(0.98, 46, 0.3),
  ]);

const HAZE = "#b48cf0";

const mistpot = () =>
  weld([
    ...[0, 1, 2, 3, 4, 5].map((i) =>
      part(crag(0.24, i, 0), STONES[i % 4] ?? P.stone, {
        at: [Math.cos(i * 1.05) * 0.82, 0.12, Math.sin(i * 1.05) * 0.82],
      }),
    ),
    ...[0, 1, 2, 3].map((i) =>
      part(drum(0.09, 0.1, 1.1, 7), i % 2 ? P.wood : P.woodDark, {
        at: [0, 0.16, 0],
        turn: [HALF, i * 0.8, 0],
      }),
    ),
    ...[0, 1, 2, 3, 4].map((i) =>
      part(cone(0.16, 0.5, 7), i % 2 ? "#ffcf4a" : "#ff8a3c", {
        at: [Math.cos(i * 1.26) * 0.36, 0.36, Math.sin(i * 1.26) * 0.36],
        wash: 0,
      }),
    ),
    ...[0, 1, 2].map((i) =>
      part(drum(0.07, 0.1, 0.6, 7), "#3f3757", {
        at: [Math.cos(i * 2.1 + 0.5) * 0.6, 0.4, Math.sin(i * 2.1 + 0.5) * 0.6],
        turn: [Math.sin(i * 2.1 + 0.5) * -0.3, 0, Math.cos(i * 2.1 + 0.5) * 0.3],
      }),
    ),
    part(ball(0.86, 18), "#544a74", { at: [0, 1.06, 0], scale: [1, 0.82, 1] }),
    part(ring(0.7, 0.12), "#6f6494", { at: [0, 1.56, 0], turn: [HALF, 0, 0] }),
    part(drum(0.68, 0.68, 0.06, 18), HAZE, { at: [0, 1.58, 0], wash: 0 }),
    ...[
      [0.1, 0.24, 0.12],
      [-0.3, 0.17, 0.2],
      [0.32, 0.15, -0.22],
      [-0.12, 0.2, -0.3],
      [0.38, 0.12, 0.26],
    ].map(([x = 0, r = 0.1, z = 0], i) =>
      part(ball(r, 12), i % 2 ? "#d9c2ff" : "#c6a4f8", {
        at: [x, 1.62, z],
        scale: [1, 0.8, 1],
        wash: 0.3,
      }),
    ),
    ...[-1, 1].map((x) =>
      part(ring(0.17, 0.045), P.gold, { at: [x * 0.86, 1.2, 0], turn: [0, HALF, 0], wash: 0.2 }),
    ),
    part(ball(0.12, 10), P.gold, { at: [0, 1.04, 0.84], scale: [1, 1.3, 0.4], wash: 0 }),
    skirt(0.99, 34, 0.3),
  ]);

const oak = () =>
  weld([
    part(drum(0.42, 0.72, 1.6, 12), P.bark, { at: [0, 0.76, 0], wobble: 0.08 }),
    ...[0, 1, 2, 3, 4].map((i) =>
      part(ball(0.34, 10), i % 2 ? P.barkDark : P.bark, {
        at: [Math.cos(i * 1.26) * 0.62, 0.12, Math.sin(i * 1.26) * 0.62],
        scale: [1.3, 0.62, 1.1],
      }),
    ),
    part(ball(0.2, 12), "#43304a", { at: [0, 0.86, 0.5], scale: [1, 1.35, 0.4], wash: 0 }),
    part(ring(0.21, 0.05), P.woodLight, { at: [0, 0.86, 0.54], scale: [1, 1.35, 1], wash: 0.3 }),
    leafy(
      crown(
        [
          { r: 0.98, x: 0, y: 2.5, z: -0.1 },
          { r: 0.76, x: -0.92, y: 2.06, z: 0.1 },
          { r: 0.76, x: 0.94, y: 2.1, z: 0.06 },
          { r: 0.62, x: -0.36, y: 1.96, z: 0.76 },
          { r: 0.58, x: 0.5, y: 1.94, z: 0.74 },
          { r: 0.6, x: 0.1, y: 1.98, z: -0.9 },
          { r: 0.6, x: 0.16, y: 3.14, z: 0 },
        ],
        0,
        620,
        0.21,
        97,
      ),
      ["#2c8a5e", "#4fb350", "#9ddb55"],
    ),
    ...[
      [-0.86, 2.3, 0.72],
      [0.78, 2.5, 0.74],
      [0.06, 2.3, 1.24],
      [0.3, 3.3, 0.58],
      [-0.5, 2.94, 0.66],
      [1.4, 2.1, 0.5],
      [-1.44, 2.02, 0.46],
    ].flatMap(([x = 0, y = 0, z = 0]) => acorn(x, y, z, 1.4)),
    ...[-0.7, 0.72].map((x) =>
      part(drum(0.02, 0.02, 0.5, 5), P.rope, { at: [x, 1.42, 0.7], wash: 0 }),
    ),
    ...[-0.7, 0.72].map((x, i) =>
      part(ball(0.14, 12), i ? "#ffcf62" : "#ff9a5a", {
        at: [x, 1.12, 0.7],
        scale: [1, 1.2, 1],
        wash: 0,
      }),
    ),
    skirt(1.02, 50, 0.3),
  ]);

const lantern = () =>
  weld([
    part(crag(0.36, 2), P.stone, { at: [0, 0.12, 0], scale: [1.1, 0.7, 1.1] }),
    part(drum(0.08, 0.13, 1.8, 7), P.woodDark, { at: [0, 1, 0], wobble: 0.05 }),
    part(block(0.5, 0.1, 0.1, 0.04), P.woodDark, { at: [0.1, 1.86, 0], turn: [0, 0, 0.1] }),
    part(ball(0.3), "#fff2a6", { at: [0, 2.22, 0], scale: [1, 1.1, 1], wash: 0 }),
    part(drum(0.2, 0.26, 0.12, 9), P.clay, { at: [0, 1.93, 0] }),
    part(cone(0.44, 0.38, 9), P.clay, { at: [0, 2.66, 0], wobble: 0.02 }),
    part(ball(0.08, 8), P.gold, { at: [0, 2.88, 0] }),
    ...[0, 1, 2, 3].map((i) =>
      part(drum(0.028, 0.028, 0.6, 5), P.woodDark, {
        at: [Math.cos(i * HALF + 0.78) * 0.28, 2.22, Math.sin(i * HALF + 0.78) * 0.28],
      }),
    ),
  ]);

const sprig = (x: number, z: number, h: number, lean: number) => {
  const parts = [
    part(drum(0.035, 0.05, h, 5), P.stem, { at: [x, 0.42 + h / 2, z], turn: [0, 0, lean] }),
  ];

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    parts.push(
      part(ball(0.18, 9), i % 2 ? P.crown : P.leaf, {
        at: [x + Math.cos(a) * 0.17 - lean * h, 0.44 + h, z + Math.sin(a) * 0.17],
        scale: [1, 0.36, 1],
      }),
    );
  }

  return parts;
};

const acorn = (x: number, y: number, z: number, s: number) => [
  part(ball(0.13 * s, 10), P.wood, { at: [x, y, z], scale: [1, 1.2, 1] }),
  part(ball(0.145 * s, 10), P.woodDark, { at: [x, y + 0.08 * s, z], scale: [1, 0.6, 1] }),
];

const clover = () =>
  weld([
    part(block(1.86, 0.4, 1.86, 0.16), P.woodDark, { at: [0, 0.2, 0], wobble: 0.03 }),
    part(block(1.6, 0.36, 1.6, 0.14), "#8a5a4c", { at: [0, 0.27, 0], wobble: 0.03 }),
    ...sprig(-0.42, -0.4, 0.62, 0.1),
    ...sprig(0.42, -0.32, 0.5, -0.12),
    ...sprig(-0.3, 0.44, 0.44, 0.08),
    ...sprig(0.46, 0.42, 0.66, -0.06),
    ...acorn(0.05, 0.52, 0.08, 1.2),
    ...acorn(-0.62, 0.5, 0.05, 1),
    ...acorn(0.12, 0.5, 0.62, 0.9),
    skirt(0.98, 40, 0.9),
  ]);

const hive = () => {
  const parts: Parts = [
    part(block(1.76, 0.16, 1.76, 0.07), P.wood, { at: [0, 0.5, 0], wobble: 0.03 }),
    part(ball(0.2, 12), P.ink, { at: [0, 0.94, 0.74], scale: [1, 1, 0.4], wash: 0 }),
    part(drum(0.07, 0.07, 0.6, 6), P.woodDark, { at: [0, 2.3, 0] }),
    part(ball(0.17, 10), "#ffb52b", { at: [0.62, 0.64, 0.66], scale: [1.3, 0.5, 1.2] }),
    part(ball(0.12, 10), "#ffb52b", { at: [0.72, 0.42, 0.86], scale: [0.8, 1.7, 0.6] }),
  ];

  for (const x of [-0.68, 0.68]) {
    for (const z of [-0.68, 0.68]) {
      parts.push(part(drum(0.1, 0.13, 0.5, 7), P.woodDark, { at: [x, 0.25, z] }));
    }
  }

  for (const [i, r] of [0.66, 0.76, 0.72, 0.58, 0.36].entries()) {
    parts.push(
      part(ring(r - 0.16, 0.22), i % 2 ? P.gold : "#ffcf62", {
        at: [0, 0.76 + i * 0.32, 0],
        turn: [HALF, 0, i],
        wash: 0.7,
      }),
      part(drum(r - 0.12, r - 0.1, 0.34, 12), P.gold, { at: [0, 0.76 + i * 0.32, 0] }),
    );
  }

  return weld(parts);
};

/** The four walls, by layers, wear and which of two cuts; a tall stone's second cut is flat on top. */
export const WALLS = new Map<
  PieceKind,
  (tier: number, wear: Wear, other: boolean) => THREE.BufferGeometry
>([
  ["crate", crateWall],
  ["hedge", hedgeWall],
  ["hollow", hollowWall],
  ["stone", stoneWall],
]);

/** Every fort piece as one painted geometry, its foot at the origin. */
export const TOYS: Record<PieceKind, (wear?: Wear) => THREE.BufferGeometry> = {
  bell,
  bellows,
  burrow,
  clover,
  coil,
  crate: () => crateWall(1, 0, false),
  decoy,
  hedge: () => hedgeWall(1, 0, false),
  hive,
  hollow: () => hollowWall(1, 0, false),
  keep,
  lantern,
  mistpot,
  oak,
  spikes,
  stone: () => stoneWall(1, 0, false),
};

/** How high the flat top of each wall sits, by layers. */
export const TABLES = new Map<PieceKind, readonly number[]>([
  ["crate", [1.06, 1.74, 2.28]],
  ["hedge", [1.02, 1.44, 1.88]],
  ["hollow", [0.95, 1.36, 1.78]],
  ["stone", [1.3, 1.76, 1.78]],
]);

/** One post of the pen's fence, with the rail that runs on to the next. */
export const fencePost = () =>
  weld([
    skirt(0.28, 12, 0, 0.18),
    part(drum(0.2, 0.26, 1.5, 9), P.wood, { at: [0, 0.74, 0], wobble: 0.05 }),
    part(drum(0.18, 0.18, 0.05, 9), P.woodLight, { at: [0, 1.5, 0], turn: [0.12, 0, 0.08] }),
    part(ring(0.25, 0.045), P.rope, { at: [0, 0.98, 0], turn: [HALF, 0.12, 0], wash: 0.4 }),
    part(ring(0.25, 0.045), P.rope, { at: [0, 0.89, 0], turn: [HALF, -0.1, 0], wash: 0.4 }),
  ]);

const FLAGS = [P.red, P.petal, P.teal, P.gold] as const;

const drop = (t: number) => 1.24 - Math.sin(t * Math.PI) * 0.2;

/** A line of little flags slung over a one-tile gap, along x: sheep run under it. */
export const bunting = () => {
  const line = Array.from({ length: 6 }, (_, i) => {
    const k = (i + 0.5) / 6;

    return part(drum(0.03, 0.03, 0.27, 5), P.rope, {
      at: [(k - 0.5) * 1.5, drop(k), 0],
      turn: [0, 0, HALF + Math.atan2(drop(k + 0.05) - drop(k - 0.05), 0.15)],
      wash: 0,
    });
  });

  const flags = Array.from({ length: 4 }, (_, i) => {
    const k = (i + 0.7) / 4.4;

    return part(cone(0.15, 0.34, 3), FLAGS[i] ?? P.red, {
      at: [(k - 0.5) * 1.5, drop(k) - 0.18, 0],
      scale: [1, 1, 0.2],
      turn: [Math.PI, 0, 0],
      wash: 0.2,
    });
  });

  return weld([...line, ...flags]);
};

const sag = (t: number) => 0.94 - Math.sin(t * Math.PI) * 0.22;

/** A rope slung between two posts two tiles apart, along x. */
export const ropeSpan = () =>
  weld(
    Array.from({ length: 6 }, (_, i) => {
      const k = (i + 0.5) / 6;
      const slope = Math.atan2(sag(k + 0.08) - sag(k - 0.08), 0.32);

      return part(drum(0.05, 0.05, 0.37, 6), P.rope, {
        at: [k * 2, sag(k), 0],
        turn: [0, 0, HALF + slope],
        wash: 0.5,
      });
    }),
  );

export const boulder = () => {
  const parts = [part(crag(1.42, 2), P.stoneDark)];

  for (let i = 0; i < 9; i += 1) {
    const y = 1 - ((i + 0.5) / 9) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.4;
    parts.push(
      part(crag(0.68, i), STONES[i % 4] ?? P.stone, {
        at: [Math.cos(a) * r * 0.92, y * 0.92, Math.sin(a) * r * 0.92],
      }),
    );
  }

  parts.push(...moss(0.62, -0.2, 1.36, 0.1), ...moss(0.4, 1.05, 0.8, 0.5));

  return weld(parts);
};

export const JOINS = ["stone", "hedge", "crate", "hollow", "ivy"] as const;

export type Join = (typeof JOINS)[number];

const joins: Record<Join, () => Parts> = {
  crate: () => [
    ...[-0.5, 0, 0.5].map((z, i) =>
      part(block(1.3, 0.12, 0.44, 0.04), i % 2 ? PINE : PINE_LIGHT, { at: [0, 0.94, z] }),
    ),
    ...[-0.5, 0.5].map((x) =>
      part(block(0.16, 0.07, 1.5, 0.02), IRON, { at: [x, 1.02, 0], wash: 0.3 }),
    ),
    ...[0.24, 0.66].map((y) => part(block(1.3, 0.3, 1.2, 0.04), PINE, { at: [0, y, 0] })),
  ],
  hedge: () => [
    leafy(
      crown(
        [
          { r: 0.42, x: 0, y: 0.56, z: 0.5 },
          { r: 0.46, x: 0, y: 0.6, z: -0.06 },
          { r: 0.42, x: 0, y: 0.54, z: -0.56 },
        ],
        0,
        120,
        0.17,
        8,
      ),
      HEDGE,
    ),
  ],
  hollow: () => [
    ...turned(hayBlock(0, 0, 0, 0.78, 3), 0.05).map((g) => g.scale(0.8, 1, 0.82)),
    ...straws(6, 2, 0.84, 0.4),
  ],
  ivy: () => [
    ...moss(0.42, 0, 0.24, 0.62),
    ...moss(0.5, 0.04, 0.42, 0.05),
    ...moss(0.38, -0.05, 0.3, -0.6),
  ],
  stone: () => [
    part(hewn(0.8, 0.72, 0.9, 4), BRICKS[0], { at: [0, 0.36, 0.36], wash: 0.8 }),
    part(hewn(0.72, 0.84, 0.86, 9), BRICKS[1], { at: [0.03, 0.42, -0.42], wash: 0.8 }),
    ...moss(0.24, 0.02, 0.86, -0.4),
  ],
};

/** What fills the seam between two pieces of a run, so the run reads as one wall. */
export const link = (kind: Join) => weld(joins[kind]());

/** The sheep's own marker stone. */
export const stone = () =>
  weld([
    part(crag(0.42, 3), P.stoneLight, { at: [0, 0.4, 0], scale: [0.9, 1.3, 0.7] }),
    part(ball(0.13, 9), P.gold, { at: [0, 0.6, 0.28], scale: [1.2, 1, 0.5], wash: 0 }),
    part(ball(0.06, 8), P.ink, { at: [0, 0.6, 0.35], wash: 0 }),
  ]);
