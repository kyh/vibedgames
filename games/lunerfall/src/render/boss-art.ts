import type Phaser from "phaser";

import { figureWork } from "./figure.ts";
import type { Brush, Figure, Paint, Pose } from "./figure.ts";

const INK = 0x0a_0c_11;
const BONE = 0xf4_f7_fb;
const ASHEN = 0xa9_b4_cc;

const wag = (pose: Pose, px: number, at = 0) => Math.sin((pose.sway + at) * Math.PI * 2) * px;

const glare = (b: Brush, pose: Pose, x: number, y: number, gap: number, color: number) => {
  const tall = pose.shut ? 1 : 3;
  b.box(x, y + (pose.shut ? 1 : 0), 4, tall, color);
  b.box(x + gap, y + (pose.shut ? 1 : 0), 4, tall, color);
};

const bellwether: Paint = (b, pose) => {
  const step = pose.stride * 5;
  b.box(-13 + step, -9, 9, 9, INK);
  b.box(4 - step, -9, 9, 9, INK);
  const swing = pose.swing * 8;
  b.line([0, -12], [swing, -4], 3, 0x5a_3a_22);
  b.disc(swing, -4, 5, 4, 0xe0_a8_4a);
  b.robe({ bottom: -8, cx: 0, hem: 23, top: -40, upper: 11 }, 0xb0_78_34, 0x6a_42_24);
  b.robe({ bottom: -12, cx: 5, hem: 7, top: -38, upper: 3 }, 0xe0_a8_4a, 0xc8_90_3c);
  b.box(-24, -11, 48, 4, 0x8a_5a_2a);
  b.box(-24, -11, 48, 1, 0xff_d8_82);
  b.box(-13, -36, 27, 2, 0x5a_36_1e);
  b.box(-17, -22, 35, 2, 0x5a_36_1e);

  if (pose.glow > 0.4) {
    b.box(-24, -12, 48, 2, 0xff_f0_c0);
    b.box(-13, -36, 27, 1, 0xff_f0_c0);
  }

  for (const side of [-1, 1]) {
    const x = 4 + side * 7;
    const at = (dx: number) => x + side * dx;
    b.poly(
      [
        [at(0), -58],
        [at(11), -62],
        [at(20), -55],
        [at(21), -44],
        [at(14), -36],
        [at(7), -39],
        [at(14), -45],
        [at(13), -52],
        [at(5), -53],
        [at(0), -51],
      ],
      side < 0 ? ASHEN : BONE,
    );
    b.line([at(9), -61], [at(8), -53], 1, 0x5a_60_78);
    b.line([at(17), -57], [at(13), -51], 1, 0x5a_60_78);
    b.line([at(20), -47], [at(14), -46], 1, 0x5a_60_78);
  }

  b.poly(
    [
      [-6, -57],
      [14, -57],
      [16, -49],
      [10, -36],
      [6, -33],
      [2, -33],
      [-2, -36],
      [-8, -49],
    ],
    INK,
  );
  b.poly(
    [
      [-4, -56],
      [12, -56],
      [14, -49],
      [9, -37],
      [5, -34],
      [3, -34],
      [-1, -37],
      [-6, -49],
    ],
    BONE,
  );
  b.poly(
    [
      [-4, -56],
      [0, -56],
      [0, -37],
      [-1, -37],
      [-6, -49],
    ],
    ASHEN,
  );
  b.box(2, -38, 2, 2, INK);
  b.box(6, -38, 2, 2, INK);
  glare(b, pose, -2, -49, 9, pose.glow > 0.4 ? 0xe8_7a_20 : INK);
};

