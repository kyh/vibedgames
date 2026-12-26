import type Phaser from "phaser";

import { finish } from "../sys/backlog.ts";
import { figureWork } from "./figure.ts";
import type { Brush, Figure, Paint, Pose } from "./figure.ts";

const INK = 0x0a_0c_11;
const CLOAK = 0x23_27_38;
const CLOTH = 0x3b_41_5a;
const BONE = 0xf4_f7_fb;
const ASHEN = 0xa9_b4_cc;
const STEEL = 0xc6_d4_ea;

const ROSE = 0xe0_46_7c;
const VIOLET = 0xa8_6c_ff;
const AMBER = 0xff_c2_4a;
const EMBER = 0xff_7a_2c;
const HOT = 0xff_e6_9a;
const FROST = 0x7f_c8_ff;

const legs = (b: Brush, pose: Pose, spread: number, color: number) => {
  const step = pose.stride * spread;
  b.box(-4 + step, -4, 3, 4, color);
  b.box(2 - step, -4, 3, 4, color);
};

const eyes = (b: Brush, pose: Pose, x: number, y: number, color = INK) => {
  if (pose.shut) {
    b.box(x, y + 1, 2, 1, color);
    b.box(x + 4, y + 1, 2, 1, color);

    return;
  }

  b.box(x, y, 2, 2, color);
  b.box(x + 4, y, 2, 2, color);
};

const warrior: Paint = (b, pose) => {
  legs(b, pose, 3, INK);
  b.robe({ bottom: -3, cx: 0, hem: 9, top: -15, upper: 6 }, CLOTH, CLOAK);
  b.box(-3, -9, 11, 2, ROSE);
  b.disc(2, -17, 7, 6, ASHEN);
  b.disc(3, -17, 6, 5, BONE);
  b.poly(
    [
      [-5, -20],
      [-9, -27],
      [-6, -27],
      [-1, -22],
    ],
    BONE,
  );
  b.poly(
    [
      [6, -22],
      [11, -28],
      [12, -25],
      [9, -19],
    ],
    BONE,
  );
  eyes(b, pose, 2, -18);
  b.box(3, -14, 5, 1, INK);

  const a = pose.swing;

  if (pose.raise > 0) {
    const tip = -24 - pose.raise * 22;
    b.line([5, -10], [9, -17], 3, INK);
    b.poly(
      [
        [6, -18],
        [5, tip + 7],
        [9, tip],
        [13, tip + 7],
        [12, -18],
      ],
      BONE,
    );
    b.box(5, -19, 9, 2, INK);
  } else if (a > 0.4) {
    b.poly(
      [
        [8, -12],
        [25, -12],
        [30, -7],
        [25, -3],
        [8, -8],
      ],
      BONE,
    );
    b.line([5, -10], [11, -9], 3, INK);
  } else {
    const back = -a;
    const hx = 9 - back * 12;
    const hy = -10 - back * 12;
    b.line([5, -10], [hx, hy], 3, INK);
    b.poly(
      [
        [hx - back * 3, hy - 2],
        [hx + 12 - back * 20, hy - 5 - back * 9],
        [hx + 13 - back * 16, hy + 3 - back * 9],
        [hx + 1, hy + 3],
      ],
      STEEL,
    );
  }
};

