import { cream, gold, ink, oval, paint } from "./fighter-ink.ts";
import type { Pen } from "./fighter-ink.ts";
import type { Hero } from "./types.ts";

const white = "#fffdfa";
const ice = "#c5d9ed";
const orange = "#ff8729";
const black = "#20233c";

const eyes = (c: Pen, tint: string, closed: boolean, sclera = white) => {
  paint(c, ink, "M-15 -8 Q-3 -8 13 0 L12 3 L-4 -1 Z M15 0 L26 -7 L24 -2 L16 3 Z");

  if (closed) {
    paint(c, ink, "M-6 8 L3 0 L13 2 Z M16 1 L22 1 L25 7 Z");

    return;
  }

  paint(c, sclera, "M-8 -3 L12 2 Q10 10 -1 7 Q-5 6 -8 -3 M16 2 L24 -3 Q25 7 20 7 Q17 7 16 2", 1.25);
  paint(c, ink, "M-1 -2 L11 1 C14 11 -4 11 -1 -2 M19 1 L24 -2 Q25 7 21 7 Q18 6 19 1");
  paint(c, tint, "M0 0 Q2 5 9 4 Q2 11 0 0 M20 2 L23 5 Q20 8 20 2");
  oval(c, white, 5, 1.6, 1.7, 1.7);
  oval(c, white, 21, 1.6, 1, 1);
};

const foxEar = (c: Pen, x: number, angle: number) => {
  c.save();
  c.translate(x, -14);
  c.rotate(angle);
  paint(c, orange, "M-10 5 Q-13 -5 -8 -24 Q9 -16 12 1 Z", 2.6);
  paint(c, black, "M-11 1 L-8 -24 Q4 -17 10 -5 L3 -8 L3 -4 L-7 3 Z");
  paint(c, cream, "M-8 5 L-7 -6 L-5 -4 L-6 -15 L4 -5 L0 -6 L5 2 Z");
  c.restore();
};

const kiro = (c: Pen, swing: number, closed: boolean) => {
  foxEar(c, 16, 0.73 + swing);
  paint(
    c,
    orange,
    "M-25 -2 Q-24 -17 -11 -21 L-17 -25 L-5 -25 L-9 -30 Q3 -29 7 -24 L7 -27 Q26 -21 26 3 L31 8 L28 15 L9 23 L-11 22 L-27 13 L-23 10 L-32 3 Z",
    2.7,
  );
  paint(c, "#e54d14", "M-27 5 L-24 -11 L-10 -16 L-15 -6 L-5 -2 L-12 15 Z");
  foxEar(c, -17, -0.24 + swing);
  paint(
    c,
    "#ffbc44",
    "M-12 -22 L-5 -22 L-7 -26 L5 -21 L6 -23 L15 -19 Q2 -21 -3 -14 L-3 -18 L-8 -16 Z",
  );
  paint(
    c,
    cream,
    "M-30 4 L-21 5 L-24 -2 Q-11 8 1 7 L13 9 Q18 4 28 6 L31 10 Q29 17 16 20 L2 23 L-14 20 L-25 14 L-19 14 Z",
  );
  paint(c, "#edb691", "M-21 15 L-11 16 L-14 12 Q-3 20 18 18 L4 23 L-12 20 Z");
  paint(
    c,
    "#c53114",
    "M-14 -14 Q7 -27 19 -20 Q2 -18 -4 -11 L-4 -14 Z M21 -20 Q15 -9 6 -7 Q13 -12 11 -17 Z",
  );
  paint(c, orange, "M-2 -17 Q21 -33 31 -10 Q23 -17 17 -16 L17 -9 L13 -15 Z", 1);
  paint(c, "#ffd064", "M0 -18 Q18 -30 28 -15 Q17 -23 0 -18 Z");
  eyes(c, "#ffc333", closed);
  paint(c, ink, "M20 9 Q26 6 31 8 Q29 13 26 13 Z M0 11 Q13 17 24 13 Q10 24 0 11");
  paint(c, white, "M5 14 L9 15 L7 17 Z M10 15 L19 15 L12 17 Z");
};

const bao = (c: Pen, swing: number, closed: boolean) => {
  for (const x of [-21, 19]) {
    oval(c, black, x, -19 + swing * 4, 10, 10, 2.8);
    oval(c, ink, x, -20 + swing * 4, 6, 6);
  }

  paint(
    c,
    white,
    "M-30 -2 Q-27 -19 -6 -24 L-12 -29 L2 -26 L-2 -30 Q23 -25 27 -3 C36 10 28 23 5 24 Q-28 26 -33 11 L-36 5 L-32 5 L-35 1 Z",
    2.8,
  );
  paint(
    c,
    ice,
    "M-28 -8 Q-27 17 -7 18 L-10 14 Q4 20 27 16 Q17 26 -8 23 Q-29 22 -34 6 L-28 8 L-32 2 Z",
  );
  paint(
    c,
    black,
    "M-16 0 C-14 -12 -5 -11 7 -4 Q13 -1 9 5 C4 16 -23 19 -16 0 M17 -3 Q23 -13 27 -6 Q34 8 26 12 Q17 10 17 -3",
  );
  paint(c, "#545775", "M-14 5 Q-11 -4 -7 -3 L-10 -6 L-3 -3 Q-9 -3 -14 5 M-9 11 L-1 10 L-5 12 Z");
  eyes(c, gold, closed);
  paint(c, ink, "M8 10 Q15 7 21 10 Q20 13 15 14 Q9 13 8 10 M3 16 Q15 18 23 15 Q18 21 3 16");
  paint(c, ink, "M-8 -12 L-3 -15 L5 -9 Z M17 -11 L21 -15 L24 -14 Z");
  paint(c, ice, "M-13 -18 L-1 -22 L-4 -25 L10 -19 L0 -20 L4 -17 Z");
};

