import { PaperMesh, stock, accent } from "./paper-mesh.ts";
import type { Point } from "./paper-mesh.ts";

const { paper, ink, shade, steel, red } = stock;
const mint = 0x76_ff_c7;

const fox = (m: PaperMesh, team: number, side: number) => {
  const s = side;
  const tip: Point = [198 * s, 292, 25];
  const base: Point = [183 * s, 101, -28];
  const fold: Point = [136 * s, 82, -134];
  const inner: Point = [57 * s, 136, -75];
  m.face(paper, [base, tip, fold]);
  m.face(ink, [fold, tip, inner]);
  m.face(shade, [base, inner, tip]);
  m.face(team, [fold, [175 * s, 221, -24], inner]);
  m.face(paper, [
    [109 * s, 36, -149],
    [244 * s, 49, 26],
    [167 * s, -57, 85],
  ]);
  m.face(
    team,
    [
      [148 * s, -26, -147],
      [69 * s, -64, -193],
      [50 * s, -113, -186],
      [83 * s, -78, -185],
    ],
    false,
  );
};

const rhino = (m: PaperMesh, side: number) => {
  const s = side;
  const tip: Point = [0, 226, -357];
  const nose: Point = [0, -5, -218];
  const brow: Point = [0, 65, -151];
  const fold: Point = [58 * s, 59, -229];
  const center: Point = [0, 82, -283];
  m.face(paper, [nose, center, fold]);
  m.face(shade, [brow, fold, tip]);
  m.face(shade, [nose, fold, brow]);
  m.face(paper, [fold, center, tip]);
  m.upright(ink, [128 * s, 97, 16, 64, 61, 18], [174 * s, 132, 33, 55, 52, 16]);
  m.upright(paper, [174 * s, 132, 33, 61, 62, 14], [213 * s, 194, 37, 4, 41, 2]);
  m.barrel(shade, [172 * s, -11, -101, 42, 57, 16], [197 * s, 35, 60, 43, 101, 16]);
};

const rabbit = (m: PaperMesh, side: number) => {
  const s = side;
  const base: Point = [89 * s, 114, -44];
  const back: Point = [95 * s, 112, 28];
  const knee: Point = [222 * s, 404, 87];
  const hinge: Point = [119 * s, 374, 2];
  const tip: Point = [414 * s, 226, 124];
  m.face(shade, [base, back, knee]);
  m.face(paper, [base, knee, hinge]);
  m.face(paper, [hinge, knee, tip]);
  m.face(steel, [knee, [210 * s, 293, 39], tip]);
  m.face(ink, [back, hinge, knee]);
  m.face(steel, [hinge, [210 * s, 293, 39], tip]);
  m.face(paper, [back, base, hinge]);
  m.face(
    ink,
    [
      [99 * s, 185, -27],
      [149 * s, 339, 14],
      [202 * s, 356, 48],
    ],
    false,
  );
  m.block(shade, 179 * s, 4, 0, 55, 153, 105, 39);
  m.block(ink, 197 * s, 8, 0, 42, 111, 76, 32);
  m.block(mint, 211 * s, 8, 0, 25, 65, 43, 17);
};

type Visor = (x: number, y: number) => Point;