const spearman: Paint = (b, pose) => {
  const step = pose.stride * 5;
  b.line([-2, -14], [-4 + step, -1], 2, INK);
  b.line([2, -14], [4 - step, -1], 2, INK);
  b.robe({ bottom: -11, cx: 0, hem: 5, top: -27, upper: 4 }, CLOTH, CLOAK);
  const wag = Math.sin(pose.sway * Math.PI * 2) * 2;
  b.poly(
    [
      [-3, -26],
      [-14, -23 + wag],
      [-10, -20 + wag],
      [-15, -17 + wag],
      [-3, -20],
    ],
    ROSE,
  );
  b.disc(2, -31, 5, 5, ASHEN);
  b.disc(3, -31, 4, 4, BONE);
  b.poly(
    [
      [-1, -35],
      [2, -45],
      [5, -35],
    ],
    BONE,
  );
  eyes(b, pose, 1, -32);

  if (pose.raise > 0) {
    const tip = -34 - pose.raise * 32;
    b.line([8, -4], [8, tip + 10], 2, 0x6a_4a_5c);
    b.poly(
      [
        [4, tip + 13],
        [8, tip],
        [13, tip + 13],
      ],
      BONE,
    );
    b.box(6, tip + 13, 5, 3, ROSE);
    b.line([2, -20], [8, -26], 3, INK);

    return;
  }

  const reach = pose.swing * 9;
  const y = -19 - Math.max(0, -pose.swing) * 2;
  b.line([-18 + reach, y - 1], [22 + reach, y], 2, 0x6a_4a_5c);
  b.poly(
    [
      [21 + reach, y - 4],
      [34 + reach, y],
      [21 + reach, y + 4],
    ],
    BONE,
  );
  b.box(18 + reach, y - 2, 3, 5, ROSE);
  b.box(3 + reach * 0.5, y - 1, 3, 3, INK);
};

const archer: Paint = (b, pose) => {
  legs(b, pose, 4, INK);
  b.robe({ bottom: -3, cx: -2, hem: 8, top: -17, upper: 4 }, CLOTH, CLOAK);
  b.box(-12, -24, 5, 14, 0x5a_38_4a);
  b.box(-12, -27, 1, 3, BONE);
  b.box(-10, -28, 1, 4, BONE);
  b.box(-8, -27, 1, 3, BONE);
  b.poly(
    [
      [-8, -16],
      [-9, -22],
      [-2, -29],
      [5, -26],
      [7, -18],
      [3, -15],
    ],
    CLOAK,
  );
  b.disc(3, -20, 4, 4, BONE);
  eyes(b, pose, 1, -21);

  const pull = Math.max(0, -pose.swing);
  const x = 12;
  b.line([x - 3, -35], [x + 3, -28], 2, AMBER);
  b.line([x + 3, -28], [x + 4, -18], 2, AMBER);
  b.line([x + 4, -18], [x + 3, -8], 2, AMBER);
  b.line([x + 3, -8], [x - 3, -1], 2, AMBER);
  const nock = x - 3 - pull * 10;
  b.line([x - 3, -34], [nock, -18], 1, ASHEN);
  b.line([nock, -18], [x - 3, -2], 1, ASHEN);

  if (pull > 0.1) {
    b.line([nock, -18], [x + 9 - pull * 4, -18], 1, BONE);
    b.box(x + 8 - pull * 4, -19, 3, 3, pose.glow > 0.7 ? HOT : BONE);
  }

  b.line([2, -15], [nock, -18], 2, INK);
};

const bomber: Paint = (b, pose) => {
  const step = pose.stride * 3;
  b.box(-6 + step, -4, 4, 4, INK);
  b.box(2 - step, -4, 4, 4, INK);
  const fat = 1 + pose.glow * 0.14;
  b.disc(0, -13, 11 * fat, 10 * fat, INK);
  b.disc(1, -13, 9 * fat, 8 * fat, 0x3a_30_3c);
  b.disc(3, -16, 5, 3, 0x5a_4a_58);
  const fire = pose.glow > 0.55 ? HOT : EMBER;
  b.line([-7, -9], [-3, -12], 1, fire);
  b.line([-3, -12], [-5, -16], 1, fire);
  b.poly(
    [
      [-2, -12],
      [10, -12],
      [8, -7],
      [0, -7],
    ],
    fire,
  );
  b.box(1, -12, 2, 2, INK);
  b.box(5, -12, 2, 2, INK);
  b.box(2, -8, 2, 1, INK);
  b.box(6, -8, 2, 1, INK);

  if (pose.shut) {
    b.box(1, -17, 3, 1, fire);
    b.box(6, -17, 3, 1, fire);
  } else {
    b.box(1, -18, 3, 3, fire);
    b.box(6, -18, 3, 3, fire);
  }

  b.box(-3, -26, 6, 4, 0x5a_4a_58);
  const bend = Math.sin(pose.sway * Math.PI * 2) * 2;
  b.line([0, -26], [-3 + bend, -31], 1, ASHEN);
  b.disc(-3 + bend, -32, 2 + pose.glow * 2, 2 + pose.glow * 2, EMBER);
  b.box(-4 + bend, -33, 2, 2, HOT);
};

