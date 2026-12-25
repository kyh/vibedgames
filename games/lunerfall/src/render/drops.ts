import type Phaser from "phaser";

import type { RelicSign } from "../data/relics.ts";
import type { FallKind } from "../sys/director.ts";
import {
  cometTail,
  debris,
  arrowStreak,
  explosion,
  gather,
  groundShock,
  impactRing,
  soulBurst,
  sparkle,
} from "../sys/fx.ts";
import { canvasTexture, css } from "./terrain.ts";

export type DropKind = "rift" | "shard" | "heart" | "meteor" | "mark" | "cache";

const MOON = 0xcf_e2_ff;
const TEAL = 0x34_e5_c8;
const PINK = 0xff_4d_6d;
const GOLD = 0xff_d1_5c;
const DANGER = 0xff_4d_6d;

const FALLS: readonly FallKind[] = ["relic", "heart", "shards"];

export const FALL_COLOR = { heart: PINK, relic: 0xb0_8c_ff, shards: GOLD } satisfies Record<
  FallKind,
  number
>;

export const fallCode = (fall: FallKind) => FALLS.indexOf(fall);
export const fallOf = (code: number) => FALLS[Math.round(code)] ?? "relic";

const INKS = new Map(
  Object.entries({
    a: 0x9a_f7_e6,
    c: 0x5a_64_78,
    d: 0x1c_22_2e,
    g: 0x34_e5_c8,
    k: 0x0a_0c_11,
    l: 0xb9_c6_dd,
    m: 0x86_93_ab,
    p: 0xff_4d_6d,
    q: 0xff_a3_b4,
    r: 0xb3_24_45,
    w: 0xff_ff_ff,
  }),
);

const ART = {
  "drop:arrow": [
    ".kk........kk...",
    "kppkkkkkkkkkwwk.",
    ".kpppppppppqwwwk",
    "kppkkkkkkkkkwwk.",
    ".kk........kk...",
  ],
  "drop:cache": [
    "......kkkk......",
    "....kkllllkk....",
    "...kllwwllmmk...",
    "..kllwwkllmmmk..",
    ".kllllkwwkmmmck.",
    ".klllkwwwwkmmck.",
    ".kmmkwwwwwwkcck.",
    ".kmmmkwwwwkcccdk",
    ".kcmmmkwwkccccdk",
    "kccccmmkkccccddk",
    "kdccccccccccdddk",
    ".kkkkkkkkkkkkkk.",
  ],
  "drop:heart": [
    ".kkk.kkk.",
    "kpqpkpppk",
    "kqwppppk.",
    "kpqpppprk",
    "kpppppprk",
    ".kpppprk.",
    "..kpprk..",
    "...krk...",
    "....k....",
  ],
  "drop:meteor": [
    "....kkkkkk....",
    "..kkllllllkk..",
    ".kllwwwllllmk.",
    ".klwwllkkllmk.",
    "kllwllkcckllmk",
    "klllllkcckllmk",
    "kllllllkkllmmk",
    "kllkkllllllmmk",
    "klkcckllllmmck",
    ".kkcckllmmmck.",
    ".kmkkmmmmmcck.",
    "..kkmmmmcckk..",
    "....kkkkkk....",
  ],
  "drop:shard": ["..k..", ".kak.", ".kwk.", "kawgk", "kagk.", "kagk.", ".kgk.", ".kk..", ".k..."],
};

const SIGNS = {
  "sign:blade": [
    ".......ww",
    "......www",
    ".....www.",
    "....www..",
    "w..www...",
    "wwwww....",
    ".www.....",
    "wwwww....",
    "ww..w....",
  ],
  "sign:bolt": [
    "....www..",
    "...www...",
    "..www....",
    ".wwwwww..",
    "....www..",
    "...www...",
    "..www....",
    "..w......",
    ".w.......",
  ],
  "sign:fang": [
    "www...www",
    "wwwwwwwww",
    ".www.www.",
    ".www.www.",
    ".ww...ww.",
    "..w...w..",
    ".........",
    "....w....",
    "...www...",
  ],
  "sign:heart": [
    ".........",
    ".ww...ww.",
    "wwww.wwww",
    "wwwwwwwww",
    "wwwwwwwww",
    ".wwwwwww.",
    "..wwwww..",
    "...www...",
    "....w....",
  ],
  "sign:shard": [
    "....w....",
    "...www...",
    "..wwwww..",
    ".wwwwwww.",
    ".wwwwwww.",
    ".wwwwwww.",
    "..wwwww..",
    "...www...",
    "....w....",
  ],
  "sign:star": [
    "....w....",
    "....w....",
    "...www...",
    "wwwwwwwww",
    ".wwwwwww.",
    "..wwwww..",
    "..wwwww..",
    ".www.www.",
    ".w.....w.",
  ],
  "sign:ward": [
    "wwwwwwwww",
    "wwwwwwwww",
    "ww.www.ww",
    "wwwwwwwww",
    "wwwwwwwww",
    ".wwwwwww.",
    ".wwwwwww.",
    "..wwwww..",
    "....w....",
  ],
  "sign:wave": [
    "....w....",
    "....w....",
    "..w.w.w..",
    "...www...",
    "....w....",
    "w.......w",
    ".w.....w.",
    "wwwwwwwww",
    ".........",
  ],
} satisfies Record<`sign:${RelicSign}`, readonly string[]>;