const cinderking: Paint = (b, pose) => {
  const step = pose.stride * 5;
  b.box(-17 + step, -8, 11, 8, INK);
  b.box(6 - step, -8, 11, 8, INK);
  const lick = wag(pose, 3);
  const hot = pose.glow > 0.45 ? 0xff_f0_b0 : 0xff_c2_4a;

  for (const [x, up] of [
    [-12, 12],
    [-4, 19],
    [5, 15],
    [12, 10],
  ] as const) {
    const flame = up + pose.glow * 9 + wag(pose, 3, x / 10);
    b.poly(
      [
        [x - 5, -46],
        [x + lick, -46 - flame],
        [x + 6, -46],
      ],
      0xff_5a_24,
    );
    b.poly(
      [
        [x - 2, -46],
        [x + lick, -46 - flame * 0.6],
        [x + 4, -46],
      ],
      hot,
    );
  }

  b.box(-21, -44, 42, 37, INK);
  b.box(-19, -42, 38, 33, 0x4a_34_38);
  b.box(-19, -42, 9, 33, 0x30_22_2a);
  b.box(-19, -42, 38, 2, 0x7a_54_4c);
  b.box(-12, -28, 30, 17, INK);
  b.box(-10, -26, 26, 13, 0xff_5a_24);
  b.disc(4, -17, 11, 5, hot);

  for (let x = -8; x < 16; x += 6) {
    b.box(x, -27, 2, 15, INK);
  }

  glare(b, pose, -4, -37, 11, pose.glow > 0.6 ? 0xff_ff_ff : 0xff_c2_4a);
  b.poly(
    [
      [-17, -44],
      [-19, -53],
      [-11, -48],
      [-6, -55],
      [0, -48],
      [7, -55],
      [11, -48],
      [19, -53],
      [17, -44],
    ],
    0xff_d1_5c,
  );
  b.box(-17, -45, 34, 2, 0xb0_70_2a);

  const reach = pose.swing > 0 ? pose.swing * 12 : pose.swing * 6;
  const lift = Math.max(0, -pose.swing) * 18;
  b.line([18, -28], [25 + reach, -22 - lift], 5, INK);
  b.disc(27 + reach, -20 - lift, 7, 7, 0x4a_34_38);
  b.disc(28 + reach, -21 - lift, 4, 4, 0xff_5a_24);
  b.line([-19, -28], [-25 + reach * 0.4, -14], 5, INK);
  b.disc(-26 + reach * 0.4, -12, 6, 6, 0x30_22_2a);
};

const rimewarden: Paint = (b, pose) => {
  const step = pose.stride * 6;
  b.poly(
    [
      [-10, -20],
      [-2, -20],
      [-3 + step, 0],
      [-12 + step, 0],
    ],
    0x1c_2a_42,
  );
  b.poly(
    [
      [2, -20],
      [10, -20],
      [13 - step, 0],
      [4 - step, 0],
    ],
    0x2c_40_60,
  );
  const tail = wag(pose, 3);
  b.poly(
    [
      [-6, -48],
      [-14, -44],
      [-27 + tail, -6],
      [-20, -10],
      [-16 + tail, -2],
      [-8, -14],
    ],
    0x3a_62_9c,
  );
  b.poly(
    [
      [-11, -48],
      [12, -48],
      [9, -18],
      [-9, -18],
    ],
    0x5a_7c_a8,
  );
  b.poly(
    [
      [0, -48],
      [12, -48],
      [9, -18],
      [1, -18],
    ],
    0x8f_b8_dc,
  );
  b.box(-10, -24, 20, 3, 0x1c_2a_42);
  b.poly(
    [
      [-10, -50],
      [-22, -48],
      [-25, -56],
      [-17, -53],
      [-14, -62],
      [-7, -52],
    ],
    0xd8_f2_ff,
  );
  b.poly(
    [
      [8, -51],
      [18, -47],
      [24, -55],
      [17, -53],
      [14, -61],
      [6, -53],
    ],
    0xd8_f2_ff,
  );
  b.box(-6, -62, 14, 14, 0x5a_7c_a8);
  b.box(1, -62, 7, 14, 0x8f_b8_dc);
  b.box(-1, -56, 10, 4, INK);
  b.box(3, -55, 5, pose.shut ? 1 : 2, pose.glow > 0.5 ? 0xff_ff_ff : 0x7f_e8_ff);
  b.poly(
    [
      [-6, -62],
      [-3, -72],
      [0, -65],
      [2, -76],
      [5, -65],
      [9, -71],
      [8, -62],
    ],
    0xd8_f2_ff,
  );

  if (pose.swing > 0.4) {
    b.line([8, -40], [18, -26], 4, 0x2c_40_60);
    b.poly(
      [
        [16, -30],
        [54, -22],
        [62, -14],
        [52, -12],
        [17, -22],
      ],
      0xd8_f2_ff,
    );
    b.poly(
      [
        [17, -25],
        [54, -18],
        [60, -14],
        [52, -12],
        [17, -22],
      ],
      0x7f_c8_ff,
    );
  } else {
    const back = Math.max(0, -pose.swing);
    const hx = 14 - back * 14;
    const hy = -30 - back * 26;
    b.line([8, -42], [hx, hy], 4, 0x2c_40_60);
    b.poly(
      [
        [hx - 3, hy + 2],
        [hx + 6 - back * 16, hy - 32],
        [hx + 12 - back * 20, hy - 38],
        [hx + 14 - back * 16, hy - 30],
        [hx + 4, hy + 3],
      ],
      0xd8_f2_ff,
    );
    b.box(hx - 6, hy, 13, 3, 0x1c_2a_42);
  }
};

