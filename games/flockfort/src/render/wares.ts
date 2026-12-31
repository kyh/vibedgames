import * as THREE from "three";

import type { Ability } from "../shared/breeds.ts";
import type { Ware } from "../shared/constants.ts";
import { moss } from "./foliage.ts";
import { PAINT as P } from "./palette.ts";
import { ball, block, cone, crag, drum, part, ring, weld } from "./shapes.ts";

const FUR = "#8460b8";
const FUR_DARK = "#684a99";

const paw = (x: number, y: number, z: number, s: number, pad: string) => [
  part(ball(0.62 * s, 18), FUR, { at: [x, y, z], scale: [1.08, 0.98, 0.7] }),
  part(ball(0.3 * s, 14), pad, {
    at: [x, y - 0.14 * s, z + 0.36 * s],
    scale: [1.15, 0.85, 0.5],
    wash: 0,
  }),
  ...[-0.42, -0.15, 0.15, 0.42].flatMap((dx, i) => {
    const up = (i % 3 ? 0.62 : 0.44) * s;

    return [
      part(ball(0.21 * s, 12), FUR, { at: [x + dx * s, y + up, z + 0.12 * s] }),
      part(ball(0.11 * s, 10), pad, {
        at: [x + dx * s, y + up, z + 0.29 * s],
        scale: [1, 1.1, 0.6],
        wash: 0,
      }),
    ];
  }),
];

const claw = (x: number, lean: number) =>
  part(cone(0.13, 0.62, 9), P.petal, { at: [x, 1.42, 0.2], turn: [0.35, 0, lean], wash: 0.4 });

const pupHead = (x: number, y: number, z: number, k: number) => [
  part(ball(0.8 * k, 18), FUR, { at: [x, y, z], scale: [1.05, 0.95, 0.9] }),
  ...[-1, 1].flatMap((side) => [
    part(cone(0.3 * k, 0.66 * k, 12), FUR, {
      at: [x + side * 0.5 * k, y + 0.8 * k, z],
      scale: [1, 1, 0.6],
      turn: [0, 0, side * -0.32],
    }),
    part(ball(0.2 * k, 12), "#fffaf0", {
      at: [x + side * 0.31 * k, y + 0.15 * k, z + 0.62 * k],
      scale: [0.95, 1.2, 0.5],
      wash: 0,
    }),
    part(ball(0.13 * k, 10), P.ink, {
      at: [x + side * 0.29 * k, y + 0.14 * k, z + 0.71 * k],
      scale: [0.95, 1.25, 0.5],
      wash: 0,
    }),
  ]),
  part(ball(0.28 * k, 14), "#f7e3d2", {
    at: [x, y - 0.21 * k, z + 0.66 * k],
    scale: [1.25, 0.8, 0.7],
  }),
  part(ball(0.1 * k, 8), P.ink, {
    at: [x, y - 0.07 * k, z + 0.85 * k],
    scale: [1.3, 0.85, 0.8],
    wash: 0,
  }),
];

