import { PaperMesh, accent, stock } from "./paper-mesh.ts";
import type { Point } from "./paper-mesh.ts";
import { jade } from "./ink-effects.ts";

const { paper, shade, blue, ink, night, orange } = stock;

type Panel = (u: number, v: number) => Point;

const stockPlane: Panel = (u, v) => [u, 74.5 - v * 0.302, v];
const stencilPlane: Panel = (u, v) => [-30, v, u + 17 + v * 0.093];

const mark = (
  m: PaperMesh,
  panel: Panel,
  color: number,
  u: number,
  v: number,
  w: number,
  h: number,
) => {
  m.face(color, [panel(u, v), panel(u + w, v), panel(u + w, v + h), panel(u, v + h)], false);
};

const stencil = (m: PaperMesh, panel: Panel, id: number, x: number) => {
  const segments =
    ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgecd", "abc", "abcdefg", "abfgcd"][id] ??
    "";

  if (segments.includes("a")) {
    mark(m, panel, paper, x, 13, 14, 4);
  }

  if (segments.includes("b")) {
    mark(m, panel, paper, x + 10, 2, 4, 13);
  }

  if (segments.includes("c")) {
    mark(m, panel, paper, x + 10, -14, 4, 13);
  }

  if (segments.includes("d")) {
    mark(m, panel, paper, x, -17, 14, 4);
  }

  if (segments.includes("e")) {
    mark(m, panel, paper, x, -14, 4, 13);
  }

  if (segments.includes("f")) {
    mark(m, panel, paper, x, 2, 4, 13);
  }

  if (segments.includes("g")) {
    mark(m, panel, paper, x, -2, 14, 4);
  }
};

/** Adds the guide and catch for the magazine that slides across the bore. */
export const receiverDetails = (m: PaperMesh, hero: number, x: number) => {
  const color = accent(hero);
  m.block(ink, x - 7, 43, -30, 55, 14, 19, 5);
  m.block(color, x - 30, 43, -30, 15, 17, 19, 5);
  m.block(ink, x + 11, 0, -127, 42, 97, 167, 18);
  m.block(shade, x, 41, -128, 22, 22, 182, 6);
  m.block(night, x - 7, 48, -113, 24, 5, 114, 2);

  for (let i = 0; i < 5; i += 1) {
    m.block(i === 4 ? color : paper, x - 8, 51, -145 + i * 18, 17, 4, 5, 1, false);
  }

  m.block(color, x + 2, -38, -130, 28, 20, 171, 4);

  for (const z of [-207, -47]) {
    m.block(ink, x - 8, -5, z, 19, 78, 14, 5);
    m.block(paper, x - 18, -3, z, 6, 19, 11, 3, false);
  }

  if (hero >= 3) {
    const panel = stockPlane;

    for (const side of [-1, 1]) {
      const edge = side * 27;
      m.line(panel(edge, 61), panel(side * 24, 89), panel(side * 12, 116));
      m.line(panel(edge, 76), panel(edge + side * 7, 81));
    }

    for (let i = 0; i < 5; i += 1) {
      mark(m, panel, ink, -11 + i * 5, 105, i === 1 ? 4 : 2, 9);
    }
  }
};

export const powerCell = (hero: number) => {
  const m = new PaperMesh();
  const color = accent(hero);
  m.block(night, 0, 0, 0, 31, 64, 132, 8);
  m.block(paper, -7, 0, 0, 37, 68, 113, 9);
  m.block(color, -11, 0, -48, 42, 69, 15, 10);
  m.block(blue, -17, 0, 17, 25, 68, 67, 6);
  m.block(ink, -17, 1, -28, 19, 57, 15, 4);
  const panel = stencilPlane;
  stencil(m, panel, hero === 9 ? 1 : 0, -19);
  stencil(m, panel, (hero + 1) % 10, 2);
  mark(m, panel, paper, -18, 20, 36, 2);

  for (const z of [-4, 6, 16, 26]) {
    m.line([-6, 35, z], [-21, 35, z + 4], [-29, 29, z + 6]);
  }

  for (let i = 0; i < 4; i += 1) {
    m.block(color, -28, -15 + i * 11, -28, 4, 5, 11, 1, false);
  }

  return m.build();
};