const blightmaw: Paint = (b, pose) => {
  const gape = 5 + (pose.swing > 0.4 ? 15 : Math.max(0, -pose.swing) * 21) + wag(pose, 1.2);

  for (const x of [-26, -14, 2, 12]) {
    const step = pose.stride * 4 * (x % 4 === 0 ? 1 : -1);
    b.line([x, -10], [x - 3 + step, -1], 4, 0x0c_18_20);
  }

  b.disc(-14, -16, 23, 14, 0x12_2a_34);
  b.disc(-12, -19, 20, 10, 0x1e_4a_54);

  for (const [x, up] of [
    [-32, 9],
    [-24, 14],
    [-15, 17],
    [-6, 14],
  ] as const) {
    b.poly(
      [
        [x - 3, -22],
        [x - 5 + wag(pose, 1.5), -24 - up],
        [x + 4, -26],
      ],
      0x9c_ff_5a,
    );
  }

  b.poly(
    [
      [-6, -14],
      [10, -9],
      [31, -8 + gape * 0.1],
      [32, -3],
      [8, 0],
      [-10, -4],
    ],
    0x6a_9a_8c,
  );
  b.poly(
    [
      [0, -11],
      [27, -8],
      [24, -12 - gape],
      [2, -18 - gape * 0.4],
    ],
    0x6a_16_38,
  );
  b.poly(
    [
      [4, -10],
      [20, -9],
      [16, -12],
      [6, -13],
    ],
    0xff_5a_9a,
  );
  b.poly(
    [
      [-10, -30 - gape * 0.3],
      [8, -33 - gape],
      [30, -20 - gape],
      [33, -13 - gape],
      [12, -18 - gape * 0.6],
      [-6, -14],
    ],
    0x1e_4a_54,
  );
  b.poly(
    [
      [-4, -30 - gape * 0.3],
      [8, -33 - gape],
      [30, -20 - gape],
      [10, -26 - gape * 0.9],
    ],
    0x36_78_7c,
  );

  for (let i = 0; i < 5; i += 1) {
    const x = 8 + i * 5;
    const top = -18 - gape * 0.62 + i * (1.2 - gape * 0.08);
    b.poly(
      [
        [x, top],
        [x + 2, top + 6],
        [x + 5, top],
      ],
      BONE,
    );
    b.poly(
      [
        [x, -8],
        [x + 2, -14],
        [x + 5, -8],
      ],
      BONE,
    );
  }

  const eye = pose.glow > 0.5 ? 0xff_ff_ff : 0xd8_ff_5a;
  const y = -28 - gape * 0.8;
  b.disc(9, y, 3, pose.shut ? 1 : 3, eye);
  b.disc(17, y + 4, 2, pose.shut ? 1 : 2, eye);
  b.box(10, y - 1, 2, 2, INK);
};

