import * as THREE from "three";
import type { Team } from "../data/config.ts";
import { Part } from "./actor-parts.ts";

const bronze = 0x9d_4b_20;
const coal = 0x30_20_3b;
const gold = 0xff_be_46;
const hide = 0x73_32_22;
const ink = 0x11_15_2e;
const leather = 0xb7_5b_2e;
const light = 0xff_ed_9f;
const silver = 0xdf_ef_ff;
const steel = 0x69_8b_b4;
const white = 0xff_f7_e1;

const sides = [-1, 1] as const;

const knight = (head: Part, sword: Part, shield: Part, cape: Part, cloth: number, trim: number) => {
  head.orb(steel, 0, 0, 0, 21, 21, 20, 0, 0, 18);
  head.orb(silver, 0, 3, 1, 21.2, 19, 20, 0, 0, 18);
  head.band(ink, 0, 0, 0, 21.9, 21.2, 10, 1.05, 0, 0, 20);
  head.band(gold, 0, 6, 0, 21.7, 22.6, 2.3, 1.05, 0, 0, 20);
  head.band(steel, 0, -10, 0, 22, 17.5, 12, 1.08, 0, 0, 16);
  head.band(silver, 0, -8, 0, 22.3, 19, 8, 1.09, 0, 0, 16);
  head.band(gold, 0, -16, 0, 18.5, 17, 2, 1.06);

  for (const s of sides) {
    head.orb(trim, 8 * s, 0, 21, 4, 1.7, 1.5, s * 0.25);
    head.orb(white, 7 * s, 0, 22, 2.6, 0.75, 0.7, s * 0.25);
    head.band(bronze, 20 * s, 0, 0, 7, 7, 6, 1, Math.PI / 2);
    head.band(gold, 23 * s, 0, 0, 5, 5, 2, 1, Math.PI / 2);
    head.orb(steel, 24 * s, 0, 0, 1.7, 3.2, 3.2);

    for (let i = 0; i < 3; i += 1) {
      head.orb(
        ink,
        s * (4 + i * 3.6),
        -9,
        22 - i * 1.3,
        0.85,
        3.4 - i * 0.45,
        1.2,
        s * 0.11,
        -0.35,
      );
      head.orb(light, s * (6 + i * 5), 6, 22 - i * 2, 1, 1, 1);
    }

    head.plate(
      gold,
      [
        [0, 3],
        [s * 16, 8],
        [s * 10, 8],
        [0, 7],
      ],
      22,
      0.5,
    );
  }

  head.gem(gold, 0, 3, 23, 3, 17, 3);
  head.gem(trim, 0, 8, 26, 2.5, 4, 1.6);
  head.band(gold, 0, 21, 0, 4, 7, 5);
  head.orb(cloth, 0, 23, -10, 6, 7, 16, 0, 0.2);
  head.orb(trim, 0, 26, -8, 4.8, 5, 15, 0, 0.2);
  head.orb(cloth, 0, 15, -22, 5, 15, 6, 0, 0.4);

  sword.rod(hide, 2, [0, -13, 0], [0, 13, 0]);
  sword.gem(gold, 0, -13, 0, 4, 5, 4);
  sword.plate(
    silver,
    [
      [-4.8, 10],
      [-4.8, 41],
      [0, 51],
      [4.8, 41],
      [4.8, 10],
    ],
    -1,
    2,
  );
  sword.gem(steel, 0, 29, 1.2, 4, 20, 1.5);
  sword.gem(trim, 0, 25, 2.7, 0.9, 15, 0.6);

  for (const s of sides) {
    sword.rod(gold, 3.8, [0, 11, 0], [s * 13, 15, 0], 1);
    sword.gem(light, s * 12, 15, 0, 2, 3, 2);
  }

  sword.gem(gold, 0, 11, 0, 6, 8, 5);
  sword.gem(trim, 0, 11, 4, 3, 4, 2);

  for (const [k, c, z] of [
    [1, bronze, 4],
    [0.96, gold, 6],
    [0.84, cloth, 8],
  ] as const) {
    shield.plate(
      c,
      [
        [-16 * k, 14 * k],
        [0, 19 * k],
        [16 * k, 14 * k],
        [14 * k, -6 * k],
        [0, -19 * k],
        [-14 * k, -6 * k],
      ],
      z,
      2,
    );
  }

  for (const s of sides) {
    shield.plate(
      light,
      [
        [0, 3],
        [s * 11, 8],
        [s * 8, 3],
        [0, -1],
      ],
      10.6,
      0.4,
    );
    shield.gem(gold, s * 12, 12, 10, 1.5, 1.5, 1);
  }

  shield.gem(gold, 0, 0, 11, 5, 13, 3);
  shield.gem(trim, 0, 2, 13, 3, 6, 2);
  cape.gem(gold, 0, -17, -1.7, 9, 11, 2);
  cape.gem(trim, 0, -17, -3, 6, 8, 1.5);
};

