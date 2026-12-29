import * as THREE from "three";

import type { PieceKind } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";
import { PAINT as P } from "./palette.ts";
import { moss, skirt } from "./foliage.ts";
import { ball, block, cone, crag, drum, hewn, part, ring, weld } from "./shapes.ts";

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

const stacked = () =>
  weld([
    ...turned([...hayBlock(-0.49, 0, 0, 0.72, 4), ...hayBlock(0.49, 0, 0, 0.68, 5)], HALF),
    ...turned(hayBlock(-0.42, 0.04, 0.68, 0.62, 1), 0.06),
    ...straws(9, 4, 0.76, 0.5).map((g) => g.translate(0.46, 0, 0)),
    part(ball(0.42, 9), P.hayLight, { at: [0.5, 0.72, 0.02], scale: [1, 0.62, 1.6], wobble: 0.08 }),
    ...straws(9, 3, 0.1, 1.22),
    skirt(0.97, 54, 0.9),
  ]);

const bale = (wear: Wear = 0) => {
  const across = turned(
    [
      ...(wear < 2 ? hayBlock(0.08, 0, 0.7, 0.66, 3) : []),
      ...(wear < 1 ? hayBlock(-0.72, 0.1, 0.7, 0.46, 4) : []),
    ],
    HALF,
  );

  const parts: Parts = [
    ...hayBlock(-0.49, 0, 0, 0.7, 2),
    ...hayBlock(0.49, 0, 0, 0.74, 1),
    ...across,
  ];

  const top = [1.24, 1, 0.72][wear] ?? 1;
  parts.push(
    ...straws(3 + wear * 3, wear * 5 + 2, top, 0.7),
    ...straws(9 + wear * 6, 6, 0.1, 1.22),
    skirt(0.97, 54, 0.9),
  );

  return weld(parts);
};

const log = (r: number, long: number, at: readonly [number, number, number], along: boolean) => {
  const [x, y, z] = at;
  const turn = along ? ([0, 0, HALF] as const) : ([HALF, 0, 0] as const);
  const parts = [part(drum(r, r, long, 9), P.wood, { at, turn, wobble: 0.03 })];

  for (const side of [-1, 1]) {
    const d = (long / 2 + 0.01) * side;
    const end = [x + (along ? d : 0), y, z + (along ? 0 : d)] as const;
    parts.push(
      part(drum(r * 0.86, r * 0.86, 0.05, 9), P.woodLight, { at: end, turn, wash: 0.3 }),
      part(drum(r * 0.46, r * 0.46, 0.08, 9), P.wood, { at: end, turn, wash: 0 }),
      part(drum(r * 0.2, r * 0.2, 0.1, 9), P.woodLight, { at: end, turn, wash: 0 }),
    );
  }

  return parts;
};

const timber = (wear: Wear = 0) => {
  const parts: Parts = [
    ...[-0.62, 0, 0.62].flatMap((z) => log(0.31, 1.9, [0, 0.31, z], true)),
    ...[-0.31, 0.31].slice(wear > 1 ? 1 : 0).flatMap((z) => log(0.31, 1.84, [0.04, 0.86, z], true)),
    ...(wear === 0 ? log(0.3, 1.76, [-0.04, 1.4, 0.02], true) : []),
    ...[-0.9, 0.9].flatMap((z) =>
      [-0.5, 0.5].map((x) =>
        part(drum(0.07, 0.1, 1.3, 6), P.woodDark, { at: [x, 0.62, z], turn: [z * -0.1, 0, 0] }),
      ),
    ),
    skirt(0.96, 50, 0.9),
  ];

  for (let i = 0; i < wear * 5; i += 1) {
    parts.push(
      part(cone(0.08, 0.5, 4), P.woodLight, {
        at: [Math.cos(i * 2.1) * 0.9, 0.12, Math.sin(i * 2.1) * 0.95],
        turn: [HALF, i, 0],
      }),
    );
  }

  return weld(parts);
};

