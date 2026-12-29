import type { PieceKind } from "../shared/constants.ts";
import { PAINT as P } from "./palette.ts";
import { ball, block, cone, drum, part, ring, weld } from "./shapes.ts";

type Parts = ReturnType<typeof part>[];

/** How worn a piece is drawn: 0 whole, 1 bitten, 2 nearly gone. */
export type Wear = 0 | 1 | 2;

const QUARTERS = [
  [0.44, -0.44],
  [-0.44, 0.44],
  [0.44, 0.44],
  [-0.44, -0.44],
] as const;

const GONE = [0, 1, 3] as const;

const course = (wear: Wear, chunk: (i: number) => Parts, crumb: string) => {
  const parts: Parts = [];

  for (const [i, [x, z]] of QUARTERS.entries()) {
    if (i < GONE[wear]) {
      parts.push(
        part(block(0.3, 0.24, 0.26, 0.08), crumb, {
          at: [x * 1.9, 0.13, z * 1.7],
          turn: [0.2, i + 0.6, 0.1],
        }),
        part(block(0.2, 0.16, 0.2, 0.06), crumb, {
          at: [x * 1.5, 0.09, z * 2.15],
          turn: [0, i * 2, 0.3],
        }),
      );
    } else {
      for (const g of chunk(i)) {
        parts.push(g.translate(x, 0, z));
      }
    }
  }

  return parts;
};

const bale = (wear: Wear = 0) =>
  weld([
    part(block(1.78, 0.62, 1.78, 0.2), "#e8b444", { at: [0, 0.31, 0] }),
    part(block(1.86, 0.13, 1.86, 0.06), P.cream, { at: [0, 0.36, 0] }),
    ...course(
      wear,
      (i) => [
        part(block(0.84, 0.56, 0.84, 0.17), i % 3 ? P.hay : "#f9d774", { at: [0, 0.86, 0] }),
        part(cone(0.08, 0.26, 5), P.hayDark, { at: [0.16, 1.2, 0.1], turn: [0.4, 0, 0.5] }),
      ],
      P.hay,
    ),
  ]);

const post = () =>
  weld([
    part(drum(0.34, 0.4, 0.95), P.wood, { at: [0, 0.48, 0] }),
    part(ball(0.35), P.cream, { at: [0, 0.96, 0], scale: [1, 0.55, 1] }),
    part(ring(0.38, 0.06), P.teal, { at: [0, 0.6, 0], turn: [Math.PI / 2, 0, 0] }),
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

const timber = (wear: Wear = 0) => {
  const parts: Parts = [
    part(block(1.62, 0.8, 1.62, 0.06), P.woodDark, { at: [0, 0.42, 0] }),
    part(block(1.88, 0.15, 1.88, 0.06), P.teal, { at: [0, 0.46, 0] }),
  ];

  for (const x of [-0.8, 0.8]) {
    for (const z of [-0.8, 0.8]) {
      parts.push(part(block(0.32, 0.98, 0.32, 0.08), "#7a4a2a", { at: [x, 0.49, z] }));
    }
  }

  for (const side of [-0.8, 0.8]) {
    for (const [i, y] of [0.2, 0.74].entries()) {
      const color = i ? P.wood : "#d79c60";
      parts.push(
        part(block(1.4, 0.32, 0.16, 0.06), color, { at: [0, y, side] }),
        part(block(0.16, 0.32, 1.4, 0.06), color, { at: [side, y, 0] }),
      );
    }
  }

  parts.push(
    ...course(
      wear,
      (i) => [
        part(block(0.86, 0.42, 0.86, 0.1), i % 3 ? "#d79c60" : P.wood, { at: [0, 1.14, 0] }),
        part(block(0.88, 0.09, 0.2, 0.03), P.woodDark, { at: [0, 1.34, 0] }),
        part(ball(0.08), P.gold, { at: [0.26, 1.38, 0] }),
      ],
      P.wood,
    ),
  );

  return weld(parts);
};

const STONES = [P.stone, "#b9c7d0", "#8fa1b0", "#c7d2d8"] as const;

const cobble = (wear: Wear = 0) => {
  const parts: Parts = [part(block(1.6, 0.9, 1.6, 0.1), "#667786", { at: [0, 0.45, 0] })];

  for (const [i, [x, z]] of QUARTERS.entries()) {
    const color = STONES[(i + 1) % 4] ?? P.stone;
    parts.push(part(block(0.9, 0.88, 0.9, 0.2), color, { at: [x, 0.46, z] }));
  }

  parts.push(
    part(block(1.94, 0.15, 1.94, 0.06), P.gold, { at: [0, 0.5, 0] }),
    ...course(
      wear,
      (i) => [
        part(block(0.88, 0.66, 0.88, 0.2), STONES[i] ?? P.stone, { at: [0, 1.34, 0] }),
        part(ball(0.2), P.leafLight, { at: [0.1, 1.64, -0.08], scale: [1.3, 0.35, 1.1] }),
      ],
      P.stone,
    ),
  );

  return weld(parts);
};

const barn = (wear: Wear = 0) => {
  const parts: Parts = [
    part(block(3.6, 1.3, 3.5, 0.22), P.cream, { at: [0, 0.65, 0] }),
    part(block(3.84, 0.34, 3.74, 0.14), P.wood, { at: [0, 0.18, 0] }),
    part(block(3.9, 0.22, 3.8, 0.09), P.teal, { at: [0, 1.32, 0] }),
    part(block(2.1, 0.95, 3.2, 0.3), P.cream, { at: [0, 1.6, 0] }),
    part(block(1.3, 1.16, 0.24, 0.12), P.red, { at: [0, 0.68, 1.76] }),
    part(block(0.16, 1.4, 0.12, 0.05), P.cream, { at: [0, 0.68, 1.88], turn: [0, 0, 0.8] }),
    part(block(0.16, 1.4, 0.12, 0.05), P.cream, { at: [0, 0.68, 1.88], turn: [0, 0, -0.8] }),
  ];

  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) {
      const gone = (wear > 0 && side > 0 && i === 3) || (wear > 1 && (side > 0 ? i > 1 : i === 0));

      if (!gone) {
        parts.push(
          part(block(2.12, 0.3, 0.94, 0.12), i % 2 ? P.red : "#f0704f", {
            at: [side * 0.98, 1.98, (i - 1.5) * 0.97],
            turn: [0, 0, side * -0.5],
          }),
        );
      }
    }
  }

  parts.push(part(block(0.5, 0.34, wear > 1 ? 2.4 : 3.96, 0.15), P.gold, { at: [0, 2.5, 0] }));

  return weld(parts);
};