const ranger = (
  head: Part,
  right: Part,
  left: Part,
  cloth: number,
  trim: number,
  rogue: boolean,
) => {
  const hood = rogue ? 0x12_23_45 : cloth;
  const hair = rogue ? 0x3b_c9_9a : 0xff_cf_74;
  head.orb(hood, 0, 2, -3, 23, 23, 22, 0, 0, 18);
  head.orb(gold, 0, 1, 8, 21, 20, 13, 0, 0, 18);
  head.orb(ink, 0, 0, 9, 20, 19, 13, 0, 0, 18);
  head.orb(0xff_bd_8a, 0, -1, 11, 18, 16.8, 12, 0, 0, 18);

  for (const s of sides) {
    head.orb(ink, s * 7, -1, 21.4, 3.6, 5, 1.5, s * -0.2);
    head.orb(rogue ? 0x05_af_9d : 0x32_6d_c2, s * 7, -2.7, 22.3, 2.7, 2.8, 1);
    head.orb(white, s * 7 - 1.1, 0.5, 22.9, 1.2, 1.6, 0.55);
    head.orb(ink, s * 7, 4, 21.8, 5.1, 1, 0.9, s * 0.2);
    head.orb(0xed_85_6c, s * 12, -6, 19.3, 2.8, 1, 0.95);
    head.orb(hair, s * 15, 0, 15, 4, 15, 4, s * 0.16);
    head.orb(hair, s * 8.6, 11, 18, 5.5, 10.7, 4, s * 0.8);
    head.gem(gold, s * 16, -11, 18, 2.2, 4, 2);
    head.orb(hair, s * 16, -16, 11, 4, 7, 4, s * 0.35);
    head.gem(hair, s * 18, -22, 9, 4, 6, 4, s * 0.4);
  }

  head.gem(gold, 0, 17, 17, 6, 7, 3);
  head.gem(trim, 0, 17, 19, 3.5, 5, 2);

  if (rogue) {
    head.orb(hood, 0, -12, 13, 15, 9, 11);
    head.rod(trim, 1, [-10, -8, 21], [0, -6, 24]);
    head.rod(trim, 1, [0, -6, 24], [10, -8, 21]);
    head.orb(hair, 0, 20, -14, 9, 11, 10);
    head.orb(hair, 0, 13, -24, 9, 15, 9, 0, 0.6);
    head.gem(gold, 0, 20, -9, 11, 7, 8);

    for (const s of sides) {
      const blade = s > 0 ? left : right;
      blade.rod(hide, 2, [0, -7, 0], [0, 8, 0]);
      blade.rod(gold, 2, [-7, 8, 0], [7, 8, 0]);
      blade.plate(
        silver,
        [
          [-4, 9],
          [-4, 26],
          [0, 35],
          [4, 21],
          [4, 9],
        ],
        -1,
        1,
      );
      blade.gem(trim, 0, 20, 0.8, 1.9, 11, 1.4);
    }
  } else {
    head.orb(0xb4_43_4a, 0, -10, 21, 2.5, 0.7, 0.7, 0.08);
    head.orb(white, -16, 19, 1, 4, 14, 4, 0.5);
    head.orb(trim, -21, 16, 0, 3, 12, 4, 0.9);
    head.orb(gold, -11, 13, 6, 3, 3, 3);

    for (const s of sides) {
      left.rod(gold, 2.2, [0, 0, 0], [8, s * 18, 0]);
      left.rod(gold, 2.2, [8, s * 18, 0], [1, s * 27, 0], 0.9);
      left.gem(trim, 8, s * 18, 0, 4, 6, 3);
      left.rod(white, 0.4, [1, s * 27, 0], [-5, 0, 0]);
    }

    right.rod(leather, 0.95, [0, -14, 0], [0, 27, 0]);
    right.gem(silver, 0, 27, 0, 3.5, 7, 2);
    right.gem(trim, 0, -12, 0, 2.8, 7, 1);
  }
};