const lopped = () =>
  weld([
    ...log(0.36, 1.9, [0, 0.36, -0.5], true),
    ...log(0.27, 1.82, [0.05, 0.27, 0.12], true),
    ...log(0.3, 1.94, [-0.03, 0.3, 0.66], true),
    ...log(0.34, 1.7, [-0.08, 0.92, -0.18], true),
    ...log(0.24, 1.3, [0.24, 0.78, 0.44], true),
    part(drum(0.09, 0.13, 0.5, 7), P.wood, { at: [-0.42, 1.36, -0.1], turn: [0.35, 0, 0.3] }),
    part(drum(0.08, 0.08, 0.05, 7), P.woodLight, {
      at: [-0.5, 1.6, -0.01],
      turn: [0.35, 0, 0.3],
    }),
    ...[-0.9, 0.9].map((z) =>
      part(drum(0.07, 0.1, 1.1, 6), P.woodDark, { at: [z * 0.4, 0.52, z], turn: [z * -0.1, 0, 0] }),
    ),
    ...moss(0.34, 0.3, 1.02, 0.42),
    skirt(0.96, 50, 0.9),
  ]);

const STONES = ["#b2b3c1", "#c3c3cc", "#a3a3b6", "#babac5"] as const;

type Hewn = readonly [x: number, y: number, z: number, w: number, h: number, d: number];

const LAID: Hewn[][] = [
  [
    [0, 0.36, 0.5, 1.9, 0.76, 0.94],
    [-0.5, 0.36, -0.5, 0.96, 0.76, 0.94],
    [0.5, 0.33, -0.5, 0.94, 0.7, 0.98],
  ],
  [
    [-0.48, 1.04, 0.06, 0.94, 0.66, 1.42],
    [0.46, 0.98, 0.1, 0.86, 0.62, 1.3],
  ],
  [[0.06, 1.58, 0.06, 1.2, 0.5, 0.94]],
];

const TUMBLED: Hewn[][] = [
  [
    [-0.42, 0.4, 0.48, 1.14, 0.84, 0.96],
    [0.56, 0.3, 0.5, 0.8, 0.62, 0.9],
    [0.1, 0.36, -0.5, 1.86, 0.76, 0.96],
  ],
  [
    [0.4, 0.98, 0.04, 1.14, 0.74, 1.36],
    [-0.52, 1, 0.02, 0.76, 0.52, 1.2],
  ],
  [[-0.5, 1.4, 0.1, 0.74, 0.4, 0.8]],
];

const cobble = (wear: Wear = 0, laid = LAID) => {
  const parts: Parts = [skirt(0.99, 52, 0.7)];

  for (const [row, course] of laid.slice(0, 3 - wear).entries()) {
    for (const [i, [x, y, z, w, h, d]] of course.entries()) {
      parts.push(
        part(hewn(w, h, d, i * 3.1 + row * 7.3 + 26), STONES[(i * 3 + row + 2) % 4] ?? P.stone, {
          at: [x, y, z],
          turn: [0, (((i * 5 + row) % 5) - 2) * 0.05, ((i % 3) - 1) * 0.04],
          wash: 0.8,
        }),
      );
    }
  }

  parts.push(...moss(0.2, 0.86, 0.68, 0.86));

  for (let i = 0; i < wear * 4; i += 1) {
    parts.push(
      part(crag(0.2, i, 0), STONES[i % 4] ?? P.stone, {
        at: [Math.cos(i * 2.4) * 1.05, 0.1, Math.sin(i * 2.4) * 1.05],
      }),
    );
  }

  return weld(parts);
};

const shingles = (side: number, wear: Wear) => {
  const parts: Parts = [];

  for (let row = 0; row < 4; row += 1) {
    for (let i = 0; i < 5; i += 1) {
      const lost = wear > 0 && (i * 3 + row * 5 + (side > 0 ? 1 : 4)) % 7 < wear * 2;

      if (!lost) {
        parts.push(
          part(block(0.74, 0.17, 0.86, 0.08), (i + row) % 3 ? P.red : P.redLight, {
            at: [
              side * (1.92 - row * 0.52),
              1.62 + row * 0.42,
              (i - 2) * 0.79 + (row % 2 ? 0.1 : -0.1),
            ],
            turn: [0, 0, side * -0.62],
            wobble: 0.02,
          }),
        );
      }
    }
  }

  return parts;
};