const warden: Paint = (b, pose) => {
  const step = pose.stride * 3;
  b.box(-10 + step, -6, 6, 6, INK);
  b.box(1 - step, -6, 6, 6, INK);
  b.robe({ bottom: -5, cx: -3, hem: 12, top: -26, upper: 11 }, 0x3e_4c_66, 0x26_2e_42);
  b.disc(-12, -25, 6, 5, 0x5c_70_92);
  b.disc(7, -25, 5, 5, 0x5c_70_92);
  b.box(-8, -39, 12, 12, 0x5c_70_92);
  b.box(-8, -39, 4, 12, 0x3e_4c_66);
  b.box(-3, -34, 8, 3, INK);
  b.box(0, -33, 4, 1, pose.shut ? 0x5c_70_92 : FROST);
  b.poly(
    [
      [-7, -39],
      [-13, -46],
      [-9, -47],
      [-3, -40],
    ],
    BONE,
  );
  b.poly(
    [
      [1, -40],
      [6, -47],
      [9, -44],
      [4, -38],
    ],
    BONE,
  );

  const a = pose.swing;

  if (a > 0.4) {
    b.line([4, -20], [24, -14], 3, INK);
    b.poly(
      [
        [20, -26],
        [33, -22],
        [34, -6],
        [22, -5],
      ],
      STEEL,
    );
    b.box(24, -21, 5, 13, BONE);
  } else {
    const back = Math.max(0, -a);
    b.line([-10, -20], [-12 - back * 3, -34 - back * 12], 3, INK);
    b.poly(
      [
        [-19 - back * 3, -38 - back * 14],
        [-6 - back * 3, -40 - back * 14],
        [-5 - back * 3, -30 - back * 14],
        [-18 - back * 3, -28 - back * 14],
      ],
      STEEL,
    );
  }
};

const stormcaller: Paint = (b, pose) => {
  const drift = Math.sin(pose.sway * Math.PI * 2) * 2;
  b.poly(
    [
      [-5, -28],
      [5, -28],
      [8, -8],
      [4 + drift, 0],
      [1, -6],
      [-3 + drift, 1],
      [-6, -6],
      [-10 + drift, -1],
      [-8, -12],
    ],
    0x30_24_52,
  );
  b.poly(
    [
      [0, -28],
      [5, -28],
      [8, -8],
      [4 + drift, 0],
      [1, -6],
    ],
    0x4c_3a_80,
  );
  b.disc(2, -29, 5, 4, INK);
  eyes(b, pose, 1, -30, pose.glow > 0.5 ? BONE : 0xd8_b8_ff);
  b.poly(
    [
      [-15, -31],
      [0, -44],
      [4, -44],
      [17, -31],
      [10, -29],
      [-9, -29],
    ],
    0x6a_52_a8,
  );
  b.poly(
    [
      [2, -44],
      [4, -44],
      [17, -31],
      [10, -29],
      [2, -30],
    ],
    0x8c_70_d0,
  );
  b.box(-15, -31, 32, 1, 0xd8_b8_ff);

  const up = Math.max(0, -pose.swing) * 9 + Math.max(0, pose.swing) * 4;
  b.line([4, -22], [13, -24 - up * 0.6], 2, INK);
  b.line([13, -8 - up], [13, -38 - up], 2, 0x5a_44_7a);
  const r = 4 + pose.glow * 2.5;
  b.disc(13, -42 - up, r, r, VIOLET);
  b.disc(14, -43 - up, r * 0.55, r * 0.55, BONE);

  if (pose.glow > 0.35) {
    b.line([13, -42 - up], [20, -49 - up], 1, BONE);
    b.line([20, -49 - up], [21, -45 - up], 1, BONE);
    b.line([13, -42 - up], [7, -50 - up], 1, BONE);
  }
};

