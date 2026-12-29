import type { PieceKind } from "../shared/constants.ts";
import { PAINT as P } from "./palette.ts";
import { ball, block, cone, drum, part, ring, weld } from "./shapes.ts";

const bale = () =>
  weld([
    part(block(1.72, 1.1, 1.72, 0.26), P.hay, { at: [0, 0.56, 0] }),
    part(block(1.8, 0.16, 1.8, 0.08), P.hayDark, { at: [0, 0.36, 0] }),
    part(block(1.8, 0.16, 1.8, 0.08), P.hayDark, { at: [0, 0.8, 0] }),
    part(ball(0.17), P.cream, { at: [0.5, 1.12, 0.5], scale: [1, 0.5, 1] }),
    part(cone(0.13, 0.34, 6), P.hayDark, { at: [-0.4, 1.2, 0.2], turn: [0.3, 0, 0.5] }),
    part(cone(0.12, 0.3, 6), P.hayDark, { at: [0.2, 1.2, -0.45], turn: [-0.5, 0, -0.2] }),
  ]);

const post = () =>
  weld([
    part(drum(0.34, 0.4, 0.95), P.wood, { at: [0, 0.48, 0] }),
    part(ball(0.35), P.cream, { at: [0, 0.96, 0], scale: [1, 0.55, 1] }),
    part(ring(0.38, 0.06), P.red, { at: [0, 0.6, 0], turn: [Math.PI / 2, 0, 0] }),
  ]);

const lantern = () =>
  weld([
    part(drum(0.3, 0.42, 0.3), P.stone, { at: [0, 0.15, 0] }),
    part(drum(0.1, 0.14, 1.6), P.woodDark, { at: [0, 1, 0] }),
    part(ball(0.34), "#ffe48a", { at: [0, 1.95, 0] }),
    part(cone(0.42, 0.36), P.teal, { at: [0, 2.32, 0] }),
    part(ring(0.33, 0.05), P.teal, { at: [0, 1.95, 0], turn: [Math.PI / 2, 0, 0] }),
  ]);

const clover = () => {
  const parts = [
    part(block(1.8, 0.34, 1.8, 0.14), P.woodDark, { at: [0, 0.18, 0] }),
    part(block(1.56, 0.3, 1.56, 0.12), "#6b4630", { at: [0, 0.27, 0] }),
  ];

  for (const [x, z, h] of [
    [-0.42, -0.4, 0.75],
    [0.42, -0.32, 0.62],
    [-0.3, 0.42, 0.58],
    [0.45, 0.42, 0.8],
  ] as const) {
    parts.push(part(drum(0.05, 0.06, h), P.leaf, { at: [x, 0.35 + h / 2, z] }));

    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      parts.push(
        part(ball(0.19), i % 2 ? P.leafLight : P.leaf, {
          at: [x + Math.cos(a) * 0.17, 0.38 + h, z + Math.sin(a) * 0.17],
          scale: [1, 0.45, 1],
        }),
      );
    }

    parts.push(part(ball(0.1), P.gold, { at: [x, 0.48 + h, z] }));
  }

  return weld(parts);
};

const chime = () => {
  const parts = [
    part(block(1.7, 0.26, 1.7, 0.12), P.stone, { at: [0, 0.13, 0] }),
    part(block(1.66, 0.22, 0.4, 0.1), P.red, { at: [0, 2.05, 0] }),
    part(cone(0.24, 0.3), P.cream, { at: [0, 2.3, 0] }),
  ];

  for (const x of [-0.66, 0.66]) {
    parts.push(part(drum(0.12, 0.16, 1.8), P.red, { at: [x, 1.1, 0] }));
  }

  for (const [i, x] of [-0.36, 0, 0.36].entries()) {
    const h = 0.5 + i * 0.16;
    parts.push(
      part(drum(0.12, 0.17, h), P.gold, { at: [x, 1.9 - h / 2, 0] }),
      part(ball(0.09), P.cream, { at: [x, 1.86 - h, 0] }),
    );
  }

  return weld(parts);
};