const keg = (part: Part, x: number, y: number, z: number, size: number) => {
  part.band(leather, x, y, z, size, size, size * 2);

  for (const s of sides) {
    part.band(ink, x, y + s * size * 0.7, z, size * 1.04, size * 1.04, size * 0.32);
    part.band(gold, x, y + s * size * 0.7, z, size * 1.06, size * 1.06, size * 0.15);
  }

  part.band(hide, x, y + size, z, size * 0.8, size * 0.8, size * 0.12);
  part.gem(light, x, y, z + size, size * 0.42, size * 0.56, size * 0.14);
};

const goblin = (
  head: Part,
  right: Part,
  left: Part,
  torso: Part,
  cloth: number,
  trim: number,
  id: string,
) => {
  const sage = id === "brewkeeper";
  const fire = id === "emberhex";
  const green = sage ? 0x8b_bd_57 : 0x74_c8_42;
  head.orb(green, 0, 0, 0, 21, 19, 19, 0, 0, 16);
  head.orb(green, 0, -8, 9, 18, 12, 12);
  head.orb(ink, 0, -11, 19, 12, 4, 2, 0.14);

  for (const s of sides) {
    head.rod(green, 8, [16 * s, 1, 0], [34 * s, 12, 0], 0.25);
    head.gem(0xc4_84_50, 23 * s, 5, 5, 10, 4, 2, 0.43 * s);
    head.orb(gold, 24 * s, -1, 2, 2.2, 3, 2.2);
    head.orb(0xff_e3_8e, s * 8, 0, 17, 6, 5, 3, s * 0.35);
    head.orb(ink, s * 7.4, 0, 19, 2.5, 4, 2);
    head.orb(white, s * 7, 1, 21, 1, 1, 0.7);
    head.orb(0x2c_53_22, s * 8.3, 4.3, 18, 8, 2, 2, 0.36 * s);
    head.rod(white, 2, [s * 9, -13, 20], [s * 8, -6, 21], 0);
  }

  head.orb(green, 0, -5, 20, 5, 4, 5);
  head.band(cloth, 0, 10, 0, 19, 22, 6, 0.97);

  if (sage) {
    for (const s of sides) {
      head.orb(white, s * 7, -9, 22, 10, 4, 4, 0.25 * s);
      head.orb(white, s * 4, -17, 16, 6, 10, 5, 0.25 * s);
      head.orb(white, s * 8, 5, 18, 8, 2, 2, 0.25 * s);
    }

    head.band(gold, 0, 14, 0, 10, 27, 6);
    head.band(hide, 0, 19, 0, 4, 19, 8);
    head.gem(trim, 0, 23, 0, 5, 7, 5);
    keg(left, 3, 6, 3, 11);
    right.rod(hide, 2, [0, -22, 0], [0, 36, 0]);
    right.band(gold, 0, 34, 0, 7, 3, 5);
    right.orb(0x6d_ff_a5, 0, 42, 0, 7, 7, 7);
  } else if (fire) {
    for (let i = -2; i <= 2; i += 1) {
      head.orb(0xf7_40_16, 0, 20, -i * 6, 5, 13 - Math.abs(i) * 2, 5, 0, -0.42);
      head.orb(0xff_8d_14, -1, 23, -i * 6, 4, 9 - Math.abs(i) * 2, 4, 0, -0.42);
    }

    right.rod(hide, 2.8, [0, -11, 0], [0, 23, 0], 4);
    right.band(coal, 0, 23, 0, 9, 5, 9);
    right.band(gold, 0, 26, 0, 10, 10, 2);
    right.orb(0xff_58_18, 0, 35, 0, 9, 12, 9);
    right.gem(0xff_ae_17, 2, 42, 0, 8, 17, 6, -0.28);
    right.orb(0xff_f6_4d, 0, 33, 4, 6, 9, 6);
    left.orb(0xff_9f_21, 0, 9, 0, 7, 8, 7);
  } else {
    head.orb(hide, 0, 10, -1, 21, 13, 20);

    for (const s of sides) {
      head.rod(bronze, 8, [s * 8, 12, 12], [s * 8, 14, 20]);
      head.rod(gold, 7, [s * 8, 14, 20], [s * 8, 15, 22]);
      head.rod(0x04_76_94, 5, [s * 8, 15, 22], [s * 8, 15.5, 23]);
      head.orb(white, s * 8 - 1, 17, 24, 2, 1, 0.7, 0.6);
      torso.rod(0xd9_37_21, 4, [s * 18, 30, -12], [s * 28, 63, -15]);
      torso.rod(gold, 1, [s * 28, 63, -15], [s * 31, 69, -14]);
    }

    right.orb(ink, 0, 11, 0, 11, 11, 11);
    right.band(gold, 0, 21, 0, 4, 5, 5);
    right.rod(leather, 1.4, [0, 22, 0], [5, 31, 0]);
    right.gem(0xff_aa_17, 5, 31, 0, 4, 8, 4);
    left.band(0xff_34_24, 0, 7, 0, 4, 4, 25);
    left.band(white, 0, 11, 0, 4.1, 4.1, 6);
  }
};

