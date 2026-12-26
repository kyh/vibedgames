import type Phaser from "phaser";

import { canvasTexture, css } from "./terrain.ts";

const W = 26;
const H = 34;
const MID = 13;
const TOP = 7;
const TALL = 17;

const INK = 0x0a_0c_11;
const CAP = 0x2a_1a_26;
const DEEP = 0x8e_1f_3c;
const PAPER = 0xd8_3a_44;
const WARM = 0xff_7a_3c;
const HOT = 0xff_d1_5c;
const ASH = 0x3a_2a_38;
const CHAR = 0x22_1a_28;
const WHITE = 0xff_ff_ff;
const TONGUE = 0xff_5a_9a;

interface Look {
  eye: number;
  mouth: number;
  glow: number;
  sway: number;
  burnt?: number;
}

const LOOKS: readonly Look[] = [
  { eye: 0.7, glow: 0.35, mouth: 0.15, sway: 0 },
  { eye: 0.7, glow: 0.5, mouth: 0.15, sway: 1 },
  { eye: 0.7, glow: 0.4, mouth: 0.25, sway: 0 },
  { eye: 0.7, glow: 0.3, mouth: 0.15, sway: -1 },
  { eye: 0.9, glow: 0.6, mouth: 0.5, sway: 0 },
  { eye: 1, glow: 0.85, mouth: 0.8, sway: 0 },
  { eye: 1, glow: 1, mouth: 1, sway: 0 },
  { eye: 0, glow: 0.1, mouth: 0.4, sway: 1 },
  { eye: 0, glow: 0, mouth: 0.6, sway: 0, burnt: 0.35 },
  { eye: 0, glow: 0, mouth: 0.3, sway: -1, burnt: 0.7 },
  { eye: 0, glow: 0, mouth: 0, sway: 1, burnt: 0.95 },
];

const CLIPS = {
  death: [7, 8, 9, 10],
  hit: [7, 7, 0],
  idle: [0, 1, 2, 3],
  recover: [7, 7, 0, 3],
  run: [0, 1, 2, 3],
  spawn: [10, 9, 7, 0],
  strike: [6, 5],
  windup: [4, 4, 5, 5, 6],
} satisfies Record<string, readonly number[]>;

const grain = (x: number, y: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43_758.5453;

  return v - Math.floor(v);
};

const paperAt = (x: number, y: number, look: Look) => {
  const heat = look.glow * 1.35 - Math.hypot((x - MID) / 9, (y - TOP - TALL * 0.55) / 10);
  const dither = (x + y) % 2 === 0 ? 0.08 : 0;

  if (look.burnt !== undefined) {
    return grain(x, y) < 0.5 ? ASH : CHAR;
  }

  if (heat + dither > 0.62) {
    return HOT;
  }

  if (heat + dither > 0.18) {
    return WARM;
  }

  return x < MID - 4 || y > TOP + TALL - 4 ? DEEP : PAPER;
};

