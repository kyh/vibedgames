import type Phaser from "phaser";

import { canvasTexture, css } from "./terrain.ts";

const W = 9;
const H = 20;

const WHITE = 0xff_ff_ff;
const GREY = 0xa7_af_b7;
const SLATE = 0x51_58_64;
const INK = 0x23_29_31;

/** The warden's door of a shield, in the four colours every minion is drawn in. */
export const ensureShield = (scene: Phaser.Scene) => {
  if (scene.textures.exists("foe-shield")) {
    return;
  }

  const texture = canvasTexture(scene, "foe-shield", W, H);
  const ctx = texture.context;

  const dot = (x: number, y: number, w: number, h: number, color: number) => {
    ctx.fillStyle = css(color);
    ctx.fillRect(x, y, w, h);
  };

  for (let y = 0; y < H; y += 1) {
    const cut = Math.max(0, 2 - y, y - H + 4);
    dot(cut, y, W - cut * 2, 1, GREY);
    dot(cut, y, 2, 1, SLATE);
    dot(W - cut - 2, y, 2, 1, WHITE);
  }

  dot(3, 6, 3, 7, INK);
  dot(4, 7, 1, 5, WHITE);
  texture.refresh();
};