const monster = (
  head: Part,
  right: Part,
  left: Part,
  torso: Part,
  id: string,
  cloth: number,
  trim: number,
) => {
  const keeper = id === "guardian";
  const skull = id === "skull";
  const gnoll = id === "gnoll";
  const hideColor = gnoll ? 0xd4_70_30 : 0x60_33_4a;
  const beastColor = skull ? white : hideColor;
  const fur = keeper ? steel : beastColor;
  const glow = keeper ? trim : 0xff_67_25;
  head.orb(fur, 0, 0, 0, 23, 21, 20, 0, 0, 16);
  torso.orb(fur, 0, 36, 0, 23, 16, 17);

  for (const s of sides) {
    head.orb(ink, s * 8, 1, 18, 6, skull ? 7 : 5, 3, s * 0.32);
    head.orb(glow, s * 8, 1, 20, 4, 2, 2, s * 0.32);

    if (skull) {
      head.band(white, s * 5, -11, 15, 4, 3, 10);
      continue;
    }

    head.orb(coal, s * 9, 6, 17, 10, 2, 3, s * 0.38);
    head.rod(fur, 8, [s * 16, 6, 1], [s * 29, 21, -3], 0);

    if (!gnoll) {
      head.rod(gold, 8, [s * 17, 9, 0], [s * 24, 12, 0], 7);
      head.rod(white, 7, [s * 24, 12, 0], [s * 33, 18, 1], 4);
      head.rod(white, 4, [s * 33, 18, 1], [s * 37, 32, 5], 0);
    }

    torso.orb(keeper ? cloth : coal, s * 24, 45, 3, 13, 11, 13);
    torso.gem(gold, s * 25, 44, 15, 6, 8, 3);
    torso.rod(white, 4, [s * 30, 50, 4], [s * 36, 61, 4], 0);
  }

  if (!skull) {
    head.orb(keeper ? gold : 0xd6_94_71, 0, -9, 16, 14, 9, 11);
    head.orb(ink, 0, -6, 23, 8, 4, 5);

    for (const s of sides) {
      head.rod(white, 2, [s * 10, -13, 24], [s * 11, -6, 26], 0);
    }

    head.gem(gold, 0, 14, 16, 8, 11, 3);
    head.gem(glow, 0, 14, 18, 4, 7, 3);
    head.band(keeper ? gold : coal, 0, 14, 0, 17, 21, 6);

    if (keeper) {
      for (let i = -2; i <= 2; i += 1) {
        head.gem(gold, i * 7, 20, 11, 5, 13 - Math.abs(i) * 3, 4, -0.22 * i);
      }

      left.gem(cloth, 0, 5, 6, 18, 22, 6);
      left.gem(gold, 0, 5, 11, 13, 17, 4);
      left.gem(trim, 0, 5, 14, 9, 13, 4);
    } else {
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4;
        const b = a + Math.PI / 4;

        head.rod(
          gold,
          1.2,
          [4 * Math.cos(a), -14 + 4 * Math.sin(a), 28],
          [4 * Math.cos(b), -14 + 4 * Math.sin(b), 28],
        );
      }
    }
  }

  right.rod(hide, 2.5, [0, -12, 0], [0, 30, 0]);
  right.band(steel, 0, 26, 0, 9, 8, 16);

  for (let i = -1; i <= 1; i += 1) {
    right.band(gold, 0, 26 + i * 7, 0, 10, 10, 2);
  }

  right.gem(glow, 0, 26, 10, 4, 7, 2);
};

