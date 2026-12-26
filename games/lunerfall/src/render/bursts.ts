import type Phaser from "phaser";

import { sfx } from "../audio/sfx.ts";
import { bossKind } from "../data/bosses.ts";
import {
  debris,
  explosion,
  gather,
  groundShock,
  hitSpark,
  impactRing,
  lightning,
  popText,
  scorch,
  shockRing,
  soulBurst,
  sparkle,
} from "../sys/fx.ts";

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
const SPAN = 1024;

/** Where a spark jumps to, folded into the one number a burst carries. */
export const sparkTo = (dx: number, dy: number) =>
  (Math.round(dx) + SPAN / 2) * SPAN + Math.round(dy) + SPAN / 2;

/** How hard the view should shake for it, where it lands. */
export const BURST_SHAKE = {
  bolt: 0.3,
  clang: 0.06,
  crack: 0.4,
  cut: 0,
  ember: 0.9,
  nova: 0.45,
  quake: 0.3,
  slay: 0.9,
  smite: 0.3,
  spark: 0,
  vigil: 0.7,
  ward: 0,
} satisfies Record<BurstKind, number>;

const flare = (scene: Phaser.Scene, { x, y, r }: BurstAt, color: number) => {
  explosion(scene, x, y, Math.min(52, r * 0.5), color);
  shockRing(scene, x, y, r, color);
  shockRing(scene, x, y, r * 0.7, 0xff_ff_ff);
  soulBurst(scene, x, y, color);
};

/** Drawn and heard the same by the host and a guest. */
export const showBurst = (scene: Phaser.Scene, b: BurstAt) => {
  const { x, y, r } = b;

  switch (b.kind) {
    case "bolt": {
      lightning(scene, x + (Math.random() - 0.5) * 50, y - 230, x, y, STORM);
      lightning(scene, x, y - 120, x, y, 0xff_ff_ff);
      impactRing(scene, x, y - 4, STORM, 20);
      scorch(scene, x, y, 34, STORM);
      debris(scene, x, y - 2, 0x2a_33_40, 6);
      sfx.bolt("local");
      break;
    }

    case "nova": {
      flare(scene, b, STAR);
      sfx.nova("local");
      break;
    }

    case "ember": {
      flare(scene, b, EMBER);
      popText(scene, x, y - 24, "LAST EMBER", "#ffb45c");
      sfx.nova("essential");
      break;
    }

    case "vigil": {
      flare(scene, b, LAMP);
      groundShock(scene, x, y + 14, 90, LAMP);
      sfx.vigil("essential");
      break;
    }

    case "clang": {
      hitSpark(scene, x, y, STEEL, 9);
      sparkle(scene, x, y, 0xff_ff_ff, 4);
      sfx.clang("local");
      break;
    }

    case "crack": {
      impactRing(scene, x, y, STEEL, 30);
      debris(scene, x, y, 0x86_9c_bc, 16);
      popText(scene, x, y - 18, "BROKEN", "#ffd15c");
      sfx.crack("local");
      break;
    }

    case "cut": {
      hitSpark(scene, x, y, MOON, 6);
      debris(scene, x, y, FALLEN, 4);
      sfx.cut("local");
      break;
    }

    case "quake": {
      groundShock(scene, x, y, r, MOON);
      sfx.slam("local");
      break;
    }

    case "smite": {
      const { tint } = bossKind(r);
      explosion(scene, x, y - 8, 22, tint);
      impactRing(scene, x, y - 4, tint, 22);

      for (let up = 0; up < 5; up += 1) {
        hitSpark(scene, x, y - 8 - up * 15, tint, 3);
      }

      scorch(scene, x, y, 34, tint);
      debris(scene, x, y - 2, tint, 8);
      sfx.boom("local");
      break;
    }

    case "ward": {
      impactRing(scene, x, y, WARD, 20);
      popText(scene, x, y - 13, "WARD", "#9b8cff");
      break;
    }

    case "spark": {
      const dy = (r % SPAN) - SPAN / 2;
      const dx = Math.floor(r / SPAN) - SPAN / 2;
      lightning(scene, x, y, x + dx, y + dy, CHAIN);
      break;
    }

    case "slay": {
      flare(scene, b, FALLEN);
      explosion(scene, x, y, 60, 0xff_ff_ff);

      for (let i = 0; i < 16; i += 1) {
        gather(scene, x, y, FALLEN, 60);
      }

      sfx.boom("essential");
      break;
    }

    default: {
      const unhandled: never = b.kind;
      throw new Error("unhandled case", { cause: unhandled });
    }
  }
};