const barn = (wear: Wear = 0) => {
  const parts: Parts = [
    part(block(3.5, 0.5, 3.5, 0.18), P.stone, { at: [0, 0.22, 0], wobble: 0.04 }),
    part(block(3.2, 1.6, 3.2, 0.12), P.cream, { at: [0, 1, 0] }),
    part(block(1.9, 1, 3.1, 0.3), P.cream, { at: [0, 2.1, 0] }),
    part(block(1, 0.9, 3.16, 0.2), P.cream, { at: [0, 2.6, 0] }),
    part(block(1.4, 1.34, 0.18, 0.1), P.woodDark, { at: [0, 0.84, 1.62] }),
    part(block(1.16, 1.12, 0.2, 0.08), P.wood, { at: [0, 0.82, 1.68] }),
    part(block(0.14, 1.36, 0.1, 0.04), P.cream, { at: [0, 0.82, 1.8], turn: [0, 0, 0.78] }),
    part(block(0.14, 1.36, 0.1, 0.04), P.cream, { at: [0, 0.82, 1.8], turn: [0, 0, -0.78] }),
    part(drum(0.34, 0.34, 0.14, 14), P.woodDark, { at: [0, 2.24, 1.58], turn: [HALF, 0, 0] }),
    part(drum(0.25, 0.25, 0.18, 14), P.gold, { at: [0, 2.24, 1.6], turn: [HALF, 0, 0], wash: 0 }),
  ];

  for (const x of [-1.6, 1.6]) {
    for (const z of [-1.6, 1.6]) {
      parts.push(part(block(0.3, 1.7, 0.3, 0.08), P.wood, { at: [x, 1, z], wobble: 0.03 }));
    }
  }

  parts.push(...shingles(-1, wear), ...shingles(1, wear));

  for (let i = 0; i < 5 - wear; i += 1) {
    parts.push(
      part(drum(0.2, 0.24, 0.82, 8), i % 2 ? P.gold : "#ffcf62", {
        at: [0, 3.18, (i - 2) * 0.78],
        turn: [HALF, 0, 0],
      }),
    );
  }

  parts.push(skirt(1.86, 90, 0.9));

  return weld(parts);
};