const soldier = (
  head: Part,
  right: Part,
  left: Part,
  id: string,
  cloth: number,
  trim: number,
  red: boolean,
) => {
  head.orb(ink, 0, 0, 0, 21, 19, 19);
  head.band(cloth, 0, 9, 0, 16, 23, 14);
  head.band(gold, 0, 3, 0, 23, 23, 3);
  head.band(red ? 0x65_94_35 : steel, 0, -12, 0, 21, 17, 12);
  head.orb(cloth, 0, 14, 0, 17, 8, 17);

  for (const s of sides) {
    head.orb(trim, s * 7, -2, 18, 3.5, 3, 2.5);

    if (red) {
      head.rod(0x8d_c9_40, 7, [17 * s, 0, 0], [31 * s, 8, 0], 0);
    }
  }

  if (id === "siege") {
    keg(left, 0, 7, 5, 13);
    right.orb(ink, 0, 9, 0, 14, 14, 14);
    right.rod(gold, 2, [0, 21, 0], [7, 31, 0]);
  } else if (id === "ranged") {
    for (const s of sides) {
      left.rod(gold, 2, [0, 0, 0], [6, s * 17, 0]);
      left.rod(gold, 2, [6, s * 17, 0], [0, s * 27, 0]);
      left.rod(white, 0.6, [0, s * 27, 0], [-6, 0, 0]);
    }

    right.rod(hide, 1.5, [0, -7, 0], [0, 22, 0]);
    right.gem(silver, 0, 24, 0, 4, 6, 3);
  } else {
    right.rod(hide, 2, [0, -10, 0], [0, 10, 0]);
    right.gem(silver, 0, 23, 0, 6, 19, 3);
    left.orb(gold, 0, 0, 5, 14, 14, 5);
    left.orb(cloth, 0, 0, 8, 12, 12, 4);
  }
};

const creatureScale = (id: string) => {
  if (["boss", "guardian", "grimhorn"].includes(id)) {
    return 1.65;
  }

  if (id === "gnoll") {
    return 0.93;
  }

  return id === "siege" ? 0.8 : 0.62;
};

