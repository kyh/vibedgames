import type Phaser from "phaser";

import { sfx } from "../audio/sfx.ts";
import { COLORS } from "../config.ts";
import { bossKind } from "../data/bosses.ts";
import {
  debris,
  explosion,
  gather,
  groundShock,
  hitBurst,
  hitSpark,
  impactRing,
  lightning,
  popText,
  scorch,
  shockRing,
  soulBurst,
  sparkle,
} from "../sys/fx.ts";
import { FALL_COLOR, fallOf } from "./drops.ts";

/** One-off moments a guest has to see too, in wire order. */
export const BURST_KINDS = [
  "bolt",
  "nova",
  "ember",
  "vigil",
  "clang",
  "crack",
  "cut",
  "quake",
  "slay",
  "smite",
  "ward",
  "spark",
  "slam",
  "mend",
  "gore",
  "prick",
  "thud",
  "return",
  "open",
  "duel",
  "fell",
] as const;

export type BurstKind = (typeof BURST_KINDS)[number];

export interface BurstAt {
  kind: BurstKind;
  x: number;
  y: number;
  r: number;
}

const STORM = 0xb9_9c_ff;
const STAR = 0xff_e0_8a;
const EMBER = 0xff_7a_3c;
const STEEL = 0xbf_e4_ff;
const LAMP = 0xff_d1_5c;
const FALLEN = 0xff_3d_7f;
const MOON = 0xcf_e2_ff;
const WARD = 0x9b_8c_ff;
const CHAIN = 0x9a_ec_ff;
const HEAL = 0x34_e5_c8;
const BLOOD = COLORS.magenta;
const SPAN = 1024;

/** Where a spark jumps to, folded into the one number a burst carries. */
export const sparkTo = (dx: number, dy: number) =>
  (Math.round(dx) + SPAN / 2) * SPAN + Math.round(dy) + SPAN / 2;

/** How far a boss's slam reaches and whose it is, folded the same way. */
export const slamOf = (reach: number, biome: number) => Math.round(reach) * SPAN + biome;

/** How hard the view should shake for it, where it lands. */
export const BURST_SHAKE = {
  bolt: 0.3,
  clang: 0.06,
  crack: 0.4,
  cut: 0,
  duel: 0.3,
  ember: 0.9,
  fell: 0.85,
  gore: 0,
  mend: 0,
  nova: 0.45,
  open: 0,
  prick: 0,
  quake: 0.3,
  return: 0,
  slam: 0.55,
  slay: 0.9,
  smite: 0.3,
  spark: 0,
  thud: 0,
  vigil: 0.7,
  ward: 0,
} satisfies Record<BurstKind, number>;

const flare = (scene: Phaser.Scene, { x, y, r }: BurstAt, color: number) => {
  explosion(scene, x, y, Math.min(52, r * 0.5), color);
  shockRing(scene, x, y, r, color);
  shockRing(scene, x, y, r * 0.7, 0xff_ff_ff);
  soulBurst(scene, x, y, color);
};

const BURSTS: Record<BurstKind, (scene: Phaser.Scene, b: BurstAt) => void> = {
  bolt: (scene, { x, y }) => {
    lightning(scene, x + (Math.random() - 0.5) * 50, y - 230, x, y, STORM);
    lightning(scene, x, y - 120, x, y, 0xff_ff_ff);
    impactRing(scene, x, y - 4, STORM, 20);
    scorch(scene, x, y, 34, STORM);
    debris(scene, x, y - 2, 0x2a_33_40, 6);
    sfx.bolt("local");
  },

  clang: (scene, { x, y }) => {
    hitSpark(scene, x, y, STEEL, 9);
    sparkle(scene, x, y, 0xff_ff_ff, 4);
    sfx.clang("local");
  },

  crack: (scene, { x, y }) => {
    impactRing(scene, x, y, STEEL, 30);
    debris(scene, x, y, 0x86_9c_bc, 16);
    popText(scene, x, y - 18, "BROKEN", "#ffd15c");
    sfx.crack("local");
  },

  cut: (scene, { x, y }) => {
    hitSpark(scene, x, y, MOON, 6);
    debris(scene, x, y, FALLEN, 4);
    sfx.cut("local");
  },

  duel: (scene, { r, x, y }) => {
    hitBurst(scene, x, y, r, BLOOD, true);
    sfx.hit("local");
  },

  ember: (scene, b) => {
    const { x, y } = b;
    flare(scene, b, EMBER);
    popText(scene, x, y - 24, "LAST EMBER", "#ffb45c");
    sfx.nova("essential");
  },

  fell: (scene, { x, y }) => {
    impactRing(scene, x, y, BLOOD, 36);
  },

  gore: (scene, { r, x, y }) => {
    hitBurst(scene, x, y, r, BLOOD, true);
  },

  mend: (scene, { r, x, y }) => {
    sfx.heal("local");

    if (r > 0) {
      impactRing(scene, x, y, HEAL, 26);
      popText(scene, x, y - 22, `+${r} HP`, "#ff8fa3");
    }
  },

  nova: (scene, b) => {
    flare(scene, b, STAR);
    sfx.nova("local");
  },

  open: (scene, { r, x, y }) => {
    debris(scene, x, y, FALL_COLOR[fallOf(r)], 12);

    if (fallOf(r) !== "relic") {
      sfx.pickup("local");
    }
  },

  prick: (scene, { x, y }) => {
    hitBurst(scene, x, y, 1, BLOOD, false);
    sfx.prick();
  },

  quake: (scene, { r, x, y }) => {
    groundShock(scene, x, y, r, MOON);
    sfx.slam("local");
  },

  return: () => {
    sfx.rift();
  },

  slam: (scene, { r, x, y }) => {
    const reach = Math.floor(r / SPAN);
    const { tint } = bossKind(r % SPAN);
    explosion(scene, x, y, reach, tint);
    groundShock(scene, x, y + 6, reach, tint);
    sfx.boom("local");
  },

  slay: (scene, b) => {
    const { x, y } = b;
    flare(scene, b, FALLEN);
    explosion(scene, x, y, 60, 0xff_ff_ff);

    for (let i = 0; i < 16; i += 1) {
      gather(scene, x, y, FALLEN, 60);
    }

    sfx.boom("essential");
  },

  smite: (scene, { r, x, y }) => {
    const { tint } = bossKind(r);
    explosion(scene, x, y - 8, 22, tint);
    impactRing(scene, x, y - 4, tint, 22);

    for (let up = 0; up < 5; up += 1) {
      hitSpark(scene, x, y - 8 - up * 15, tint, 3);
    }

    scorch(scene, x, y, 34, tint);
    debris(scene, x, y - 2, tint, 8);
    sfx.boom("local");
  },

  spark: (scene, { r, x, y }) => {
    const dy = (r % SPAN) - SPAN / 2;
    const dx = Math.floor(r / SPAN) - SPAN / 2;
    lightning(scene, x, y, x + dx, y + dy, CHAIN);
  },

  thud: (scene, { x, y }) => {
    hitSpark(scene, x, y, BLOOD, 3);
    sfx.thud();
  },

  vigil: (scene, b) => {
    const { x, y } = b;
    flare(scene, b, LAMP);
    groundShock(scene, x, y + 14, 90, LAMP);
    sfx.vigil("essential");
  },

  ward: (scene, { x, y }) => {
    impactRing(scene, x, y, WARD, 20);
    popText(scene, x, y - 13, "WARD", "#9b8cff");
  },
};

/** Drawn and heard the same by the host and a guest. */
export const showBurst = (scene: Phaser.Scene, b: BurstAt) => {
  BURSTS[b.kind](scene, b);
};