/** What the wolves' shop sells, each as a little painted toy for its card. */
export const WARE_TOYS: Record<Ware, () => ReturnType<typeof weld>> = {
  fangs: () =>
    weld([
      ...[-1, 1].map((side) =>
        part(ring(0.62, 0.13), side < 0 ? "#e98a93" : "#d56f7d", {
          at: [0, 1.05 + side * 0.4, 0],
          scale: [1.1, 1, 0.9],
          turn: [Math.PI / 2 - side * 0.35, 0, 0],
        }),
      ),
      ...[-0.42, -0.15, 0.15, 0.42].flatMap((x, i) => {
        const long = i % 3 ? 0.3 : 0.52;

        return [
          part(cone(0.13, long, 9), P.petal, {
            at: [x, 1.3 - long * 0.4, 0.58 - Math.abs(x) * 0.4],
            turn: [Math.PI, 0, 0],
            wash: 0.5,
          }),
          part(cone(0.12, long * 0.8, 9), P.petal, {
            at: [x, 0.74 + long * 0.3, 0.6 - Math.abs(x) * 0.4],
            wash: 0.5,
          }),
        ];
      }),
    ]),
  frenzy: () =>
    weld([
      ...paw(0, 0.85, 0, 1, "#ff9f9c"),
      claw(-0.46, 0.25),
      claw(-0.16, 0.08),
      claw(0.16, -0.08),
      claw(0.46, -0.25),
    ]),
  paws: () =>
    weld([...paw(-0.42, 0.75, 0, 0.8, "#ff9f9c"), ...paw(0.5, 0.95, 0.25, 0.8, "#ff9f9c")]),
  watch: () =>
    weld([
      part(block(1.2, 1.9, 0.75, 0.28), P.stone, { at: [0, 0.95, 0], wobble: 0.06 }),
      part(ball(0.42, 18), P.petal, { at: [0, 1.22, 0.34], scale: [1.15, 0.8, 0.4], wash: 0 }),
      part(ball(0.23, 14), P.gold, { at: [0, 1.22, 0.47], scale: [1, 1, 0.4], wash: 0 }),
      part(ball(0.12, 12), P.ink, { at: [0, 1.22, 0.55], scale: [0.8, 1.2, 0.4], wash: 0 }),
      ...moss(0.36, 0.28, 1.9, 0.05),
    ]),
};