const caskArmor = (torso: Part) => {
  torso.band(0x65_31_29, 0, 35, 0, 19, 23, 28, 0.88);

  for (let i = -3; i <= 3; i += 1) {
    torso.rod(leather, 1, [i * 5, 23, 19 - i * i * 0.7], [i * 4, 45, 16 - i * i * 0.7]);
  }

  for (const y of [25, 40]) {
    torso.band(steel, 0, y, 0, y === 25 ? 24 : 22, y === 25 ? 24 : 22, 4, 0.91);
    torso.band(gold, 0, y, 0, y === 25 ? 24.2 : 22.2, y === 25 ? 24.2 : 22.2, 1.3, 0.91);
  }

  torso.gem(gold, 0, 33, 19, 7, 7, 2);
  torso.gem(0x65_ff_af, 0, 33, 21, 4, 5, 2);
};

const costume = (torso: Part, id: string, cloth: number, trim: number) => {
  if (id === "stormcaller") {
    torso.rod(hide, 6, [6, 22, -23], [21, 56, -21]);
    torso.rod(gold, 6.5, [19, 51, -21], [21, 56, -21]);

    for (let i = -1; i <= 1; i += 1) {
      torso.rod(leather, 1, [21 + i * 3, 56, -21], [26 + i * 4, 68, -21]);
      torso.gem(white, 26 + i * 4, 68, -21, 2, 6, 2, -0.35);
    }
  }

  if (id === "duskblade" || id === "stormcaller") {
    torso.band(id === "duskblade" ? 0x13_24_47 : hide, 0, 34, 0, 16, 17, 10, 0.95);
    torso.rod(leather, 2, [-10, 45, 13], [11, 30, 14]);
    torso.rod(gold, 1, [-10, 44, 15], [11, 29, 16]);
    torso.band(id === "duskblade" ? 0x3b_c9_9a : trim, 0, 27, 0, 18, 19, 4, 0.89);

    for (const s of sides) {
      torso.gem(id === "duskblade" ? 0x3b_c9_9a : white, s * 20, 45, 12, 6, 4, 2, -s * 0.4);
    }
  }

  if (id === "boomtinker") {
    torso.band(hide, 0, 31, 0, 18, 18, 11);

    for (let i = -2; i <= 2; i += 1) {
      const z = 18 - i * i;
      torso.band(0xe3_2e_12, i * 6, 32, z, 2.8, 2.8, 12);
      torso.band(light, i * 6, 31, z, 2.9, 2.9, 3);
      torso.band(coal, i * 6, 38, z, 1.8, 1.8, 2);
    }

    for (const s of sides) {
      torso.orb(steel, s * 21, 44, 2, 10, 8, 11);
      torso.gem(gold, s * 22, 44, 13, 3, 3, 2);
    }
  }

  if (id === "brewkeeper") {
    caskArmor(torso);
  }

  if (id === "emberhex") {
    torso.band(0x70_27_41, 0, 24, 0, 17, 21, 15, 0.86);

    for (let i = -2; i <= 2; i += 1) {
      torso.gem(0xff_89_1b, i * 7, 22, 17 - i * i, 3, 6, 2, -i * 0.14);
    }

    for (const s of sides) {
      torso.rod(ink, 3, [s * 24, 46, 3], [s * 30, 56, 4], 0);
      torso.rod(gold, 2, [s * 24, 46, 3], [s * 28, 53, 4], 1);
    }
  }

  if (id === "ironvow") {
    torso.plate(
      cloth,
      [
        [-7, 28],
        [7, 28],
        [7, 18],
        [0, 12],
        [-7, 18],
      ],
      15,
      1,
    );
    torso.gem(gold, 0, 21, 17, 3, 6, 1);

    for (const s of sides) {
      torso.band(steel, s * 21, 37, 2, 11, 10, 3, 0.96, s * 0.18);
      torso.orb(gold, s * 21, 44, 11, 3, 3, 2);
      torso.gem(trim, s * 21, 44, 13, 1.7, 2.2, 1);
    }
  }
};

