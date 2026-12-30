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

/** What the wolves' shop sells, each as a little painted toy for its card. */
export const WARE_TOYS: Record<Ware, () => ReturnType<typeof weld>> = {
  boulder: () =>
    weld([
      part(crag(0.95, 3, 0), P.stone, { at: [0, 0.95, 0] }),
      part(crag(0.3, 1.4, 0), P.stoneLight, { at: [0.95, 0.24, 0.45] }),
      part(crag(0.22, 2.6, 0), P.stoneDark, { at: [-0.9, 0.18, 0.55] }),
      ...moss(0.42, -0.1, 1.72, 0.1),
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
  gallop: () =>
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
  paws: () =>
    weld([...paw(-0.42, 0.75, 0, 0.8, "#ff9f9c"), ...paw(0.5, 0.95, 0.25, 0.8, "#ff9f9c")]),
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
  stone: () =>
    weld([
      part(block(1.2, 1.9, 0.75, 0.28), P.stone, { at: [0, 0.95, 0], wobble: 0.06 }),
      part(ball(0.42, 18), P.petal, { at: [0, 1.22, 0.34], scale: [1.15, 0.8, 0.4], wash: 0 }),
      part(ball(0.23, 14), P.gold, { at: [0, 1.22, 0.47], scale: [1, 1, 0.4], wash: 0 }),
      part(ball(0.12, 12), P.ink, { at: [0, 1.22, 0.55], scale: [0.8, 1.2, 0.4], wash: 0 }),
      ...moss(0.36, 0.28, 1.9, 0.05),
    ]),
};