const crest = (m: PaperMesh, hero: number, s: number, eye: Visor) => {
  const color = accent(hero);
  const glow = (x: number, y: number) => [x * s, y, -221 + x * 0.576] satisfies Point;

  if (hero === 3) {
    const tip: Point = [303 * s, 248, 158];
    const cheek: Point = [178 * s, 31, -98];
    const ridge: Point = [144 * s, 142, -54];
    m.face(ink, [tip, ridge, cheek]);
    m.face(color, [tip, cheek, [184 * s, 14, 56]]);
    m.face(shade, [tip, [56 * s, 124, -81], ridge]);
    m.face(color, [eye(141, 48), eye(103, -4), eye(30, -17)], false);
    m.face(color, [
      [102 * s, -31, -157],
      [243 * s, -68, -26],
      [103 * s, -91, -143],
    ]);
  } else if (hero === 4) {
    m.face(color, [eye(20, 6), eye(152, 41), eye(134, 2), eye(20, -19)], false);
    m.block(ink, s * 175, 29, 2, 92, 161, 181, 29);
    m.block(color, s * 203, 29, 2, 55, 96, 141, 21);
    const tip: Point = [0, 159, -387];
    const base: Point = [82 * s, 31, -185];
    m.face(color, [[0, -42, -211], base, tip]);
    m.face(shade, [tip, base, [0, 110, -97]]);
    m.face(ink, [[0, -42, -211], base, [0, 110, -97]]);
    m.upright(color, [39 * s, 115, -75, 79, 90, 24], [46 * s, 203, -181, 12, 25, 6]);
  } else if (hero === 5) {
    m.upright(ink, [172 * s, 6, -1, 54, 82, 17], [90 * s, 194, 12, 67, 81, 21]);
    m.block(color, 55 * s, 188, 11, 119, 29, 72, 8);
    m.block(ink, 169 * s, 0, 0, 104, 214, 205, 47);
    m.block(color, 206 * s, 1, 1, 75, 186, 164, 43);
    m.block(paper, 229 * s, 1, 1, 64, 118, 100, 25);

    for (let i = 0; i < 4; i += 1) {
      const x = 28 + i * 29;
      const h = 15 + 20 * (i % 3);
      m.face(color, [eye(x, h), eye(x + 17, h), eye(x + 17, -22), eye(x, -22)], false);
    }
  } else if (hero === 6) {
    const top: Point = [263 * s, 184, 6];
    m.face(ink, [top, [27 * s, 73, -206], [149 * s, 30, -131]]);
    m.face(color, [top, [27 * s, 73, -206], [117 * s, 118, -109]]);
    m.face(shade, [top, [129 * s, 0, 38], [117 * s, 118, -109]]);
    m.face(paper, [
      [0, 9, -220],
      [0, -121, -261],
      [35 * s, -13, -201],
    ]);
    m.face(color, [eye(44, 37), eye(136, 37), eye(141, -20), eye(95, -52), eye(43, -32)]);
    m.face(ink, [glow(64, 26), glow(114, 26), glow(107, -17), glow(81, -28), glow(65, -14)], false);
  } else if (hero === 7) {
    m.face(color, [eye(141, 42), eye(93, 1), eye(43, -14), eye(72, 16)], false);
    const a: Point = [s * 66, 88, -47];
    const b: Point = [s * 175, 283, 27];
    const c: Point = [s * 185, 201, 17];
    const d: Point = [s * 313, 430, 104];
    const e: Point = [s * 106, 220, -39];
    m.face(ink, [a, b, c, [s * 146, 84, 42]]);
    m.face(color, [a, e, b]);
    m.face(color, [b, c, d]);
    m.face(paper, [d, e, b]);
    m.face(ink, [a, [153 * s, 47, 112], d]);
  } else if (hero === 8) {
    const tip: Point = [0, 314, 167];
    m.face(color, [tip, [34 * s, 112, 112], [0, 104, -147]]);
    m.face(shade, [tip, [0, 73, 170], [34 * s, 112, 112]]);
    m.face(ink, [
      [144 * s, 49, -92],
      [276 * s, 1, 178],
      [114 * s, -64, 57],
    ]);
    m.face(color, [eye(157, 41), eye(124, 5), eye(38, -17)], false);

    for (let i = 0; i < 3; i += 1) {
      const x = 4 + 39 * i;
      m.face(paper, [eye(x, -90), eye(x + 16, -44), eye(x + 34, -76)], false);
    }
  } else {
    m.face(color, [eye(28, 31), eye(116, 53), eye(80, -28), eye(41, -38)], false);

    for (let i = 0; i < 3; i += 1) {
      const a = (i + 0.5) * 0.54;
      const dx = Math.sin(a) * s;
      const dy = Math.cos(a);
      const tip: Point = [dx * 322, dy * 331, 112];
      const p: Point = [dx * 129, dy * 134, -32];
      const a1: Point = [dx * 159 + dy * 58, dy * 147 - dx * 58, 66];
      const a2: Point = [dx * 159 - dy * 58, dy * 147 + dx * 58, 66];
      m.face(color, [tip, p, a1]);
      m.face(color, [tip, a2, p]);
      m.face(shade, [a1, a2, tip]);
    }

    m.face(color, [
      [0, 215, -122],
      [65 * s, 121, -192],
      [0, 41, -234],
    ]);
    m.face(color, [
      [164 * s, 10, -122],
      [234 * s, -184, 7],
      [154 * s, -91, -67],
    ]);
  }
};

export const helmet = (hero: number, team: number) => {
  const m = new PaperMesh();
  m.barrel(ink, [0, 0, -96, 271, 194, 52], [0, 4, 111, 243, 177, 41]);
  const eyeLight = team === red ? 0xff_bd_94 : 0x93_ea_ff;
  const bloom = hero === 2 || hero === 5 || hero === 6 || hero === 8 || hero === 9;
  const rook = hero === 1;

  for (const s of [-1, 1]) {
    const center: Point = [0, bloom ? 125 : 0, -217];
    const ridge: Point = [0, 156, -65];
    const brow: Point = [s * 170, bloom ? 59 : 79, -119];
    const corner: Point = [s * 177, -7, -115];
    const jaw: Point = [0, bloom ? -154 : -42, -217];
    const chin: Point = [0, -162, -164];
    const peak: Point = [s * 107, 131, -92];
    const temple: Point = [s * 183, 38, 81];
    m.face(paper, [center, brow, peak, ridge]);
    m.face(shade, [brow, temple, peak]);
    const top: Point = [0, 178, 36];
    const crown: Point = [s * 96, 102, 142];
    const nape: Point = [0, -39, 176];
    const ear: Point = [s * 146, -94, 77];
    const jawEdge: Point = [s * 161, -85, -94];
    m.face(paper, [ridge, peak, top]);
    m.face(shade, [top, crown, temple, peak]);
    m.face(paper, [top, nape, crown]);
    m.face(shade, [crown, nape, ear, temple]);
    m.face(ink, [nape, ear, chin]);
    m.face(ink, [center, jaw, corner, brow]);
    m.face(paper, [jaw, chin, jawEdge, corner]);
    m.face(shade, [chin, ear, jawEdge]);
    m.face(paper, [jawEdge, ear, temple, corner]);
    m.face(shade, [corner, temple, brow]);
    const eye = (x: number, y: number) => [s * x, y, -219 + 0.576 * x] satisfies Point;

    if (hero >= 3) {
      crest(m, hero, s, eye);
    } else if (bloom) {
      m.face(mint, [eye(124, 38), eye(108, -14), eye(42, -53), eye(68, -1)], false);
      rabbit(m, s);
    } else if (rook) {
      m.face(eyeLight, [eye(34, 3), eye(145, 45), eye(145, 19), eye(34, -21)], false);
      rhino(m, s);
    } else {
      m.face(eyeLight, [eye(124, 37), eye(104, 5), eye(41, -15)], false);
      fox(m, team, s);
    }
  }

  return m.build(team);
};