const sculpt = (id: string, team: Team) => {
  const red = team === "dire";
  const cloth = red ? 0xd5_20_35 : 0x18_57_d8;
  const trim = red ? 0xff_81_35 : 0x30_e3_ff;
  const knightHero = id === "ironvow";

  const hero = [
    "ironvow",
    "duskblade",
    "stormcaller",
    "emberhex",
    "boomtinker",
    "brewkeeper",
  ].includes(id);

  const head = new Part();
  const torso = new Part();
  const foot = new Part();
  const right = new Part();
  const left = new Part();
  const cape = new Part();

  foot.orb(ink, 0, -6, 0, 6, 10, 6);
  foot.orb(hide, 0, -13, 2, 7, 6, 10);
  foot.band(gold, 0, -10, 0, 7, 6, 2);

  if (knightHero) {
    foot.orb(steel, 0, -13, 6, 7, 5.8, 7);
    foot.gem(silver, 0, -9, 7, 6, 6, 4);
  }

  torso.band(cloth, 0, 30, 0, 13, 19, 24, 0.86);
  torso.orb(knightHero ? steel : cloth, 0, 41, 0, 18, 13, 15);
  torso.band(hide, 0, 30, 0, 17, 18, 6, 0.89);
  torso.gem(gold, 0, 30, 16, 6, 5, 2);
  torso.gem(trim, 0, 30, 17, 3, 3, 2);
  torso.band(cloth, 0, 48, 0, 17, 19, 6, 0.95);

  for (const s of sides) {
    torso.orb(ink, s * 18, 40, 2, 7, 8, 7);
    torso.band(gold, s * 20, 40, 2, 10, 11, 3, 0.96, s * 0.18);
    torso.orb(knightHero ? silver : cloth, s * 20, 44, 2, 10, 7, 10);

    if (hero) {
      torso.orb(gold, s * 13, 45, 12, 3, 3, 3);
      torso.rod(gold, 1.1, [s * 13, 45, 12], [0, 38, 16]);
      torso.band(leather, s * 15, 29, 8, 4, 4, 8);
    }
  }

  torso.gem(gold, 0, 39, 16, 5, 6, 3);
  torso.gem(trim, 0, 39, 18, 3, 4, 2);

  for (const hand of [left, right]) {
    hand.orb(hide, 0, 0, 0, 6.4, 6.4, 6.4);
    hand.band(knightHero ? steel : leather, 0, 4, -4, 6, 7, 10, 1, 0, -0.8);
    hand.band(gold, 0, 2, -2, 7, 7, 2, 1, 0, -0.8);
  }

  if (hero) {
    cape.plate(
      cloth,
      [
        [-11, 0],
        [11, 0],
        [21, -34],
        [0, -39],
        [-21, -34],
      ],
      -1,
      2,
    );

    for (const s of sides) {
      cape.rod(gold, 1, [s * 18, -31, -1], [0, -36, -1]);
      cape.rod(gold, 1, [s * 18, -31, -1], [s * 10, -1, -1]);
    }
  }

  costume(torso, id, cloth, trim);

  if (knightHero) {
    knight(head, right, left, cape, cloth, trim);
  } else if (id === "duskblade" || id === "stormcaller") {
    ranger(head, right, left, cloth, trim, id === "duskblade");
  } else if (hero) {
    goblin(head, right, left, torso, cloth, trim, id);
  } else if (["melee", "siege", "ranged"].includes(id)) {
    soldier(head, right, left, id, cloth, trim, red);
  } else {
    monster(head, right, left, torso, id, cloth, trim);
  }

  return {
    head: head.finish(),
    torso: torso.finish(),
    foot: foot.finish(),
    right: right.finish(),
    left: left.finish(),
    cape: hero ? cape.finish() : null,
    scale: hero ? 1 : creatureScale(id),
  };
};