const hollow = () => {
  const parts = [bale(), part(ball(0.2), P.leafLight, { at: [0, 1.2, 0], scale: [1.5, 0.5, 1.5] })];

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    const at = (d: number, y: number) => [Math.sin(a) * d, y, Math.cos(a) * d] as const;
    parts.push(
      part(drum(0.5, 0.5, 0.12), P.leaf, { at: at(0.9, 0.46), turn: [Math.PI / 2, 0, -a] }),
      part(drum(0.4, 0.4, 0.14), "#5b3620", { at: at(0.94, 0.44), turn: [Math.PI / 2, 0, -a] }),
    );
  }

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
    part(ball(0.36), P.gold, { at: [0, 1.36, 0], scale: [1, 0.7, 1] }),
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

export const boulder = () => {
  const parts = [part(ball(1.45), "#66788a", { at: [0, 0, 0] })];

  for (let i = 0; i < 11; i += 1) {
    const y = 1 - ((i + 0.5) / 11) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.4;
    const at = [Math.cos(a) * r * 0.86, y * 0.86, Math.sin(a) * r * 0.86] as const;
    parts.push(
      part(block(1.2, 1.1, 1.2, 0.26), STONES[i % 4] ?? P.stone, { at, turn: [a, y * 2, a * 0.7] }),
    );
  }

  return weld(parts);
};

/** Small things that break up the lawn. */
export const toadstools = () => {
  const parts: Parts = [];

  for (const [x, z, s] of [
    [0, 0, 1],
    [0.42, 0.2, 0.68],
    [-0.3, 0.34, 0.52],
  ] as const) {
    parts.push(
      part(drum(0.09 * s, 0.13 * s, 0.42 * s), P.cream, { at: [x, 0.21 * s, z] }),
      part(ball(0.32 * s), "#f58a4c", { at: [x, 0.42 * s, z], scale: [1, 0.62, 1] }),
      part(ball(0.07 * s), P.cream, { at: [x + 0.12 * s, 0.6 * s, z + 0.08 * s] }),
      part(ball(0.06 * s), P.cream, { at: [x - 0.14 * s, 0.57 * s, z + 0.12 * s] }),
    );
  }

  return weld(parts);
};

const flower = (color: string) => () => {
  const parts: Parts = [];

  for (let i = 0; i < 7; i += 1) {
    const a = i * 2.4;
    const r = 0.16 + i * 0.09;
    const at = (y: number) => [Math.cos(a) * r, y, Math.sin(a) * r] as const;
    parts.push(
      part(drum(0.03, 0.03, 0.3, 5), P.deep, { at: at(0.15) }),
      part(ball(0.14), i % 3 ? color : P.cream, { at: at(0.34), scale: [1, 0.7, 1] }),
    );
  }

  return weld(parts);
};

export const FLOWERS = [flower("#ffd45e"), flower("#f58fb2"), flower("#8f9bf0")];

/** A felled tree's stump. */
export const stump = () =>
  weld([
    part(drum(0.32, 0.4, 0.36), P.bark, { at: [0, 0.18, 0] }),
    part(drum(0.27, 0.27, 0.05), "#e8c08a", { at: [0, 0.37, 0] }),
    part(drum(0.13, 0.13, 0.05), P.wood, { at: [0, 0.39, 0] }),
  ]);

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

  for (const side of [-1, 1]) {
    parts.push(
      part(ball(0.05), P.ink, { at: [side * 0.11, 0.72, 0.62] }),
      part(ball(0.13), "#f0cfa4", { at: [side * 0.33, 0.78, 0.36], scale: [1.3, 0.6, 0.6] }),
    );
  }

  parts.push(
    part(ball(0.26), "#f0cfa4", { at: [0, 0.65, 0.42], scale: [1, 0.95, 0.85] }),
    part(ball(0.06), "#c98078", { at: [0, 0.62, 0.64], scale: [1.3, 0.8, 0.6] }),
    part(ball(0.2), "#fffaf0", { at: [0, 0.94, 0.3], scale: [1.2, 0.8, 1] }),
  );

  return weld(parts);
};
