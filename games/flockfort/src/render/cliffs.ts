import * as THREE from "three";

import { seeded } from "../shared/random.ts";
import type { Relief } from "../sim/relief.ts";
import { Tier } from "./brows.ts";
import type { Brow } from "./brows.ts";
import { PAINT as P } from "./palette.ts";
import { drum, hewn, part, weld } from "./shapes.ts";
import { Sheet } from "./sheet.ts";

const WHITE = new THREE.Color("#ffffff");
const DEEP = new THREE.Color("#5d5674");
const BACK = [0, 1] as const;

const LIP = [
  { down: 0.02, out: -0.3 },
  { down: -0.03, out: -0.06 },
  { down: 0.04, out: 0.2 },
  { down: 0.17, out: 0.27 },
] as const;

const COURSES = [
  { foot: -0.06, high: 0.64, out: 0.7, wide: 1.25 },
  { foot: 0.46, high: 0.58, out: 0.58, wide: 1.02 },
] as const;

const TONES = [P.stone, P.stoneLight, "#b3a9ae", P.stone, P.stoneDark, "#bdb6bd"] as const;

/** Where the front of a cliff's stone stands, how it is turned and how large it is. */
export interface Slab {
  x: number;
  y: number;
  z: number;
  turn: number;
  wide: number;
  high: number;
  deep: number;
}

const loft = (
  sheet: Sheet,
  loop: Brow[],
  rows: number,
  place: (b: Brow, row: number) => readonly [out: number, y: number],
  tone: THREE.Color,
) => {
  const first = sheet.count;

  for (const b of loop) {
    for (let r = 0; r < rows; r += 1) {
      const [out, y] = place(b, r);
      sheet.spot(b.x + b.nx * out, y, b.z + b.nz * out, tone);
    }
  }

  for (let i = 0; i < loop.length; i += 1) {
    const [a, b] = [first + i * rows, first + ((i + 1) % loop.length) * rows];

    for (let r = 0; r < rows - 1; r += 1) {
      sheet.quad(a + r, b + r, a + r + 1, b + r + 1);
    }
  }
};

const lip = (b: Brow, row: number) => {
  const { down, out } = LIP[LIP.length - 1 - row] ?? LIP[0];
  const drop = Math.min(1, (b.top - b.foot) / 0.5);
  const hem = 0.5 + Math.abs(Math.sin(b.along * 2.6 + Math.sin(b.along * 0.9) * 1.4)) * 1.5;

  return [out > 0 ? out * drop : out, b.top - down * hem * drop] as const;
};

const back = (b: Brow, row: number) => [0.02, row === 0 ? b.foot - 0.05 : b.top - 0.02] as const;

const wallUp = (tier: Tier, loop: Brow[], rng: () => number) => {
  const slabs: Slab[] = [];
  const long = (loop.at(-1)?.along ?? 0) + 0.2;

  for (const { foot, high, out, wide } of COURSES) {
    const many = Math.max(4, Math.round(long / wide));

    for (let i = 0; i < many; i += 1) {
      const along = ((i + (rng() - 0.5) * 0.4) / many + 1) % 1;
      const b = loop[Math.floor(along * loop.length)];
      const drop = b ? b.top - b.foot : 0;

      if (b && drop > (foot > 0 ? 0.7 : 0.18)) {
        const grown = 0.9 + rng() * 0.32;
        const jut = tier.farFrom(b.x + b.nx * out, b.z + b.nz * out) - out;
        const front = out - Math.max(0, jut) + (rng() - 0.5) * 0.12;
        slabs.push({
          deep: 0.62 + rng() * 0.24,
          high: high * drop * grown,
          turn: Math.atan2(b.nx, b.nz) + (rng() - 0.5) * 0.34,
          wide: (long / many) * (1.02 + rng() * 0.26),
          x: b.x + b.nx * front,
          y: b.foot + foot * drop,
          z: b.z + b.nz * front,
        });
      }
    }
  }

  return slabs;
};

/** The stones cliffs are built from, each one tile big with its foot on the ground. */
export const slabStones = () =>
  TONES.map((tone, i) =>
    part(hewn(1, 1, 1, i * 2.7 + 1.3), tone, { at: [0, 0.5, -0.5], wash: 0.8 }),
  );

/** A worn log set across a ramp as a step. */
export const stepLog = () =>
  weld([
    part(drum(0.15, 0.15, 3.5, 9), P.wood, {
      at: [0, -0.05, 0],
      turn: [0, 0, Math.PI / 2],
      wash: 0.8,
      wobble: 0.03,
    }),
    ...[-1, 1].map((side) =>
      part(drum(0.155, 0.155, 0.05, 9), P.woodLight, {
        at: [side * 1.76, -0.05, 0],
        turn: [0, 0, Math.PI / 2],
        wash: 0.2,
      }),
    ),
  ]);

/** Where the steps of a map's ramps lie. */
export const stepsOf = (relief: Relief) =>
  relief.ramps.flatMap(({ deep, dx, dy, wide, x, y }) => {
    const [w, h] = dx === 0 ? [wide, deep] : [deep, wide];

    return [0.14, 0.38, 0.62, 0.86].map((k) => ({
      size: 1,
      turn: Math.atan2(-dx, -dy),
      x: x + w / 2 + dx * (k - 0.5) * deep,
      z: y + h / 2 + dy * (k - 0.5) * deep,
    }));
  });

/** The hills of a map: grass tops with a hanging lip, the dark behind the stones, and the stones. */
export const cutHills = (relief: Relief, seed: number) => {
  const rng = seeded(seed + 97);
  const lawn = new Sheet();
  const dark = new Sheet();
  const brows: Brow[] = [];
  const slabs: Slab[] = [];

  for (const level of [1, 2]) {
    const tier = new Tier(relief, level);

    for (let i = 0; i < tier.tops.length; i += 3) {
      const from = lawn.count;

      for (const [x, z] of tier.tops.slice(i, i + 3)) {
        lawn.spot(x, tier.topAt(x, z), z, WHITE);
      }

      lawn.tri(from, from + 1, from + 2);
    }

    for (const loop of tier.loops) {
      brows.push(...loop);
      loft(lawn, loop, LIP.length, lip, WHITE);
      loft(dark, loop, BACK.length, back, DEEP);
      slabs.push(...wallUp(tier, loop, rng));
    }
  }

  return { brows, dark: dark.done(), lawn: lawn.done(true), slabs };
};