const library = new Map<string, ReturnType<typeof sculpt>>();

const finish = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.68,
  metalness: 0.04,
});

const mount = (
  parent: THREE.Group,
  geometry: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
) => {
  const mesh = new THREE.Mesh(geometry, finish);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);

  return mesh;
};

export const createActor = (id: string, team: Team) => {
  const key = id + team;
  let model = library.get(key);

  if (!model) {
    model = sculpt(id, team);
    library.set(key, model);
  }

  const root = new THREE.Group();
  root.scale.setScalar(model.scale);
  const upper = new THREE.Group();
  root.add(upper);

  mount(upper, model.torso, 0, 0, 0);
  const head = mount(upper, model.head, 0, 65, 1);
  const cape = model.cape ? mount(upper, model.cape, 0, 47, -12) : null;
  const rightFoot = mount(root, model.foot, -9, 19, 0);
  const leftFoot = mount(root, model.foot, 9, 19, 0);

  const arm = (x: number, geometry: THREE.BufferGeometry) => {
    const shoulder = new THREE.Group();
    upper.add(shoulder);
    shoulder.position.set(x, 41, 2);
    const hand = mount(shoulder, geometry, 0, -10, 12);
    hand.rotation.z = x < 0 ? 0.32 : -0.13;
    hand.rotation.y = x < 0 ? -0.14 : 0.3;

    return shoulder;
  };

  const right = arm(-24, model.right);
  const left = arm(24, model.left);

  const archer = id === "stormcaller" || id === "ranged";
  const rogue = id === "duskblade";
  const offhand = rogue ? 0.95 : 0.16;

  const pose = (t: number, move: number, attack: number, cast: number) => {
    const breath = Math.sin(3.6 * t);
    const step = Math.sin(t * 14) * move;
    const hit = Math.sin(Math.PI * attack);
    const spell = Math.sin(Math.PI * cast);
    const swipe = Math.sin(Math.PI * 2 * attack) * hit;
    const lean = 0.18 * move + 0.18 * hit - 0.11 * spell;
    upper.rotation.set(lean, 0.11 * step + 0.68 * swipe - 0.34 * spell, 0.04 * step - 0.07 * spell);
    upper.position.set(0, 0.8 * breath + 3 * Math.abs(step), -32 * lean);
    head.rotation.set(
      -0.12 - 0.6 * lean + 0.028 * breath,
      -0.08 * step - 0.55 * swipe + 0.09 * Math.sin(t * 1.8),
      -0.04 * breath,
    );
    rightFoot.rotation.x = step * 0.72;
    leftFoot.rotation.x = -step * 0.72;
    rightFoot.position.y = 19 + Math.max(0, step) * 4;
    leftFoot.position.y = 19 + Math.max(0, -step) * 4;
    right.position.z = 2 + (archer ? 0 : 15) * hit;
    right.rotation.set(
      0.1 +
        0.035 * breath +
        0.35 * step +
        (archer ? 1.1 : 1.04) * hit -
        0.78 * swipe -
        0.75 * spell,
      (archer ? 0.92 : 0.65) * hit,
      0.21 * hit + 0.36 * spell,
    );
    left.position.z = 2 + (archer || rogue ? 10 : 0) * hit + 12 * spell;
    left.rotation.set(
      -0.04 -
        0.28 * step +
        (archer ? -0.54 : offhand) * hit +
        (rogue ? 0.74 : 0) * swipe -
        0.48 * spell,
      (archer || rogue ? -0.78 : 0) * hit - 0.4 * spell,
      0.07 * breath - 0.42 * spell,
    );

    if (cape) {
      cape.rotation.x = 0.22 + 0.43 * move + 0.14 * hit + 0.07 * Math.sin(t * 5);
    }
  };

  pose(0, 0, 0, 0);

  return { root, pose };
};