const honey = () => {
  const parts = [
    part(block(1.7, 0.4, 1.7, 0.14), P.woodDark, { at: [0, 0.2, 0] }),
    part(block(0.16, 0.16, 1.5, 0.06), P.wood, { at: [0, 1.75, 0.2], turn: [0.5, 0, 0] }),
    part(ball(0.28), P.wood, { at: [0, 1.36, 0.86], scale: [1, 0.6, 1] }),
    part(ball(0.2), "#ffb01f", { at: [0, 1.5, 0.86] }),
    part(ball(0.17), P.ink, { at: [0, 0.78, 0.62], scale: [1, 1, 0.5] }),
  ];

  for (const [i, r] of [0.66, 0.72, 0.62, 0.42].entries()) {
    parts.push(
      part(ring(r - 0.16, 0.2), i % 2 ? P.gold : "#e89a2a", {
        at: [0, 0.55 + i * 0.28, 0],
        turn: [Math.PI / 2, 0, 0],
      }),
      part(drum(r - 0.1, r - 0.1, 0.3), P.gold, { at: [0, 0.55 + i * 0.28, 0] }),
    );
  }

  return weld(parts);
};

const timber = () => {
  const parts = [
    part(block(1.4, 1.1, 1.4, 0.1), "#8a5530", { at: [0, 0.58, 0] }),
    part(cone(1.36, 0.8, 4), P.teal, { at: [0, 1.62, 0], turn: [0, Math.PI / 4, 0] }),
    part(ball(0.16), P.cream, { at: [0, 2.04, 0] }),
    part(block(0.5, 0.74, 0.1, 0.05), P.cream, { at: [0, 0.42, 0.88] }),
  ];

  for (let i = 0; i < 4; i += 1) {
    for (const side of [-0.72, 0.72]) {
      const color = i % 2 ? P.wood : "#d79c60";
      const y = 0.18 + i * 0.29;
      parts.push(
        part(drum(0.15, 0.15, 1.8, 10), color, { at: [0, y, side], turn: [0, 0, Math.PI / 2] }),
        part(drum(0.15, 0.15, 1.8, 10), color, {
          at: [side, y + 0.1, 0],
          turn: [Math.PI / 2, 0, 0],
        }),
      );
    }
  }

  return weld(parts);
};

const cobble = () => {
  const parts = [
    part(block(1.5, 1.2, 1.5, 0.12), P.stoneDark, { at: [0, 0.6, 0] }),
    part(cone(1.36, 0.72, 4), P.deep, { at: [0, 1.6, 0], turn: [0, Math.PI / 4, 0] }),
    part(block(0.5, 0.7, 0.12, 0.05), P.woodDark, { at: [0, 0.4, 0.84] }),
  ];

  for (let row = 0; row < 3; row += 1) {
    for (let i = 0; i < 12; i += 1) {
      const side = Math.floor(i / 3);
      const along = ((i % 3) - 1 + (row % 2) * 0.2) * 0.54;
      const face = side < 2 ? 0.74 : -0.74;
      const [x, z] = side % 2 === 0 ? [along, face] : [face, along];
      parts.push(
        part(ball(0.26), (i + row) % 3 ? P.stone : "#b9c7d0", {
          at: [x, 0.24 + row * 0.38, z],
          scale: [1, 0.72, 1],
        }),
      );
    }
  }

  return weld(parts);
};

const barn = () =>
  weld([
    part(block(3.5, 1.9, 3.3, 0.24), P.cream, { at: [0, 0.95, 0] }),
    part(block(3.7, 0.3, 3.5, 0.12), P.wood, { at: [0, 0.16, 0] }),
    part(block(2.6, 0.42, 3.8, 0.18), P.red, { at: [-1.02, 2.3, 0], turn: [0, 0, 0.62] }),
    part(block(2.6, 0.42, 3.8, 0.18), P.red, { at: [1.02, 2.3, 0], turn: [0, 0, -0.62] }),
    part(block(0.5, 0.36, 3.9, 0.16), "#ff8a5a", { at: [0, 3.02, 0] }),
    part(cone(1.6, 1.3, 3), P.cream, {
      at: [0, 2.24, 0],
      scale: [1, 1, 0.92],
      turn: [0, Math.PI, 0],
    }),
    part(block(1.2, 1.3, 0.2, 0.12), P.red, { at: [0, 0.72, 1.66] }),
    part(block(0.16, 1.5, 0.12, 0.05), P.cream, { at: [0, 0.72, 1.78], turn: [0, 0, 0.72] }),
    part(block(0.16, 1.5, 0.12, 0.05), P.cream, { at: [0, 0.72, 1.78], turn: [0, 0, -0.72] }),
    part(ball(0.26), P.gold, { at: [0, 1.92, 1.66], scale: [1, 1, 0.4] }),
  ]);

