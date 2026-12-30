import type { Box } from "./map.ts";
import type { Point, Sheets } from "./sheets.ts";
import {
  ARROWS,
  DIAMONDS,
  LOGO,
  NAMEPLATE,
  NAVY,
  PAPER,
  PLAIN,
  RED,
  SHADE,
  TAPE,
  WHITE,
  WINDOWS,
} from "./sheets.ts";

const tint = (z: number) => (z > 0 ? NAVY : RED);

const wood = 0x54_2c_51;
const plum = 0x94_3e_56;
const dark = 0x35_29_4c;
const brass = 0xff_ab_41;
const jade = 0x17_65_68;
const steel = 0x21_48_60;

const pyramid = (
  sheets: Sheets,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  base: number,
  shadow: number,
  flare = 1.16,
) => {
  const top: Point = [x, y + h, z];

  for (const side of [-1, 1]) {
    const a: Point = [x - w * side, y, z + side * d];
    const b: Point = [x + w * side, y, z + side * d];
    const c: Point = [x + w * side, y, z - side * d];
    const turn: Point = [x + w * side * flare, y + 0.46, z + d * side * flare];
    const mid: Point = [x, y, z + d * side];
    sheets.fold(a, b, top, shadow, base);
    sheets.fold(b, c, top, shadow, shadow);
    sheets.fold(mid, b, turn, shadow, base);
    sheets.fold(turn, b, [b[0], y, z], shadow, shadow);
    sheets.wall(a[0], a[2], w * side * 2, 0, 0.13, shadow, brass, PLAIN, y - 0.13);
    sheets.wall(b[0], b[2], 0, -d * side * 2, 0.13, shadow, brass, PLAIN, y - 0.13);
  }
};

const pagoda = (sheets: Sheets, x: number, z: number, y: number, w: number, tiers: number) => {
  for (let i = 0; i < tiers; i += 1) {
    const width = w * (1 - 0.115 * i);
    const height = y + i * 2.85;
    const face = width * 0.65;
    sheets.block(
      { height: height + 1.55, minX: x - face, maxX: x + face, minZ: z - face, maxZ: z + face },
      wood,
      0xff_d6_a8,
      0xf1_aa_69,
      WINDOWS,
      WINDOWS,
    );
    pyramid(sheets, x, height + 1.55, z, width, width, 2.38, plum, dark);
  }

  sheets.wall(x - 0.083, z, 0.166, 0, 2.65, wood, brass, PLAIN, y + tiers * 2.85);
};

const lantern = (sheets: Sheets, x: number, y: number, z: number, r: number) => {
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI * i) / 3;
    const b = a + Math.PI / 3;
    const left = x + Math.cos(a) * r;
    const front = z + Math.sin(a) * r;
    const right = x + Math.cos(b) * r;
    const back = z + Math.sin(b) * r;
    const color = i % 3 === 1 ? 0xff_eb_94 : 0xff_95_38;
    sheets.wall(left, front, right - left, back - front, 2 * r, plum, color, PLAIN, y - r);

    for (const s of [-1, 1]) {
      const tip = y + s * r;
      sheets.fold(
        [left, tip, front],
        [right, tip, back],
        [x, y + s * r * 1.47, z],
        wood,
        0xe3_43_43,
      );
    }
  }

  sheets.wall(x - 0.05, z, 0.1, 0, r, wood, brass, PLAIN, y - r * 2.22);
};

const gate = (sheets: Sheets, z: number) => {
  const h = 10.6;

  for (const s of [-1, 1]) {
    const edge = z * s > 0 ? s * 7.55 : s * 3.65;
    sheets.wall(edge - 0.24, z, 0.48, 0, h + 0.53, wood, RED);
    sheets.wall(edge - 0.61, z + 0.07, 1.22, 0, 0.35, dark, brass, PLAIN, h - 0.52);
    sheets.fold([0, h + 0.76, z], [s * 9.3, h + 0.76, z], [s * 9.9, h + 1.48, z], dark, dark);

    for (let i = 1; i < 5; i += 1) {
      const x = s * (i - 0.5) * 1.33;
      const hang = 0.18 + (4 - i) * 0.11;
      sheets.wall(x - 0.02, z, 0.04, 0, hang + 0.05, wood, wood, PLAIN, h - 1.1 - hang);
      lantern(sheets, x, h - 1.1 - hang - 0.36, z, 0.26);
    }
  }

  sheets.wall(-8.5, z + 0.11, 17, 0, 0.3, wood, RED, PLAIN, h - 1.17);
  sheets.wall(-9, z + 0.13, 18, 0, 0.53, wood, RED, PLAIN, h - 0.03);
  sheets.wall(-9.3, z + 0.14, 18.6, 0, 0.28, dark, dark, PLAIN, h + 0.49);

  for (const s of [-1, 1]) {
    sheets.wall(-0.48 * s, z + 0.21 * s, 0.96 * s, 0, 1.59, brass, dark, LOGO, h - 1.04);
  }
};