const post = () =>
  weld([
    skirt(0.4, 18),
    part(drum(0.3, 0.36, 1.15, 9), P.wood, { at: [0, 0.56, 0], wobble: 0.04 }),
    part(drum(0.27, 0.27, 0.05, 9), P.woodLight, { at: [0, 1.15, 0], turn: [0.1, 0, 0.06] }),
    part(drum(0.14, 0.14, 0.06, 9), P.wood, { at: [0, 1.16, 0], turn: [0.1, 0, 0.06], wash: 0 }),
    part(ring(0.35, 0.05), P.rope, { at: [0, 0.72, 0], turn: [HALF, 0.1, 0], wash: 0.4 }),
    part(ring(0.35, 0.05), P.rope, { at: [0, 0.83, 0], turn: [HALF, -0.08, 0], wash: 0.4 }),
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

const chime = () => {
  const parts: Parts = [
    part(crag(0.95, 4), P.stone, { at: [0, 0.06, 0], scale: [1.05, 0.34, 1.05] }),
    part(block(2, 0.2, 0.3, 0.09), P.wood, { at: [0, 2.24, 0], wobble: 0.05 }),
    part(block(1.5, 0.13, 0.22, 0.06), P.woodDark, { at: [0, 2.02, 0], wobble: 0.03 }),
  ];

  for (const x of [-0.66, 0.66]) {
    parts.push(part(drum(0.1, 0.15, 2, 8), P.wood, { at: [x, 1.18, 0], wobble: 0.04 }));
  }

  for (const [i, x] of [-0.36, 0.02, 0.38].entries()) {
    const h = 0.3 + ((i * 2) % 3) * 0.13;
    parts.push(
      part(drum(0.02, 0.02, h, 4), P.rope, { at: [x, 1.98 - h / 2, 0] }),
      part(drum(0.07, 0.19, 0.34, 10), P.gold, { at: [x, 1.84 - h, 0] }),
      part(ball(0.07, 8), P.clay, { at: [x, 1.64 - h, 0] }),
    );
  }

  return weld(parts);
};

const honey = () => {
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

const hollow = () => {
  const parts = [bale()];

  for (let i = 0; i < 4; i += 1) {
    const a = i * HALF;
    const at = (d: number, y: number) => [Math.sin(a) * d, y, Math.cos(a) * d] as const;
    parts.push(
      part(drum(0.46, 0.46, 0.1, 16), P.hayDark, { at: at(0.93, 0.46), turn: [HALF, 0, -a] }),
      part(drum(0.37, 0.37, 0.12, 16), "#5d3a4c", {
        at: at(0.95, 0.44),
        turn: [HALF, 0, -a],
        wash: 0,
      }),
    );
  }

  parts.push(
    part(ball(0.18, 9), P.crown, { at: [0.1, 1.38, 0.2], scale: [1.4, 0.4, 1.2] }),
    part(ball(0.12, 9), P.petal, { at: [0.12, 1.46, 0.22], scale: [1, 0.5, 1] }),
  );

  return weld(parts);
};

/** Every fort piece as one painted geometry, its foot at the origin. */
export const TOYS: Record<PieceKind, (wear?: Wear) => ReturnType<typeof weld>> = {
  bale,
  barn,
  chime,
  clover,
  cobble,
  hollow,
  honey,
  lantern,
  post,
  timber,
};

/** Second cuts of the wall pieces, so a run of them never repeats one stamp. */
export const OTHERS = new Map<PieceKind, () => ReturnType<typeof weld>>([
  ["bale", stacked],
  ["cobble", () => cobble(0, TUMBLED)],
  ["timber", lopped],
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

/** What fills the seam between two pieces of a run, so the run reads as one wall. */
export const link = (kind: "bale" | "timber" | "cobble" | "ivy") => {
  if (kind === "ivy") {
    return weld([
      ...moss(0.42, 0, 0.24, 0.62),
      ...moss(0.5, 0.04, 0.42, 0.05),
      ...moss(0.38, -0.05, 0.3, -0.6),
    ]);
  }

  if (kind === "bale") {
    return weld([
      ...turned(hayBlock(0, 0, 0, 0.78, 3), 0.05).map((g) => g.scale(0.8, 1, 0.82)),
      ...straws(6, 2, 0.84, 0.4),
    ]);
  }

  if (kind === "timber") {
    return weld([
      ...log(0.24, 1.7, [-0.05, 0.24, -0.28], true),
      ...log(0.24, 1.6, [0.06, 0.24, 0.3], true),
      ...log(0.22, 1.5, [0, 0.66, 0.02], true),
    ]);
  }

  return weld([
    part(hewn(0.8, 0.72, 0.9, 4), STONES[0], { at: [0, 0.36, 0.36], wash: 0.8 }),
    part(hewn(0.72, 0.84, 0.86, 9), STONES[1], { at: [0.03, 0.42, -0.42], wash: 0.8 }),
    ...moss(0.24, 0.02, 0.86, -0.4),
  ]);
};

/** The sheep's own marker stone. */
export const stone = () =>
  weld([
    part(crag(0.42, 3), P.stoneLight, { at: [0, 0.4, 0], scale: [0.9, 1.3, 0.7] }),
    part(ball(0.13, 9), P.gold, { at: [0, 0.6, 0.28], scale: [1.2, 1, 0.5], wash: 0 }),
    part(ball(0.06, 8), P.ink, { at: [0, 0.6, 0.35], wash: 0 }),
  ]);