const fallen: Paint = (b, pose) => {
  const step = pose.stride * 5;
  b.line([-3, -14], [-5 + step, -1], 3, INK);
  b.line([3, -14], [5 - step, -1], 3, INK);
  const drift = Math.sin(pose.sway * Math.PI * 2) * 3;
  b.poly(
    [
      [-6, -31],
      [5, -31],
      [9, -12],
      [3, -7],
      [-2, -10],
      [-14 + drift, -4],
      [-11, -11],
      [-19 + drift, -12],
    ],
    0x2a_12_2e,
  );
  b.poly(
    [
      [0, -31],
      [5, -31],
      [9, -12],
      [3, -7],
      [0, -10],
    ],
    0x58_1e_4a,
  );
  b.box(-6, -30, 12, 2, 0xff_3d_7f);
  b.disc(2, -36, 6, 6, INK);
  b.poly(
    [
      [-6, -39],
      [-8, -50],
      [-1, -44],
      [6, -44],
      [13, -50],
      [11, -38],
      [6, -40],
      [-1, -40],
    ],
    BONE,
  );
  b.disc(3, -36, 5, 4, BONE);
  eyes(b, pose, 1, -37, 0xff_3d_7f);

  if (pose.swing > 0.4) {
    b.line([5, -24], [20, -16], 2, 0x7a_5a_74);
    b.poly(
      [
        [4, -34],
        [22, -36],
        [36, -24],
        [38, -8],
        [30, -20],
        [18, -28],
      ],
      0xff_8a_b4,
    );
    b.poly(
      [
        [6, -34],
        [22, -36],
        [36, -24],
        [38, -8],
        [32, -22],
        [20, -32],
      ],
      BONE,
    );
  } else {
    const back = Math.max(0, -pose.swing);
    const hx = 8 - back * 8;
    const hy = -23 - back * 8;
    b.line([hx - 6 + back * 14, hy + 20], [hx + 4 - back * 12, hy - 28], 2, 0x7a_5a_74);
    b.poly(
      [
        [hx + 6 - back * 12, hy - 29],
        [hx - 8 - back * 14, hy - 34],
        [hx - 22 - back * 14, hy - 27],
        [hx - 27 - back * 14, hy - 14],
        [hx - 18 - back * 14, hy - 23],
        [hx - 6 - back * 14, hy - 26],
      ],
      BONE,
    );
    b.box(hx - 1, hy - 1, 4, 4, INK);
  }
};

const FOES = {
  archer: { foot: 6, h: 48, height: 30, paint: archer, w: 68 },
  bomber: { bounce: 4, drive: 2, foot: 6, h: 50, height: 28, paint: bomber, w: 48 },
  fallen: { bounce: 3, drive: 8, foot: 6, h: 84, height: 46, paint: fallen, w: 92 },
  spearman: { bounce: 3, drive: 9, foot: 6, h: 76, height: 44, paint: spearman, w: 112 },
  stormcaller: { drive: 2, floats: true, foot: 8, h: 78, height: 46, paint: stormcaller, w: 60 },
  warden: { bounce: 1, drive: 5, foot: 6, h: 70, height: 44, paint: warden, w: 96 },
  warrior: { foot: 6, h: 56, height: 26, paint: warrior, w: 80 },
} satisfies Record<string, Figure>;

const isFoe = (key: string): key is keyof typeof FOES => key in FOES;

/** Every foe painted here, in the order the nights bring them. */
export const FOE_KEYS = [
  "warrior",
  "spearman",
  "archer",
  "bomber",
  "fallen",
  "warden",
  "stormcaller",
] as const;

/** Paints one foe's sheet, a frame at a time, unless it already stands painted. */
export const foeWork = (scene: Phaser.Scene, key: keyof typeof FOES) =>
  figureWork(scene, key, FOES[key]);

/** The same, now; a name with a sheet of its own needs nothing. */
export const ensureFoe = (scene: Phaser.Scene, key: string) => {
  if (isFoe(key)) {
    finish(foeWork(scene, key));
  }
};

/** Where a painted foe's feet stand on its frame, 0..1 down; null for a sheet of its own. */
export const foeOrigin = (key: string) =>
  isFoe(key) ? (FOES[key].h - FOES[key].foot) / FOES[key].h : null;