const blossom = (pages: Sheets, x: number, z: number, height: number) => {
  const trunk: Point = [x - 0.9, height * 0.46, z];
  pages.fold([x - 0.6, 0, z], [x + 0.5, 0, z], trunk, dark, wood);

  for (let j = 0; j < 7; j += 1) {
    const angle = j * 2.39;
    const cx = x + 4.1 * Math.cos(angle);
    const cz = z + 4.1 * Math.sin(angle);
    const y = height + 1.7 * Math.sin(j * 1.85);
    const top: Point = [cx + 0.7, y + 1.9, cz];
    const bottom: Point = [cx, y - 1.7, cz];
    pages.fold(trunk, [x + 0.14, height * 0.46, z], bottom, wood, wood);

    const at = (a: number) =>
      [cx + Math.cos(a) * 4, y + 0.45 * Math.sin(a * 3), cz + Math.sin(a) * 4] satisfies Point;

    for (let i = 0; i < 7; i += 1) {
      const a = at((Math.PI * 2 * i) / 7);
      const b = at((Math.PI * 2 * (i + 1)) / 7);
      pages.fold(a, b, top, 0xe2_6f_8f, (j + i) % 3 === 0 ? 0xff_b4_bd : 0xff_d6_c6);
      pages.fold(a, b, bottom, 0xc9_62_83, i % 3 === 1 ? 0xe6_75_91 : 0xf6_92_a5);
    }
  }
};

const ridge = (pages: Sheets, side: number) => {
  for (let i = -3; i <= 3; i += 1) {
    const y = 27 + Math.cos(i * 4.6) * 11;
    const x = i * 17 * side;
    const z = side * (61 + Math.cos(i * 5.46) * 8);

    const peak: Point = [x - 4, y, z];
    const root: Point = [x, 0, z - side * 13];

    for (const s of [-1, 1]) {
      const shoulder: Point = [x + 18 * s, 0, z + s * 7];
      pages.fold(peak, root, shoulder, 0xac_8e_ab, s === side ? 0xe9_be_ad : 0x99_7f_99);
      pages.fold(
        [peak[0], y + 0.1, peak[2]],
        [x - 2, y * 0.68, z - side * 6],
        [x + 3 * s, y * 0.71, z - side * 3 + s * 2],
        0xf7_d9_cf,
        PAPER,
      );
    }
  }
};

export const lotusGate = (pages: Sheets, boxes: Box[]) => {
  for (const box of boxes) {
    const { minX, maxX, minZ, maxZ, height: h } = box;
    const x = (minX + maxX) / 2;
    const z = (minZ + maxZ) / 2;
    const w = maxX - minX;
    const d = maxZ - minZ;
    const ink = z === 0 ? wood : tint(z);
    const entry = w > 5 && w < 6;

    if (h < 2) {
      pages.block(box, wood, 0xff_d2_a1, SHADE, DIAMONDS, TAPE);
      continue;
    }

    pages.block(box, wood, 0xff_e6_c8, 0xee_c3_b2, DIAMONDS, DIAMONDS);

    for (const sign of [-1, 1]) {
      const front = z + (d / 2 + 0.022) * sign;
      const side = x + (w / 2 + 0.022) * sign;

      for (const y of [0.3, h - 1.14, h - 0.62]) {
        pages.wall(minX, front, w, 0, 0.21, wood, plum, PLAIN, y);
        pages.wall(side, minZ, 0, d, 0.21, wood, plum, PLAIN, y);
      }

      for (const edge of [-1, 1]) {
        pages.wall(x + (w / 2 - 0.43) * edge - 0.19, front + sign * 0.02, 0.38, 0, h, wood, plum);
      }

      if (w < 5 || entry || z === 0) {
        const width = Math.min(2.65, w - 1.45);
        const y = entry ? 0.54 : 0.64;
        pages.wall(
          x - (sign * width) / 2,
          front + 0.046 * sign,
          sign * width,
          0,
          h - y - 0.69,
          ink,
          WHITE,
          LOGO,
          y,
        );
      } else {
        pages.wall(x - 2.05, front + 0.036 * sign, 4.1, 0, 3.43, wood, 0xff_ca_7e, WINDOWS, 0.54);

        for (let i = -4; i <= 4; i += 1) {
          pages.wall(
            x + i * 0.5 - 0.04,
            front + 0.055 * sign,
            0.08,
            0,
            3.43,
            wood,
            wood,
            PLAIN,
            0.54,
          );
        }
      }

      if (entry) {
        for (const edge of [-1, 1]) {
          lantern(pages, x + edge * 1.91, h - 2.4, front + sign * 0.08, 0.18);
        }
      }

      if (z === 0 || w > 6) {
        pages.wall(
          side + 0.019 * sign,
          z + sign * d * 0.33,
          0,
          -d * 0.66 * sign,
          0.85,
          ink,
          WHITE,
          NAMEPLATE,
          1.69,
        );
      }
    }

    pyramid(pages, x, h + 0.09, z, w / 2 + 0.13, d / 2 + 0.13, 1.9, plum, dark, 1.03);
  }

  pagoda(pages, 0, 0, 8.8, 3.28, 3);

  for (const s of [-1, 1]) {
    ridge(pages, s);
    gate(pages, 8.95 * s);
    pagoda(pages, 18 * s, 41 * s, 9.4, 6.8, 5);
    pagoda(pages, 40 * s, -14 * s, 7.5, 5.2, 4);
    blossom(pages, s * 25, 0, 10.2);
    blossom(pages, -s * 27, s * 22, 12.3);
    blossom(pages, -12 * s, 34 * s, 9.1);
  }
};

