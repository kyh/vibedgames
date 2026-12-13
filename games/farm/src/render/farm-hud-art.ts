import type Phaser from "phaser";
import type { Weather } from "../systems/weather";

type Ink = Phaser.GameObjects.Graphics;
const walnut = 0x34_20_1c;
const oak = 0xa2_59_2d;
const honey = 0xe9_aa_5f;
const cream = 0xff_e4_a2;
const inset = 0x42_2b_21;

// Stepped corners, with integral screen coordinates to keep the edge pixels sharp.
const block = (g: Ink, x: number, y: number, w: number, h: number, color: number, cut = 2) => {
  g.fillStyle(color, 1);
  g.fillRect(x + cut, y, w - 2 * cut, h);
  g.fillRect(x, y + cut, w, h - 2 * cut);
};

export const woodFrame = (g: Ink, x: number, y: number, w: number, h: number) => {
  block(g, x, y + 2, w, h, walnut, 5);
  block(g, x, y, w, h, walnut, 5);
  block(g, x + 2, y + 2, w - 4, h - 4, oak, 4);
  block(g, x + 2, y + 2, w - 4, h - 7, honey, 4);
  g.fillStyle(cream, 1).fillRect(x + 7, y + 2, w - 14, 2);
  block(g, x + 5, y + 5, w - 10, h - 11, walnut);
  block(g, x + 6, y + 7, w - 12, h - 14, inset);
  for (const corner of [x + 3, x + w - 6]) {
    g.fillStyle(0x78_3d_20, 1).fillRect(corner, y + 5, 3, 3);
    g.fillStyle(cream, 1).fillRect(corner, y + 4, 2, 2);
  }
};

const heart = [
  "..rr..rr..",
  ".rwwrrrrr.",
  "rrrrrrrrrr",
  "rrrrrrrrrr",
  ".rrrrrrrr.",
  "..rrrrrr..",
  "...rrrr...",
  "....rr....",
];
const bolt = [
  "...yyy.",
  "..yyy..",
  ".yyy...",
  "yyyyyyy",
  "..yyyy.",
  "..yyy..",
  ".yyy...",
  ".yy....",
  "y......",
];
const coin = [
  "..ooooo..",
  ".oyyyyyo.",
  "oywwwwyyo",
  "oywyyyyyo",
  "oywyyoyyo",
  "oyyyoyyyo",
  "ooyyyyyoo",
  ".ooooooo.",
  "..aaaaa..",
];
const backpack = [
  "....oooo....",
  "...o....o...",
  "..rrrrrrrr..",
  ".rwwrrrrrrr.",
  "rrryrrrryrrr",
  "rrryyyyyyrrr",
  "raaryyyyraar",
  "raayyyyyyaar",
  "raayaaaayaar",
  "raayyyyoyaar",
  ".aaaaaaaaaa.",
];

const colors = new Map(
  Object.entries({
    a: 0xa4_4c_28,
    o: 0xe6_8e_2e,
    r: 0xff_6a_60,
    w: 0xff_f4_c3,
    y: 0xff_d7_50,
  }),
);
const motif = (g: Ink, x: number, y: number, rows: string[], scale: number) => {
  for (const [j, line] of rows.entries()) {
    for (const [i, char] of [...line].entries()) {
      const ink = colors.get(char);
      if (ink !== undefined) {
        g.fillStyle(ink, 1).fillRect(x + i * scale, y + j * scale, scale, scale);
      }
    }
  }
};

export const bagIcon = (g: Ink) => {
  woodFrame(g, -22, -22, 44, 44);
  motif(g, -12, -11, backpack, 2);
};

// The small window beside the date follows the clock and weather.
export const weatherWindow = (g: Ink, x: number, y: number, weather: Weather, hour: number) => {
  const night = hour < 6 || hour >= 19;
  const dusk = hour >= 17 && hour < 19;
  const wet = weather !== "sunny";
  const daylight = dusk ? 0xf2_8c_5a : 0x60_be_e3;
  const sky = night ? 0x36_3b_70 : daylight;
  block(g, x, y, 43, 46, wet ? 0x5b_78_95 : sky);
  if (wet) {
    block(g, x + 6, y + 12, 30, 8, 0xde_e5_e9);
    block(g, x + 12, y + 7, 17, 10, 0xff_f8_e5);
    for (const offset of [9, 17, 25, 33]) {
      g.fillStyle(0xcf_f1_ff).fillRect(
        x + offset,
        y + 22 + (offset % 3) * 2,
        2,
        weather === "snow" ? 2 : 5,
      );
    }
  } else {
    block(g, x + 12, y + 7, 17, 17, night ? 0xff_ef_c3 : 0xff_db_56, 4);
    if (night) {
      block(g, x + 17, y + 4, 14, 16, sky, 4);
    } else {
      g.fillStyle(0xff_f6_b6).fillRect(x + 16, y + 9, 8, 2);
    }
    g.fillStyle(0xff_fb_e6)
      .fillRect(x + 5, y + 15, 3, 3)
      .fillRect(x + 32, y + 9, 3, 3);
  }
  for (let i = 0; i < 43; i += 3) {
    const ridge = 30 + Math.round(Math.abs(16 - i) / 3);
    const hill = 33 + Math.round(Math.abs(31 - i) / 4);
    const width = Math.min(3, 43 - i);
    g.fillStyle(night ? 0x34_53_5b : 0x6e_a8_66).fillRect(x + i, y + ridge, width, 46 - ridge);
    g.fillStyle(night ? 0x1d_3c_43 : 0x37_74_54).fillRect(x + i, y + hill, width, 46 - hill);
  }
};

const gauge = (g: Ink, x: number, y: number, w: number, amount: number, color: number) => {
  const fill = Math.round((w - 2) * Math.min(1, Math.max(0, amount)));
  block(g, x, y, w, 15, 0x22_14_13);
  block(g, x + 1, y + 1, w - 2, 13, 0x65_41_32);
  if (fill > 0) {
    g.fillStyle(amount < 0.25 ? 0xc1_3c_3a : color, 1).fillRect(x + 1, y + 1, fill, 13);
    g.fillStyle(0xff_ff_ff, 0.25).fillRect(x + 1, y + 1, fill, 2);
    g.fillStyle(0x20_16_0f, 0.25).fillRect(x + 1, y + 12, fill, 2);
  }
};

export const drawVitals = (g: Ink, x: number, y: number, w: number, hp: number, energy: number) => {
  motif(g, x + 11, y + 9, coin, 2);
  motif(g, x + 10, y + 31, heart, 1.5);
  motif(g, x + 12, y + 48, bolt, 1.5);
  gauge(g, x + 30, y + 29, w - 41, hp, 0xda_4d_4c);
  gauge(g, x + 30, y + 47, w - 41, energy, 0x52_9f_52);
};

export const drawSlot = (g: Ink, x: number, y: number, size: number, selected: boolean) => {
  const left = Math.round(x - size / 2);
  const top = Math.round(y - size / 2);
  block(g, left, top, size, size, selected ? cream : 0x42_23_1a);
  block(g, left + 2, top + 2, size - 4, size - 4, selected ? 0xdf_8f_31 : 0xb8_79_45);
  block(g, left + 3, top + 4, size - 6, size - 7, selected ? 0xff_da_7c : 0xf2_d0_92);
  if (selected) {
    g.fillStyle(0xff_f5_c0, 1).fillRect(left + 5, top + 4, size - 10, 2);
    g.fillStyle(0xff_dd_75, 1)
      .fillRect(x - 6, top - 5, 12, 3)
      .fillRect(x - 3, top - 2, 6, 3);
  }
};
