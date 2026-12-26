import type Phaser from "phaser";
import { mix } from "../data/biomes.ts";
import { bossKind } from "../data/bosses.ts";
import { BlendModes } from "phaser";

import type { RelicSign } from "../data/relics.ts";
import type { FallKind } from "../sys/director.ts";
import {
  afterImage,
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

export type DropKind = "rift" | "shard" | "heart" | "meteor" | "mark" | "cache" | "bolt" | "beacon";

const MOON = 0xcf_e2_ff;
const PINK = 0xff_4d_6d;
const GOLD = 0xff_d1_5c;
const DANGER = 0xff_4d_6d;

const STORM = 0xb9_9c_ff;
const LAMP = 0xff_d1_5c;

const FALLS: readonly FallKind[] = ["relic", "heart", "shards", "dust"];

export const FALL_COLOR = {
  dust: MOON,
  heart: PINK,
  relic: 0xb0_8c_ff,
  shards: GOLD,
} satisfies Record<FallKind, number>;

export const fallCode = (fall: FallKind) => FALLS.indexOf(fall);
export const fallOf = (code: number) => FALLS[Math.round(code)] ?? "relic";

const INKS = new Map(
  Object.entries({
    a: 0x9a_f7_e6,
    c: 0x5a_64_78,
    d: 0x1c_22_2e,
    g: 0x34_e5_c8,
    h: 0xff_e9_a3,
    k: 0x0a_0c_11,
    l: 0xb9_c6_dd,
    m: 0x86_93_ab,
    o: 0xd9_8a_2b,
    p: 0xff_4d_6d,
    q: 0xff_a3_b4,
    r: 0xb3_24_45,
    w: 0xff_ff_ff,
    y: 0xff_d1_5c,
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
  "drop:beacon": [
    "....kk....",
    "...kmmk...",
    "..kmllmk..",
    ".kmmmmmmk.",
    ".kywwwwyk.",
    ".kywwwwyk.",
    ".kyywwyyk.",
    ".kyywwyyk.",
    ".kmmmmmmk.",
    "..kcmmck..",
    "...kmck...",
    "...kmck...",
    "...kmck...",
    "...kmck...",
    "...kmck...",
    "...kmck...",
    "..kcmmck..",
    ".kccccccdk",
    "kddddddddk",
    ".kkkkkkkk.",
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
  "drop:shard": [
    "...kk..",
    "..khhk.",
    "..kwhk.",
    ".khwyyk",
    ".khhyyk",
    "khwhyok",
    "khhyyk.",
    ".khyok.",
    ".kyok..",
    "..kk...",
  ],
};

const SIGNS = {
  "sign:axe": [
    "..ww.....",
    ".wwwww...",
    "wwwwwww..",
    "wwwwwwww.",
    "wwww.www.",
    ".ww..www.",
    "....www..",
    "...www...",
    "..www....",
  ],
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
  "sign:brand": [
    "....w....",
    "...ww....",
    "...www.w.",
    ".w.wwwww.",
    ".wwwwwww.",
    "..wwwww..",
    "...www...",
    "...www...",
    "..wwwww..",
  ],
  "sign:coin": [
    "..wwwww..",
    ".ww...ww.",
    "ww..w..ww",
    "w..www..w",
    "w..w.w..w",
    "w..www..w",
    "ww..w..ww",
    ".ww...ww.",
    "..wwwww..",
  ],
  "sign:comet": [
    "w..w.....",
    ".w..w....",
    "..w..w...",
    "w..w..w..",
    ".w..wwww.",
    "..wwwwwww",
    "....wwwww",
    "....wwwww",
    ".....www.",
  ],
  "sign:crescent": [
    "...wwww..",
    ".....www.",
    "......www",
    "......www",
    "......www",
    "......www",
    ".....www.",
    "...wwww..",
    ".........",
  ],
  "sign:crown": [
    "....w....",
    "w...w...w",
    "ww.www.ww",
    "wwwwwwwww",
    "wwwwwwwww",
    ".wwwwwww.",
    ".........",
    ".wwwwwww.",
    ".........",
  ],
  "sign:dash": [
    ".........",
    "wwww.ww..",
    "......ww.",
    "www.wwwww",
    "wwwwwwwww",
    "www.wwwww",
    "......ww.",
    "wwww.ww..",
    ".........",
  ],
  "sign:drop": [
    "....w....",
    "....w....",
    "...www...",
    "..wwwww..",
    ".wwwwwww.",
    ".w.wwwww.",
    ".w.wwwww.",
    "..w.www..",
    "...www...",
  ],
  "sign:ember": [
    "....w....",
    "...ww....",
    "...www...",
    "..wwwww..",
    ".www.www.",
    ".ww...ww.",
    ".ww...ww.",
    "..ww.ww..",
    "...www...",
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
  "sign:feather": [
    "......www",
    "....wwww.",
    "...wwwww.",
    "..wwwww..",
    "..wwww.w.",
    ".wwww....",
    ".www.....",
    ".w.......",
    "w........",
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
  "sign:horns": [
    "w.......w",
    "ww.....ww",
    ".ww...ww.",
    ".wwwwwww.",
    "..wwwww..",
    "..w.w.w..",
    "..wwwww..",
    "...www...",
    "....w....",
  ],
  "sign:leaf": [
    "......www",
    "...wwwww.",
    "..wwwww.w",
    ".wwww.ww.",
    ".www.www.",
    ".ww.www..",
    ".w.www...",
    "ww.......",
    "w........",
  ],
  "sign:magnet": [
    ".www.www.",
    "wwww.wwww",
    "www...www",
    ".........",
    "www...www",
    "www...www",
    "wwww.wwww",
    ".wwwwwww.",
    "..wwwww..",
  ],
  "sign:mirror": [
    "..wwwww..",
    ".w.....w.",
    "w..ww...w",
    "w.ww....w",
    "w.w.....w",
    "w.......w",
    ".w.....w.",
    "..wwwww..",
    "...www...",
  ],
  "sign:moons": [
    "ww.......",
    "www......",
    ".ww.ww...",
    "...wwww..",
    "...wwww..",
    "....ww.ww",
    ".......ww",
    "......www",
    "......ww.",
  ],
  "sign:rain": [
    "w...w...w",
    "w...w...w",
    "ww..ww..w",
    ".w...w..w",
    ".w...w..w",
    ".........",
    "wwwwwwwww",
    ".w..w..w.",
    ".........",
  ],
  "sign:reticle": [
    "....w....",
    "..wwwww..",
    ".w..w..w.",
    ".w.....w.",
    "www.w.www",
    ".w.....w.",
    ".w..w..w.",
    "..wwwww..",
    "....w....",
  ],
  "sign:ring": [
    "....w....",
    "..w...w..",
    ".........",
    "w..www..w",
    "...www...",
    "w..www..w",
    ".........",
    "..w...w..",
    "....w....",
  ],
  "sign:shatter": [
    "..wwww...",
    ".www..w..",
    "www..ww.w",
    "ww..ww..w",
    "www..w.ww",
    ".ww.ww.ww",
    "..w..www.",
    "...w.ww..",
    ".........",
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
  "sign:well": [
    "...www...",
    "..w.w.w..",
    "....w....",
    "wwwwwwwww",
    "w.......w",
    "wwwwwwwww",
    ".wwwwwww.",
    ".ww.w.ww.",
    ".wwwwwww.",
  ],
  "sign:wing": [
    "w........",
    "ww.....w.",
    "www...ww.",
    ".wwwwwww.",
    "..wwwww..",
    "wwwwwwww.",
    ".wwww.ww.",
    "...w...w.",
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

export const BOLT_TIME = 1;
export const BOLT_TALL = 120;
export const BOLT_HALF = 13;

const paintBolt = (scene: Phaser.Scene) => {
  const w = BOLT_HALF * 2;
  const texture = canvasTexture(scene, "drop:bolt", w, BOLT_TALL);
  const ctx = texture.context;

  for (let y = 0; y < BOLT_TALL; y += 1) {
    const k = y / BOLT_TALL;
    ctx.fillStyle = `rgba(255,255,255,${(0.32 * k * k).toFixed(3)})`;
    ctx.fillRect(1, y, w - 2, 1);

    if (y % 6 < 3) {
      ctx.fillStyle = `rgba(255,255,255,${(0.85 * k).toFixed(3)})`;
      ctx.fillRect(0, y, 1, 1);
      ctx.fillRect(w - 1, y, 1, 1);
    }
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, BOLT_TALL - 2, w, 2);
  texture.refresh();
};

export const BEACON_R = 66;
const DOME = "drop:dome";

const paintDome = (scene: Phaser.Scene) => {
  const texture = canvasTexture(scene, DOME, BEACON_R * 2 + 1, BEACON_R + 1);
  const ctx = texture.context;

  for (let y = 0; y <= BEACON_R; y += 1) {
    for (let x = -BEACON_R; x <= BEACON_R; x += 1) {
      const d = Math.hypot(x, BEACON_R - y);

      if (d > BEACON_R) {
        continue;
      }

      const rim = d > BEACON_R - 1.4;
      const k = (d / BEACON_R) ** 3;
      ctx.fillStyle = `rgba(255,255,255,${(rim ? 0.95 : 0.05 + 0.2 * k).toFixed(3)})`;
      ctx.fillRect(x + BEACON_R, y, 1, 1);
    }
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
  paintBolt(scene);
  paintDome(scene);
};

const DEPTHS = {
  beacon: 6,
  bolt: 43,
  cache: 13,
  heart: 14,
  mark: 4,
  meteor: 47,
  rift: 7,
  shard: 14,
} satisfies Record<DropKind, number>;

const domes = new WeakMap<Phaser.GameObjects.Sprite, Phaser.GameObjects.Image>();

/** One loose thing of the night, drawn the same for the host and a guest. */
export const dropSprite = (scene: Phaser.Scene, kind: DropKind, x: number, y: number) => {
  ensureDropArt(scene);

  const spr = scene.add
    .sprite(Math.round(x), Math.round(y), `drop:${kind}`)
    .setOrigin(0.5, 1)
    .setDepth(DEPTHS[kind]);

  if (kind === "beacon") {
    const dome = scene.add
      .image(spr.x, spr.y, DOME)
      .setOrigin(0.5, 1)
      .setTint(LAMP)
      .setBlendMode(BlendModes.ADD)
      .setDepth(DEPTHS.beacon - 1);

    domes.set(spr, dome);
    spr.once("destroy", () => {
      dome.destroy();
    });
  }

  return spr;
};

/** An arrow in flight, drawn the same for the host and a guest. */
export const arrowSprite = (scene: Phaser.Scene, x: number, y: number) => {
  ensureDropArt(scene);

  return scene.add.sprite(x, y, "drop:arrow").setDepth(40);
};

/** A hero's shot, drawn the same for the host and a guest. */
export const shotSprite = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  vx: number,
  look: "shot" | "crescent",
) => {
  if (look === "crescent") {
    return scene.add
      .sprite(x, y, "fx-slash")
      .setOrigin(vx < 0 ? 0.2 : 0.8, 0.5)
      .setScale(0.72, 0.78)
      .setTint(MOON)
      .setBlendMode(BlendModes.ADD)
      .setFlipX(vx < 0)
      .setDepth(42);
  }

  const spr = scene.add
    .sprite(x, y, "fx:flame-wave")
    .setScale(0.7)
    .setDepth(42)
    .setFlipX(vx < 0);

  spr.play("fx:flame-wave");

  return spr;
};

/** A crescent leaves its own ghosts behind it. */
export const flyCrescent = (spr: Phaser.GameObjects.Sprite) => {
  if (Math.random() < 0.6) {
    afterImage(spr.scene, spr, MOON);
  }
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

const stormTint = (biome: number) => (biome > 0 ? bossKind(biome).tint : STORM);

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

    case "bolt": {
      const tint = stormTint(p.code);
      const k = Math.min(1, Math.max(0, 1 - p.left / BOLT_TIME));
      const late = k > 0.72 && Math.floor(now * 26) % 2 === 0;
      spr
        .setTint(late ? 0xff_ff_ff : mix(tint, 0xff_ff_ff, 0.55))
        .setScale(1.25 - k * 0.25, 1)
        .setAlpha(0.62 + k * 0.38);

      if (Math.random() < 0.35 + k * 0.5) {
        gather(scene, p.x, p.y - 6, tint, 16);
      }

      break;
    }

    case "beacon": {
      const fill = p.code / 100;
      const beat = 0.5 + 0.5 * Math.sin(now * (3 + fill * 9));
      domes
        .get(spr)
        ?.setPosition(spr.x, spr.y)
        .setAlpha((0.4 + fill * 0.45 + beat * 0.12) * (spr.visible ? 1 : 0));

      if (Math.random() < 0.15 + fill * 0.7) {
        const a = Math.random() * Math.PI;
        const edge = BEACON_R * (1 - fill * 0.4);
        sparkle(scene, p.x + Math.cos(a) * edge, p.y - Math.sin(a) * edge, LAMP, 1);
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
      sparkle(scene, p.x, p.y - 4, GOLD, 4);
      break;
    }

    case "heart": {
      sparkle(scene, p.x, p.y - 4, PINK, 9);
      break;
    }

    case "beacon":
    case "bolt":
    case "mark": {
      break;
    }

    default: {
      const unhandled: never = p.kind;
      throw new Error("unhandled case", { cause: unhandled });
    }
  }
};