const tower = (p: Sheets, x: number, z: number, h: number) => {
  const width = 4;

  const face = (i: number, r: number, y: number) =>
    [x + Math.sin((i * Math.PI) / 4) * r, y, z + Math.cos((i * Math.PI) / 4) * r] satisfies Point;

  for (let i = 0; i < 8; i += 1) {
    const a = face(i, width * 0.54, 0);
    const b = face(i + 1, width * 0.54, 0);
    const left = face(i, width, h);
    const right = face(i + 1, width, h);
    const base = face(i, width * 0.54, h - 3.8);
    const next = face(i + 1, width * 0.54, h - 3.8);
    const tip: Point = [x, h + 3.8, z];
    p.wall(a[0], a[2], b[0] - a[0], b[2] - a[2], h - 3.8, steel, i % 2 === 0 ? WHITE : 0xd3_e9_e6);
    p.fold(base, left, right, steel, 0x3b_72_8d);
    p.fold(base, next, right, steel, 0x94_d8_e1);
    p.wall(left[0], left[2], right[0] - left[0], right[2] - left[2], 0.6, steel, brass, PLAIN, h);
    p.fold([left[0], h + 0.6, left[2]], [right[0], h + 0.6, right[2]], tip, steel, PAPER);
  }

  p.wall(x - 0.06, z, 0.12, 0, 4.3, steel, steel, PLAIN, h + 3.8);
  p.wall(x - 0.65, z, 1.3, 0, 0.73, steel, RED, PLAIN, h + 7);
};

const dirigible = (p: Sheets, s: number) => {
  const at = (x: number, y: number, z: number) =>
    [s * (x - 6), y + 14, s * (z + 36 + x * 0.11)] satisfies Point;

  const hub = (x: number, r: number, i: number) =>
    at(x, r * Math.sin((i * Math.PI) / 4), r * Math.cos((i * Math.PI) / 4));

  p.motion = 1;

  for (const [x0, r0, x1, r1] of [
    [-13, 0.58, -6, 3.7],
    [-6, 3.7, 5, 3.7],
    [5, 3.7, 9, 2.8],
    [9, 2.8, 11, 0.49],
  ] as const) {
    for (let i = 0; i < 8; i += 1) {
      const a = hub(x0, r0, i);
      const b = hub(x1, r1, i);
      const d = hub(x0, r0, i + 1);
      const c = hub(x1, r1, i + 1);
      const top = i < 4;
      const full = top ? WHITE : 0xb9_dc_e1;
      const half = top ? PAPER : 0x6f_9c_b7;
      const color = i === 2 || i === 5 ? brass : full;
      p.fold(a, b, c, steel, color);
      p.fold(a, d, c, steel, i === 5 || i === 2 ? 0xff_e4_98 : half);
    }
  }

  const tail = at(-13, 0, 0);

  for (const d of [-1, 1]) {
    p.fold(tail, at(-15, 6 * d, 0), at(-7, d, 0), steel, jade);
    p.fold(tail, at(-15, 0, 5 * d), at(-7, 0, d), steel, brass);
  }

  p.fold(at(-5, -3.5, 0), at(-2, -5.2, 0), at(5, -3.5, 0), steel, jade);
  p.fold(at(-2, -5.2, 0), at(3, -5.2, 0), at(5, -3.5, 0), steel, steel);
  const left = at(5, -2.31, -3.81);
  p.wall(left[0], left[2], -s * 10.6, -1.166 * s, 4.5, jade, WHITE, NAMEPLATE, left[1]);
  p.motion = 0;
};