const paint = (scene: Phaser.Scene, key: string, rows: readonly string[]) => {
  const width = Math.max(...rows.map((r) => r.length));
  const texture = canvasTexture(scene, key, width, rows.length);

  for (const [y, row] of rows.entries()) {
    for (let x = 0; x < row.length; x += 1) {
      const ink = INKS.get(row.charAt(x));

      if (ink !== undefined) {
        texture.context.fillStyle = css(ink);
        texture.context.fillRect(x, y, 1, 1);
      }
    }
  }

  texture.refresh();
};

const RIFT_W = 22;
const RIFT_H = 46;

const paintRift = (scene: Phaser.Scene) => {
  const texture = canvasTexture(scene, "drop:rift", RIFT_W, RIFT_H);
  const ctx = texture.context;

  for (let y = 0; y < RIFT_H; y += 1) {
    const k = Math.sin((y / (RIFT_H - 1)) * Math.PI);
    const mid = RIFT_W / 2 + Math.round(Math.sin(y * 0.9) * 1.4);
    const half = k * 6;

    for (let x = 0; x < RIFT_W; x += 1) {
      const d = Math.abs(x + 0.5 - mid);

      if (d < half - 1.5) {
        ctx.fillStyle = "#05070b";
      } else if (d < half) {
        ctx.fillStyle = "#ffffff";
      } else if (d < half + 4 * k) {
        ctx.fillStyle = `rgba(255,255,255,${(0.42 * (1 - (d - half) / (4 * k))).toFixed(3)})`;
      } else {
        continue;
      }

      ctx.fillRect(x, y, 1, 1);
    }
  }

  texture.refresh();
};

const paintMark = (scene: Phaser.Scene) => {
  const texture = canvasTexture(scene, "drop:mark", 64, 6);
  const ctx = texture.context;

  for (let x = 0; x < 64; x += 1) {
    const edge = Math.abs(x - 31.5) / 32;
    const tip = edge > 0.86 ? 6 : 2;
    ctx.fillStyle = `rgba(255,255,255,${edge > 0.86 ? 1 : 0.55})`;
    ctx.fillRect(x, 6 - tip, 1, tip);
  }

  texture.refresh();
};

/** Bakes the drop sprites once; the HUD borrows the heart and the shard. */
export const ensureDropArt = (scene: Phaser.Scene) => {
  if (scene.textures.exists("drop:rift")) {
    return;
  }

  for (const [key, rows] of [...Object.entries(ART), ...Object.entries(SIGNS)]) {
    paint(scene, key, rows);
  }

  paintRift(scene);
  paintMark(scene);
};

const DEPTHS = { cache: 13, heart: 14, mark: 4, meteor: 47, rift: 7, shard: 14 } satisfies Record<
  DropKind,
  number
>;

/** One loose thing of the night, drawn the same for the host and a guest. */
export const dropSprite = (scene: Phaser.Scene, kind: DropKind, x: number, y: number) => {
  ensureDropArt(scene);

  return scene.add
    .sprite(Math.round(x), Math.round(y), `drop:${kind}`)
    .setOrigin(0.5, 1)
    .setDepth(DEPTHS[kind]);
};

/** An arrow in flight, drawn the same for the host and a guest. */
export const arrowSprite = (scene: Phaser.Scene, x: number, y: number) => {
  ensureDropArt(scene);

  return scene.add.sprite(x, y, "drop:arrow").setDepth(40);
};