const paintFrame = (ctx: CanvasRenderingContext2D, ox: number, look: Look) => {
  const dot = (x: number, y: number, color: number, w = 1, h = 1) => {
    ctx.fillStyle = css(color);
    ctx.fillRect(ox + x, y, w, h);
  };

  dot(MID - 1, TOP - 6, INK, 2, 3);
  dot(MID - 5, TOP - 3, INK, 10, 4);
  dot(MID - 4, TOP - 2, CAP, 8, 2);

  for (let y = 0; y < TALL; y += 1) {
    const k = (y + 0.5) / TALL;
    const half = Math.round(5.4 + Math.sin(k * Math.PI) * 4.4);
    const rib = y % 4 === 3;

    for (let x = MID - half; x < MID + half; x += 1) {
      const edge = x === MID - half || x === MID + half - 1;

      if (look.burnt === undefined || grain(x * 1.7, y) > look.burnt) {
        const paper = paperAt(x, TOP + y, look);
        dot(x, TOP + y, edge ? INK : paper);

        if (rib && !edge && look.burnt === undefined) {
          dot(x, TOP + y, look.glow > 0.8 ? WARM : DEEP);
        }
      }
    }
  }

  if (look.burnt === undefined || look.burnt < 0.6) {
    dot(MID - 5, TOP + TALL - 1, INK, 10, 3);
    dot(MID - 4, TOP + TALL, CAP, 8, 1);

    for (let i = 0; i < 5; i += 1) {
      const bend = Math.round((i / 4) * look.sway);
      dot(MID - 1 + bend, TOP + TALL + 2 + i, i % 2 === 0 ? PAPER : DEEP, 2, 1);
    }
  }

  const lid = TOP + 4;

  if (look.eye > 0) {
    const tall = Math.max(2, Math.round(look.eye * 6));
    dot(MID - 1, lid + Math.floor((6 - tall) / 2) - 1, INK, 7, tall + 2);
    dot(MID, lid + Math.floor((6 - tall) / 2), WHITE, 5, tall);
    dot(MID + 2, lid + Math.floor((6 - tall) / 2) + 1, INK, 2, Math.max(1, tall - 2));
  } else {
    dot(MID - 1, lid + 2, INK, 7, 1);
    dot(MID, lid + 3, INK, 1, 1);
    dot(MID + 4, lid + 3, INK, 1, 1);
  }

  const gape = Math.round(look.mouth * 5);

  if (gape > 0) {
    dot(MID - 4, TOP + 11, INK, 11, gape + 1);

    for (let x = MID - 3; x < MID + 6; x += 3) {
      dot(x, TOP + 11, WHITE, 1, Math.min(2, gape));
    }
  }

  if (gape > 1) {
    dot(MID + 1, TOP + 12, TONGUE, 3, gape + 2);
  }
};

/** Paints the lantern's sheet and clips once; every other foe comes off an atlas. */
export const ensureLantern = (scene: Phaser.Scene) => {
  if (scene.textures.exists("lantern")) {
    return;
  }

  const texture = canvasTexture(scene, "lantern", W * LOOKS.length, H);

  for (const [i, look] of LOOKS.entries()) {
    paintFrame(texture.context, i * W, look);
    texture.add(`f${i}`, 0, i * W, 0, W, H);
  }

  texture.refresh();

  for (const [clip, order] of Object.entries(CLIPS)) {
    scene.anims.create({
      frames: order.map((i) => ({ duration: 130, frame: `f${i}`, key: "lantern" })),
      key: `lantern:${clip}`,
      repeat: clip === "idle" || clip === "run" ? -1 : 0,
    });
  }
};

/** Where a lantern's body stands on its frame: the foot of the paper, above the tassel. */
export const LANTERN_ORIGIN_Y = (TOP + TALL + 2) / H;

const SHIELD_W = 15;
const SHIELD_H = 32;

/** The warden's door of a shield, seen from in front of it. */
export const ensureShield = (scene: Phaser.Scene) => {
  if (scene.textures.exists("foe-shield")) {
    return;
  }

  const texture = canvasTexture(scene, "foe-shield", SHIELD_W, SHIELD_H);
  const ctx = texture.context;

  const dot = (x: number, y: number, w: number, h: number, color: number) => {
    ctx.fillStyle = css(color);
    ctx.fillRect(x, y, w, h);
  };

  for (let y = 0; y < SHIELD_H; y += 1) {
    const cut = Math.max(0, 3 - y, y - SHIELD_H + 7);
    const wide = SHIELD_W - cut * 2;

    if (wide > 0) {
      dot(cut, y, wide, 1, INK);
      dot(cut + 1, y, wide - 2, 1, y < 2 || y % 11 === 10 ? 0xe8_f2_ff : 0x86_9c_bc);
      dot(cut + Math.floor(wide * 0.62), y, Math.ceil(wide * 0.38) - 1, 1, 0x5a_6c_8c);
    }
  }

  dot(5, 11, 5, 9, INK);
  dot(6, 12, 3, 7, 0x7f_e8_ff);
  dot(7, 13, 1, 5, 0xff_ff_ff);
  texture.refresh();
};