const container = (p: Sheets, box: Box) => {
  const { minX, maxX, minZ, maxZ, height: h } = box;
  const width = maxX - minX;
  const depth = maxZ - minZ;
  const paint = h > 2 ? 0xff_d9_77 : 0xe1_f2_ee;
  p.block(box, steel, paint, 0xbd_d4_da, PLAIN, TAPE);

  for (const s of [-1, 1]) {
    const front = s === 1 ? maxZ + 0.017 : minZ - 0.017;
    const side = s === 1 ? maxX + 0.017 : minX - 0.017;
    const x = s === 1 ? maxX - 0.36 : minX + 0.22;
    p.wall(x, front, 0.14, 0, h, steel, jade);

    if (h > 2) {
      const center = (minX + maxX) / 2;
      p.wall(center - s * 0.74, front, 1.48 * s, 0, 1.75, steel, WHITE, LOGO, 0.19);
    }

    for (const y of [0.03, h - 0.155]) {
      p.wall(minX, front + 0.015 * s, width, 0, 0.12, steel, jade, PLAIN, y);
      p.wall(side, minZ, 0, depth, 0.12, steel, jade, PLAIN, y);
    }

    for (let i = 0.2; i < depth - 0.12; i += 0.33) {
      p.wall(side + s * 0.016, minZ + i, 0, 0.09, h - 0.36, steel, PAPER, PLAIN, 0.18);
    }
  }
};

const hangar = (p: Sheets, box: Box) => {
  const { minX, maxX, minZ, maxZ, height: h } = box;
  const x = (minX + maxX) / 2;
  const z = (minZ + maxZ) / 2;
  const w = maxX - minX;
  const d = maxZ - minZ;
  const paint = z === 0 ? steel : tint(z);
  p.block(box, jade, PAPER, 0xc8_dc_dd, DIAMONDS, PLAIN);

  for (const sign of [-1, 1]) {
    const front = z + (d / 2 + 0.022) * sign;
    const side = x + (w / 2 + 0.022) * sign;
    const door = Math.min(3.3, w - 0.56);
    p.wall(x - (sign * door) / 2, front, sign * door, 0, 3.96, paint, WHITE, LOGO, 0.19);
    p.wall(minX, front, w, 0, 1.36, steel, 0x8c_d9_dc, WINDOWS, h - 1.67);
    p.wall(side, minZ, 0, d, 1.36, steel, 0x8c_d9_dc, WINDOWS, h - 1.67);
    p.wall(
      side + 0.02 * sign,
      z + sign * d * 0.42,
      0,
      -d * 0.84 * sign,
      2.26,
      jade,
      WHITE,
      ARROWS,
      0.78,
    );

    for (const y of [0.05, h - 0.31]) {
      p.wall(minX, front + 0.02 * sign, w, 0, 0.26, steel, brass, PLAIN, y);
      p.wall(side + 0.02 * sign, minZ, 0, d, 0.26, steel, brass, PLAIN, y);
    }

    for (const edge of [-1, 1]) {
      const start = x + (w / 2 - 0.35) * edge;
      p.wall(start - 0.08, front + 0.035 * sign, 0.16, 0, h - 0.52, steel, jade, PLAIN, 0.26);
    }
  }
};

export const skyport = (pages: Sheets, boxes: Box[]) => {
  for (const box of boxes) {
    if (box.height < 4) {
      container(pages, box);
    } else {
      hangar(pages, box);
    }
  }

  for (const s of [-1, 1]) {
    dirigible(pages, s);
    tower(pages, 15 * s, 34 * s, 13);
    tower(pages, 30 * s, 9 * s, 17);

    for (let i = -3; i <= 3; i += 1) {
      const x = s * (36 + Math.cos(i * 3) * 8);
      const z = i * 11;
      const h = 6.8 + Math.sin(i * 4.2) * 4.1;
      pages.block(
        { height: h, maxX: x + 5, minX: x - 5, maxZ: z + 4.8, minZ: z - 4.8 },
        steel,
        PAPER,
        0xb1_d9_d7,
        WINDOWS,
        WINDOWS,
      );
      pyramid(pages, x, h, z, 5.6, 5.3, 2.1, jade, steel);
    }
  }
};