const sovereign: Paint = (b, pose) => {
  for (const [x, long, tone] of [
    [-14, 22, 0x24_16_3e],
    [-6, 30, 0x38_22_60],
    [3, 26, 0x24_16_3e],
    [11, 19, 0x38_22_60],
  ] as const) {
    const end = wag(pose, 5, x / 20);
    b.poly(
      [
        [x - 6, -34],
        [x + 7, -34],
        [x + 4 + end, -34 + long],
        [x + end - 1, -30 + long],
      ],
      tone,
    );
  }

  b.disc(0, -44, 22, 21, INK);
  b.disc(0, -44, 20, 19, 0x6a_4a_a8);
  b.disc(3, -45, 18, 17, 0xb8_9c_e8);
  b.disc(5, -46, 15, 14, 0xf0_e8_ff);
  b.disc(-8, -36, 4, 3, 0x8a_6c_c8);
  b.disc(-12, -48, 3, 3, 0x8a_6c_c8);

  if (pose.shut) {
    b.box(-6, -44, 24, 3, INK);
  } else {
    const wide = 8 + pose.glow * 4;
    b.disc(9, -45, wide * 0.8, wide, 0xc2_3c_ff);
    b.disc(10, -45, wide * 0.45, wide * 0.7, INK);
    b.box(11, -50, 3, 3, BONE);

    if (pose.glow > 0.6) {
      b.disc(10, -45, 3, 4, 0xff_ff_ff);
    }
  }

  b.poly(
    [
      [-16, -58],
      [-21, -70],
      [-11, -64],
      [-6, -76],
      [1, -65],
      [9, -76],
      [13, -64],
      [22, -69],
      [16, -57],
      [0, -63],
    ],
    0xff_d1_5c,
  );
  b.poly(
    [
      [-16, -58],
      [0, -63],
      [16, -57],
      [15, -54],
      [0, -60],
      [-15, -55],
    ],
    0xb0_70_2a,
  );

  const spread = pose.swing > 0 ? pose.swing * 10 : pose.swing * 6;
  const up = Math.max(0, -pose.swing) * 16;

  for (const side of [-1, 1]) {
    const x = side * (29 + spread * 0.4) + (side > 0 ? spread : 0);
    b.disc(x, -30 - up, 5, 6, 0x24_16_3e);
    b.disc(x + 1, -31 - up, 3, 4, 0x6a_4a_a8);

    for (const f of [-4, 0, 4]) {
      b.line([x + f, -26 - up], [x + f + side, -19 - up], 2, 0x6a_4a_a8);
    }
  }
};

const BOSSES = {
  bellwether: { bounce: 3, drive: 5, foot: 6, h: 78, height: 58, paint: bellwether, w: 84 },
  blightmaw: { bounce: 2, drive: 7, foot: 6, h: 72, height: 44, paint: blightmaw, w: 96 },
  cinderking: { bounce: 2, drive: 5, foot: 6, h: 90, height: 56, paint: cinderking, w: 104 },
  rimewarden: { bounce: 2, drive: 9, foot: 6, h: 106, height: 70, paint: rimewarden, w: 156 },
  sovereign: { drive: 4, floats: true, foot: 10, h: 104, height: 72, paint: sovereign, w: 104 },
} satisfies Record<string, Figure>;

export type BossSheet = keyof typeof BOSSES;

/** Paints one boss's sheet, a frame at a time, unless it already stands painted. */
export const bossWork = (scene: Phaser.Scene, key: BossSheet) =>
  figureWork(scene, key, BOSSES[key]);

/** Where a boss's feet stand on its frame, 0..1 down. */
export const bossOrigin = (key: BossSheet) => (BOSSES[key].h - BOSSES[key].foot) / BOSSES[key].h;