/** Point it down its path and leave a streak of light on the way. */
export const flyArrow = (
  spr: Phaser.GameObjects.Sprite,
  p: { x: number; y: number; vx: number; vy: number },
) => {
  const turn = Math.atan2(p.vy, p.vx);
  spr.setPosition(Math.round(p.x), Math.round(p.y)).setRotation(turn);
  arrowStreak(spr.scene, p.x - Math.cos(turn) * 10, p.y - Math.sin(turn) * 10, turn);
};

export interface DropPose {
  kind: DropKind;
  x: number;
  y: number;
  /** Rift, mark, meteor and cache: seconds left. */
  left: number;
  /** A cache's or a meteor's load. */
  code: number;
}

export const RIFT_TIME = 0.85;
export const FALL_TIME = 1.6;

/** Per frame: place it and let it live. */
export const showDrop = (scene: Phaser.Scene, spr: Phaser.GameObjects.Sprite, p: DropPose) => {
  const now = scene.time.now / 1000;
  spr.setPosition(Math.round(p.x), Math.round(p.y));

  switch (p.kind) {
    case "rift": {
      const k = Math.min(1, Math.max(0, 1 - p.left / RIFT_TIME));
      const open = k < 0.75 ? 0.15 + k * 0.6 : 0.6 + (k - 0.75) * 2.4;
      spr
        .setTint(DANGER)
        .setScale(open * (1 + Math.sin(now * 46) * 0.12), 0.35 + k * 0.75)
        .setAlpha(0.55 + k * 0.45);

      if (Math.random() < 0.7) {
        gather(scene, p.x, p.y - 18, DANGER, 20 + Math.random() * 12);
      }

      break;
    }

    case "mark": {
      const k = Math.min(1, Math.max(0, 1 - p.left / FALL_TIME));
      spr
        .setTint(FALL_COLOR[fallOf(p.code)])
        .setScale(1.35 - k * 0.5, 1)
        .setAlpha(0.35 + 0.65 * (Math.floor(now * (6 + k * 14)) % 2));
      break;
    }

    case "meteor": {
      spr.setOrigin(0.5).setRotation(now * 5);
      cometTail(scene, p.x, p.y, FALL_COLOR[fallOf(p.code)]);
      break;
    }

    case "cache": {
      const going = p.left < 4 && Math.floor(now * 8) % 2 === 0;
      const tint = FALL_COLOR[fallOf(p.code)];
      spr.setTint(tint).setAlpha(going ? 0.35 : 1);

      if (Math.random() < 0.12) {
        sparkle(scene, p.x + (Math.random() - 0.5) * 14, p.y - 8, tint, 1);
      }

      break;
    }

    case "shard": {
      const turn = Math.abs(Math.sin(now * 5 + p.x * 0.05));
      spr.setScale(0.35 + turn * 0.65, 1);
      break;
    }

    case "heart": {
      spr.setScale(1 + Math.max(0, Math.sin(now * 7)) * 0.16);
      break;
    }

    default: {
      const unhandled: never = p.kind;
      throw new Error("unhandled case", { cause: unhandled });
    }
  }
};

/** What a drop leaves when it goes: the tear shuts, the moon lands, the loot is taken. */
export const endDrop = (scene: Phaser.Scene, p: DropPose) => {
  switch (p.kind) {
    case "rift": {
      impactRing(scene, p.x, p.y - 16, DANGER, 22);
      sparkle(scene, p.x, p.y - 16, DANGER, 8);
      break;
    }

    case "meteor": {
      const tint = FALL_COLOR[fallOf(p.code)];
      soulBurst(scene, p.x, p.y - 6, tint);
      debris(scene, p.x, p.y - 4, MOON, 22);
      explosion(scene, p.x, p.y - 8, 44, tint);
      groundShock(scene, p.x, p.y, 62, tint);
      break;
    }

    case "cache": {
      impactRing(scene, p.x, p.y - 8, FALL_COLOR[fallOf(p.code)], 26);
      break;
    }

    case "shard": {
      sparkle(scene, p.x, p.y - 4, TEAL, 3);
      break;
    }

    case "heart": {
      sparkle(scene, p.x, p.y - 4, PINK, 9);
      break;
    }

    case "mark": {
      break;
    }

    default: {
      const unhandled: never = p.kind;
      throw new Error("unhandled case", { cause: unhandled });
    }
  }
};