/** What a wolf can do, each as a little painted toy for its button. */
export const POWER_TOYS: Record<Ability, () => ReturnType<typeof weld>> = {
  bola: () =>
    weld([
      ...[
        [-0.72, 0.5],
        [0.72, 0.62],
        [0.05, 1.75],
      ].flatMap(([x = 0, y = 0]) => [
        part(ball(0.4, 18), P.stone, { at: [x, y, 0] }),
        part(ring(0.4, 0.07), P.gold, { at: [x, y, 0], turn: [0.3, 0.2, 0] }),
        part(drum(0.07, 0.07, 0.8, 8), P.rope, {
          at: [x * 0.5 + 0.01, (y + 1) / 2, 0],
          turn: [0, 0, -Math.atan2(x, y - 1)],
        }),
      ]),
      part(ball(0.16, 12), P.red, { at: [0, 1, 0] }),
    ]),
  charge: () =>
    weld([
      part(drum(0.34, 0.3, 0.85, 14), P.red, { at: [-0.12, 0.95, 0], turn: [0, 0, 0.12] }),
      part(ring(0.34, 0.1), P.petal, { at: [-0.17, 1.36, 0], turn: [Math.PI / 2, 0.12, 0] }),
      part(ball(0.4, 16), P.red, { at: [0.22, 0.42, 0], scale: [1.5, 0.85, 0.95] }),
      part(block(1.25, 0.16, 0.72, 0.07), P.cream, { at: [0.18, 0.1, 0] }),
      ...[0, 1, 2].map((i) =>
        part(ball(0.24 - i * 0.03, 12), P.gold, {
          at: [-0.55 - i * 0.24, 0.72 + i * 0.27, 0],
          scale: [1.7, 0.6, 0.45],
          turn: [0, 0, -0.55],
        }),
      ),
    ]),
  cloak: () =>
    weld([
      part(cone(0.95, 1.7, 16), FUR_DARK, { at: [0, 0.85, 0], scale: [1, 1, 0.8] }),
      part(ball(0.62, 18), FUR_DARK, { at: [0, 1.5, 0.05], scale: [1, 1.05, 0.95] }),
      part(cone(0.3, 0.6, 10), FUR_DARK, { at: [0.1, 2.15, -0.12], turn: [-0.5, 0, -0.35] }),
      part(ball(0.46, 18), "#2b1c3a", { at: [0, 1.46, 0.3], scale: [1, 1.05, 0.75], wash: 0 }),
      part(ball(0.1, 10), P.gold, { at: [-0.17, 1.52, 0.63], scale: [0.85, 1.25, 0.5], wash: 0 }),
      part(ball(0.1, 10), P.gold, { at: [0.17, 1.52, 0.63], scale: [0.85, 1.25, 0.5], wash: 0 }),
      part(ball(0.13, 10), P.gold, { at: [0, 0.93, 0.52] }),
    ]),
  fetch: () =>
    weld([
      part(drum(0.2, 0.2, 1.5, 14), P.petal, { at: [0, 1, 0], turn: [0, 0, -0.85] }),
      ...[-1, 1].flatMap((side) =>
        [-1, 1].map((edge) =>
          part(ball(0.3, 16), P.petal, {
            at: [side * 0.6 + edge * 0.17, 1 + side * 0.53 - edge * 0.2, 0],
          }),
        ),
      ),
      ...[0, 1, 2].map((i) =>
        part(ball(0.2 - i * 0.03, 10), P.gold, {
          at: [-0.95 + i * 0.32, 1.5 + i * 0.26, -0.1],
          scale: [1.9, 0.5, 0.4],
          turn: [0, 0, 0.72],
        }),
      ),
    ]),
  howl: () =>
    weld([
      part(ball(0.72, 22), FUR, { at: [-0.2, 0.7, 0], scale: [1.05, 0.95, 0.9] }),
      part(cone(0.42, 1.1, 16), FUR, { at: [0.28, 1.28, 0.06], turn: [0, 0, -0.62] }),
      part(cone(0.27, 0.75, 14), "#8c2f4c", { at: [0.6, 1.5, 0.22], turn: [0, 0, -0.75] }),
      part(ball(0.15, 12), P.ink, { at: [0.55, 1.88, 0.06], wash: 0 }),
      part(cone(0.26, 0.7, 12), FUR_DARK, { at: [-0.72, 1.18, 0], turn: [0, 0, 0.85] }),
      ...[0.36, 0.62, 0.88].map((r) =>
        part(new THREE.TorusGeometry(r, 0.075, 8, 18, 1.25), P.gold, {
          at: [0.72, 1.75, 0],
          turn: [0, 0, 0.12],
          wash: 0.2,
        }),
      ),
    ]),
  hunt: () =>
    weld([
      ...pupHead(-0.62, 0.55, 0, 0.62),
      ...pupHead(0.62, 0.55, 0, 0.62),
      ...pupHead(0, 1.15, 0.35, 0.72),
    ]),
  nightfall: () =>
    weld([
      ...Array.from({ length: 9 }, (_, i) => {
        const a = 0.75 + (i / 8) * 4.1;
        const wide = Math.sin(((i + 0.7) / 9.4) * Math.PI) * 0.42 + 0.06;

        return part(ball(wide, 16), "#ffe08a", {
          at: [Math.cos(a) * 0.68, 1 + Math.sin(a) * 0.72, 0],
        });
      }),
      ...[
        [0.55, 1.05, 0.2],
        [0.95, 1.62, 0.14],
        [0.98, 0.55, 0.12],
      ].map(([x = 0, y = 0, r = 0]) =>
        part(crag(r, 1, 0), "#cfe0ff", { at: [x, y, 0.1], scale: [1, 1.2, 0.6], wash: 0.2 }),
      ),
    ]),
  pup: () =>
    weld([
      part(ball(0.8, 22), FUR, { at: [0, 0.95, 0], scale: [1.05, 0.95, 0.9] }),
      ...[-1, 1].flatMap((side) => [
        part(cone(0.3, 0.66, 12), FUR, {
          at: [side * 0.5, 1.75, 0],
          scale: [1, 1, 0.6],
          turn: [0, 0, side * -0.32],
        }),
        part(cone(0.17, 0.42, 12), "#ffb0a8", {
          at: [side * 0.49, 1.7, 0.12],
          scale: [1, 1, 0.5],
          turn: [0, 0, side * -0.32],
          wash: 0,
        }),
        part(ball(0.2, 14), "#fffaf0", {
          at: [side * 0.31, 1.1, 0.62],
          scale: [0.95, 1.2, 0.5],
          wash: 0,
        }),
        part(ball(0.13, 12), P.ink, {
          at: [side * 0.29, 1.09, 0.7],
          scale: [0.95, 1.25, 0.5],
          wash: 0,
        }),
        part(ball(0.045, 8), "#ffffff", { at: [side * 0.26, 1.17, 0.77], wash: 0 }),
      ]),
      part(ball(0.28, 16), "#f7e3d2", { at: [0, 0.74, 0.66], scale: [1.25, 0.8, 0.7] }),
      part(ball(0.1, 10), P.ink, { at: [0, 0.88, 0.85], scale: [1.3, 0.85, 0.8], wash: 0 }),
      part(ring(0.7, 0.13), P.gold, { at: [0, 0.4, 0], turn: [Math.PI / 2, 0, 0] }),
    ]),
  quake: () =>
    weld([
      part(crag(0.95, 3, 0), P.stone, { at: [0, 0.95, 0] }),
      part(crag(0.3, 1.4, 0), P.stoneLight, { at: [0.95, 0.24, 0.45] }),
      part(crag(0.22, 2.6, 0), P.stoneDark, { at: [-0.9, 0.18, 0.55] }),
      ...moss(0.42, -0.1, 1.72, 0.1),
    ]),
  rally: () =>
    weld([
      part(drum(0.78, 0.62, 0.95, 20), P.red, { at: [0, 0.62, 0] }),
      part(drum(0.72, 0.78, 0.16, 20), P.cream, { at: [0, 1.14, 0] }),
      part(ring(0.77, 0.08), P.gold, { at: [0, 1.06, 0], turn: [Math.PI / 2, 0, 0] }),
      part(ring(0.64, 0.08), P.gold, { at: [0, 0.2, 0], turn: [Math.PI / 2, 0, 0] }),
      ...[-0.5, 0, 0.5].map((x) =>
        part(drum(0.05, 0.05, 0.85, 6), P.cream, {
          at: [x, 0.62, 0.72 - Math.abs(x) * 0.42],
          turn: [-0.18, 0, x < 0 ? 0.35 : -0.35],
          wash: 0,
        }),
      ),
      ...[-1, 1].flatMap((side) => [
        part(drum(0.06, 0.08, 1, 8), P.woodLight, {
          at: [side * 0.62, 1.62, 0.1],
          turn: [0, 0, side * -0.75],
        }),
        part(ball(0.17, 12), P.wood, { at: [side * 0.26, 1.28, 0.1] }),
      ]),
    ]),
  scent: () =>
    weld([
      part(ball(0.62, 22), "#f7e3d2", { at: [-0.1, 0.62, 0], scale: [1.2, 0.85, 0.85] }),
      part(ball(0.36, 18), P.ink, { at: [-0.1, 0.98, 0.42], scale: [1.3, 0.9, 0.8], wash: 0 }),
      part(ball(0.09, 10), "#ffffff", { at: [-0.24, 1.1, 0.68], scale: [1.4, 0.8, 0.5], wash: 0 }),
      ...[0, 1, 2].flatMap((i) =>
        [0, 1, 2, 3, 4].map((k) =>
          part(ball(0.13 - k * 0.013, 10), "#ff8fae", {
            at: [
              -0.75 + i * 0.68 + Math.sin(k * 1.5 + i) * 0.13,
              1.42 + k * 0.17 + (i === 1 ? 0.12 : 0),
              0.1,
            ],
            wash: 0.2,
          }),
        ),
      ),
    ]),
  slam: () =>
    weld([
      ...paw(0, 1.08, 0.1, 1.08, "#ff9f9c"),
      ...Array.from({ length: 7 }, (_, i) => {
        const a = Math.PI + (i / 6) * Math.PI;

        return part(crag(0.2 + (i % 3) * 0.07, i + 1, 0), i % 2 ? P.stone : P.stoneLight, {
          at: [Math.cos(a) * 1.12, 0.62 + Math.sin(a) * 0.5, 0.15],
        });
      }),
      ...[-0.95, -0.35, 0.35, 0.95].map((x) =>
        part(cone(0.1, 0.52, 6), P.gold, {
          at: [x * 1.25, 0.28 - Math.abs(x) * -0.45, 0.3],
          turn: [0, 0, Math.PI + x * 0.9],
          wash: 0.2,
        }),
      ),
    ]),
};