const bunnyEar = (c: Pen, x: number, angle: number) => {
  c.save();
  c.translate(x, -15);
  c.rotate(angle);
  paint(c, white, "M-8 1 C-16 -40 7 -60 10 -34 Q12 -16 5 1 Z", 2.7);
  paint(c, "#ff8bae", "M-4 -3 Q-4 -32 4 -37 Q8 -29 2 -5 Z");
  paint(c, "#ffc9d4", "M-3 -6 Q0 -27 6 -29 L3 -12 Z");
  paint(c, ice, "M-9 -5 L7 -10 L6 -6 L2 -1 L-8 3 Z");
  c.restore();
};

const yuna = (c: Pen, swing: number, closed: boolean) => {
  bunnyEar(c, 9, 0.16 + swing);
  bunnyEar(c, -13, -0.64 + swing * 1.4);
  c.save();
  c.translate(-24, -12);
  c.rotate(swing * 2);
  paint(c, white, "M6 4 Q-10 -14 -25 7 L-20 6 L-24 13 Q-9 6 -5 15 L-2 9 Z", 2.4);
  paint(c, ice, "M-22 11 L-13 5 L-18 6 L-8 2 L-6 12 L-12 9 Z");
  paint(c, "#203b80", "M5 -3 L-16 -13 L-10 -7 L-19 -7 L-4 1 L-8 9 L-3 9 L3 12 Z", 1.5);
  c.restore();
  paint(
    c,
    white,
    "M-23 -7 Q-21 -23 -4 -23 L-9 -28 Q2 -28 7 -23 L6 -27 Q24 -23 25 -1 L29 6 L26 6 L30 10 Q20 24 -3 21 L-16 20 L-13 17 L-26 15 L-22 12 L-31 11 L-25 5 L-30 6 Z",
    2.6,
  );
  paint(
    c,
    ice,
    "M-23 -8 L-17 -13 L-18 0 L-11 -3 L-17 8 L-10 6 L-13 12 L-4 11 L-7 15 Q4 20 21 16 Q13 23 -13 19 L-10 16 L-24 14 L-20 11 L-29 10 L-22 4 L-28 5 Z",
  );
  paint(c, ice, "M-25 -7 L5 -22 L12 -23 L17 -4 L11 -9 L12 -14 L-6 -8 L-3 -14 Z");
  paint(
    c,
    white,
    "M-22 -11 Q-12 -21 8 -21 Q25 -28 29 -7 L22 -13 Q21 -8 15 -5 L12 -18 Q1 -10 -11 -7 L-6 -12 Z",
    0.8,
  );
  paint(c, ice, "M-16 -12 L6 -19 L-9 -12 Z M14 -19 Q20 -16 16 -7 Z");
  paint(c, ink, "M-13 -10 L-3 -4 L-8 -3 Z M24 -4 L26 -10 L21 -4 Z");
  eyes(c, "#28ebff", closed);
  paint(c, "#ee628b", "M13 10 Q19 8 22 10 L17 13 Z M-13 8 L-5 9 L-11 12 Z M-6 13 L-3 10 L-3 13 Z");
  paint(c, ink, "M7 13 Q14 17 17 12 Q20 15 24 13 Q21 17 17 15 Q13 18 7 13");
};

const kage = (c: Pen, swing: number, closed: boolean) => {
  c.save();
  c.translate(-6, -14);
  c.rotate(swing);
  paint(c, "#5540a0", "M-10 7 Q-16 -3 -32 -17 L-13 -13 L-21 -26 Q2 -22 10 -5 Z", 2.6);
  paint(c, "#be86ff", "M-16 -22 L-4 -16 L1 -10 L-11 -14 Z");
  c.restore();
  paint(
    c,
    "#292848",
    "M-24 -9 L-32 -19 L-12 -17 L-20 -25 L-2 -22 L-8 -29 Q23 -24 24 -6 L29 -13 L25 5 L22 15 L1 24 L-19 21 L-15 17 L-31 16 L-23 10 L-36 10 L-25 0 L-32 -1 Z",
    2.7,
  );
  paint(
    c,
    "#575490",
    "M-28 -17 L-13 -13 L-18 -8 L1 -14 L-7 -15 L5 -18 L-1 -25 L16 -19 L22 -10 L5 -14 L-11 -5 L-20 -6 L-24 -3 L-22 -10 Z M-32 8 L-17 0 L-22 7 L-12 4 L-15 10 L-5 9 L-12 14 L-24 14 L-18 9 Z",
  );
  paint(c, ink, "M-18 -7 L3 -5 L14 -2 L26 -9 L23 9 L9 13 L-6 10 Z");
  paint(c, "#b37aff", "M-16 -9 L-4 -9 L10 -1 L-2 -5 Z M4 -21 L16 -16 L18 -12 L18 -7 Z");
  eyes(c, "#e88dff", closed, "#fcafff");
  paint(c, "#b47dff", "M-12 3 L-3 8 L-9 8 Z M-5 14 L0 10 L2 11 Z");
  paint(c, "#ed8024", "M4 13 L26 11 Q22 18 13 19 Z", 1.5);
  paint(c, gold, "M5 12 Q12 7 15 4 C24 1 35 7 35 18 Q29 12 24 12 L16 15 Z", 2.1);
  paint(c, "#fff5ac", "M10 10 Q20 1 29 8 L20 7 Z");
  paint(c, ink, "M21 8 L25 8 L22 10 Z");
};

const faces = { bao, kage, kiro, yuna };

export const paintHead = (c: Pen, hero: Hero, swing = 0, closed = false) => {
  c.save();
  c.lineJoin = "round";
  faces[hero](c, swing, closed);
  c.restore();
};