/** Builds the strip on the feed guide that empties with the magazine. */
export const chargeStrip = () => {
  const m = new PaperMesh();
  m.block(0x89_ff_eb, 0, 0, 56, 12, 4, 112, 2, false);

  return m.build();
};

export const cuff = (m: PaperMesh, x: number, y: number, z: number, hero: number) => {
  const color = accent(hero);
  m.barrel(ink, [x - 31, y + 9, z + 92, 66, 21, 9], [x - 52, y - 20, z + 170, 92, 29, 11]);
  const band: Panel = (u, v) => [x - 30 + u - v * 0.28, y + 21 - v * 0.315, z + 95 + v];
  m.face(night, [band(-29, 4), band(29, 4), band(37, 72), band(-37, 72)]);
  mark(m, band, color, -23, 11, 45, 5);

  for (let i = 0; i < 3; i += 1) {
    const v = 21 + i * 13;
    m.face(
      i === 0 ? color : paper,
      [band(-18, v + 9), band(0, v), band(18, v + 9), band(0, v + 5)],
      false,
    );
  }

  mark(m, band, paper, -26, 61, 53, 2);

  for (let i = 0; i < 3; i += 1) {
    m.line([x - 36, y + 54 - i * 3, z + 20 + i * 7], [x - 52, y + 50 - i * 3, z + 18 + i * 7]);
  }
};

export const castSigil = (hero: number) => {
  const m = new PaperMesh();
  const color = [blue, orange, jade][hero] ?? accent(hero);
  const n = [3, 6, 4, 3, 6, 8, 5, 4, 7, 8][hero] ?? 4;

  for (let i = 0; i < n; i += 1) {
    const a = (i * 2 * Math.PI) / n;

    const point = (r: number, offset: number) =>
      [Math.sin(a + offset) * r, Math.cos(a + offset) * r, 0] satisfies Point;

    const left = point(48, -1.94 / n);
    const tip = point(119, 0.46 / n);
    const right = point(48, 1.94 / n);
    const center = point(35, 0);
    m.face(color, [left, tip, center]);
    m.face(paper, [center, tip, right]);
    m.face(color, [point(136, 0.92 / n), point(154, 0.59 / n), point(142, 0.16 / n)], false);
    m.line(point(65, 2.1 / n), point(65, 3.9 / n));
  }

  return m.build();
};

/** Builds the lacquered paper fold ejected after each strike. */
export const spentSlip = (hero: number) => {
  const m = new PaperMesh();
  m.face(paper, [
    [-11, -22, 5],
    [11, 1, -5],
    [11, 20, -6],
    [-11, 22, 6],
  ]);
  m.face(accent(hero), [
    [-11, -22, 5],
    [11, 1, -5],
    [7, -32, -12],
  ]);
  m.face(
    orange,
    [
      [-11, 11, 7],
      [11, 10, -4],
      [11, 16, -4],
      [-11, 17, 7],
    ],
    false,
  );

  return m.build();
};

/** Builds the folded crane that hangs from the rear latch. */
export const crane = (hero: number) => {
  const m = new PaperMesh();
  const color = accent(hero);
  const body: Point = [-8, -42, 0];
  const neck: Point = [-14, -28, 22];
  const head: Point = [-21, -24, 34];
  const tail: Point = [-26, -25, -37];
  const keel: Point = [-9, -54, 2];
  m.line([0, 0, 0], [-4, -16, 0], body);
  m.line([0, 0, 3], [-3, -16, 3], body);
  m.block(color, -5, -16, 0, 8, 8, 8, 2);
  m.face(color, [body, tail, keel]);
  m.face(paper, [keel, neck, body]);
  m.face(color, [body, neck, head]);
  m.face(paper, [neck, head, [-17, -34, 34]]);

  for (const s of [-1, 1]) {
    const tip: Point = [s * 38 - 11, -20, -9];
    const seam: Point = [-11 + s * 19, -44, -12];
    m.face(color, [body, tip, seam]);
    m.face(paper, [tip, [-9, -41, 12], body]);
    m.face(shade, [seam, body, keel]);
  }

  return m.build();
};