const hollow = () => {
  const parts = [
    part(block(1.72, 1.2, 1.72, 0.26), P.hay, { at: [0, 0.6, 0] }),
    part(block(1.8, 0.16, 1.8, 0.08), P.hayDark, { at: [0, 0.98, 0] }),
    part(ball(0.2), P.leafLight, { at: [0, 1.26, 0], scale: [1.4, 0.5, 1.4] }),
  ];

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    const at = (d: number, y: number) => [Math.sin(a) * d, y, Math.cos(a) * d] as const;
    parts.push(
      part(drum(0.5, 0.5, 0.12), P.leaf, { at: at(0.86, 0.42), turn: [Math.PI / 2, 0, -a] }),
      part(drum(0.4, 0.4, 0.14), "#5b3620", { at: at(0.88, 0.4), turn: [Math.PI / 2, 0, -a] }),
    );
  }

  return weld(parts);
};

/** Every fort piece as one painted geometry, its foot at the origin. */
export const TOYS: Record<PieceKind, () => ReturnType<typeof weld>> = {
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

export const tree = () =>
  weld([
    part(drum(0.2, 0.32, 1), P.bark, { at: [0, 0.5, 0] }),
    part(ball(0.95), P.leaf, { at: [0, 1.5, 0], scale: [1, 0.82, 1] }),
    part(ball(0.74), "#56b86d", { at: [0.08, 2.25, 0.04], scale: [1, 0.84, 1] }),
    part(ball(0.48), P.leafLight, { at: [0, 2.9, 0] }),
    part(ball(0.12), P.red, { at: [0.7, 1.75, 0.5] }),
    part(ball(0.12), P.red, { at: [-0.45, 2.3, 0.62] }),
  ]);

export const rock = () =>
  weld([
    part(ball(0.92), P.stone, { at: [-0.1, 0.42, 0], scale: [1, 0.82, 0.95] }),
    part(ball(0.58), "#b3c2cc", { at: [0.48, 0.3, 0.42] }),
    part(ball(0.5), P.deep, { at: [-0.2, 1.02, -0.05], scale: [1.3, 0.35, 1.2] }),
  ]);

export const fencePost = () =>
  weld([
    part(drum(0.34, 0.38, 1.3), P.cream, { at: [0, 0.65, 0] }),
    part(ball(0.36), P.red, { at: [0, 1.36, 0], scale: [1, 0.7, 1] }),
  ]);

export const hedge = () =>
  weld([
    part(block(2.1, 1.1, 1.1, 0.42), P.deep, { at: [-0.95, 0.5, 0] }),
    part(block(2.1, 1.25, 1.2, 0.46), "#54a567", { at: [0.95, 0.56, 0.05] }),
    part(ball(0.13), P.cream, { at: [-0.6, 1.05, 0.25] }),
    part(ball(0.12), P.red, { at: [0.9, 1.2, 0.2] }),
  ]);

export const tuft = () =>
  weld([
    part(cone(0.09, 0.4, 5), P.deep, { at: [0, 0.2, 0] }),
    part(cone(0.08, 0.3, 5), "#79c574", { at: [0.13, 0.14, 0.04], turn: [0, 0, -0.4] }),
    part(cone(0.08, 0.3, 5), "#79c574", { at: [-0.12, 0.14, -0.03], turn: [0, 0, 0.4] }),
  ]);

export const daisy = () =>
  weld([
    part(drum(0.03, 0.03, 0.22, 5), P.deep, { at: [0, 0.11, 0] }),
    part(ball(0.13), P.cream, { at: [0, 0.24, 0], scale: [1, 0.4, 1] }),
    part(ball(0.06), P.gold, { at: [0, 0.29, 0] }),
  ]);

export const boulder = () => part(ball(1.7), P.stoneDark, { at: [0, 1.4, 0], scale: [1, 0.9, 1] });

export const stone = () =>
  weld([
    part(block(0.7, 1, 0.5, 0.2), P.stone, { at: [0, 0.5, 0] }),
    part(ball(0.18), P.gold, { at: [0, 0.68, 0.24], scale: [1.3, 1, 0.5] }),
    part(ball(0.09), P.ink, { at: [0, 0.68, 0.32] }),
  ]);

export const puff = () => {
  const parts = [part(ball(0.34), "#fffaf0", { at: [0, 0.6, 0] })];

  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    parts.push(
      part(ball(0.2), "#fff3dc", {
        at: [Math.cos(a) * 0.3, 0.55 + Math.sin(a * 2) * 0.08, Math.sin(a) * 0.3],
      }),
    );
  }

  parts.push(
    part(ball(0.06), P.ink, { at: [-0.12, 0.68, 0.46] }),
    part(ball(0.06), P.ink, { at: [0.12, 0.68, 0.46] }),
  );

  return weld(parts);
};
