import type Phaser from "phaser";
import { mix } from "../data/biomes.ts";
import { bossKind } from "../data/bosses.ts";

import { sparkle } from "../sys/fx.ts";
import { canvasTexture, css } from "./terrain.ts";

const W = 36;
const H = 28;
const FRAMES = 4;
const FPS = 14;
const EDGE = 0xff_ff_ff;
const PALE = 0xd4_d4_d4;
const MIDDLE = 0x96_96_96;
const DEEP = 0x52_52_52;
const INK = 0x16_16_16;

/** Px from the middle of a wave down to the ground it runs along. */
export const SURGE_FOOT = 9;

type Shade = (x: number, up: number, frame: number) => number | null;

const crest: Shade = (x, up, frame) => {
  const k = Math.min(1, up / (H - 3));
  const front = 22 + 11 * k * k - 7 * Math.sin(Math.PI * k);
  const back = 27 * k ** 1.3 - ((up * 7 + frame * 5) % 9) * 0.3 * (1 - k);
  const d = front - x;

  if (up > H - 3 || d < -1 || x < back - 1) {
    return null;
  }

  if (d < 0 || x < back) {
    return INK;
  }

  if (d < 2) {
    return EDGE;
  }

  if (d < 5) {
    return PALE;
  }

  return d < 9 + ((x + up + frame) % 2) * 2 ? MIDDLE : DEEP;
};

const ring: Shade = (x, up, frame) => {
  const arc = (reach: number) => reach - ((up - 11) / 15) ** 2 * 9;

  for (const [i, reach] of [32, 24, 16].entries()) {
    const d = arc(reach + (frame % 2)) - x;

    if (up <= H - 3 - i * 3 && d >= -1 && d < 5) {
      if (d < 0 || d >= 4) {
        return INK;
      }

      return [EDGE, PALE, MIDDLE][i] ?? MIDDLE;
    }
  }

  return null;
};

const SHADES = { crest, ring };

type Look = keyof typeof SHADES;

/** The two shapes a boss's wave runs in, drawn grey so its own light colours them. */
export const ensureSurges = (scene: Phaser.Scene) => {
  if (scene.textures.exists("surge:crest")) {
    return;
  }

  const looks: readonly Look[] = ["crest", "ring"];

  for (const look of looks) {
    const key = `surge:${look}`;
    const texture = canvasTexture(scene, key, W * FRAMES, H);

    for (let f = 0; f < FRAMES; f += 1) {
      for (let y = 0; y < H; y += 1) {
        for (let x = 0; x < W; x += 1) {
          const tone = SHADES[look](x, H - 1 - y, f);

          if (tone !== null) {
            texture.context.fillStyle = css(tone);
            texture.context.fillRect(f * W + x, y, 1, 1);
          }
        }
      }

      texture.add(f, 0, f * W, 0, W, H);
    }

    texture.refresh();
    scene.anims.create({
      frameRate: FPS,
      frames: scene.anims.generateFrameNumbers(key, { end: FRAMES - 1, start: 0 }),
      key,
      repeat: -1,
    });
  }
};

export const surgeSprite = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  vx: number,
  biome: number,
) => {
  ensureSurges(scene);
  const { tint, tolls } = bossKind(biome);
  const key = tolls ? "surge:ring" : "surge:crest";

  return scene.add
    .sprite(x, y, key)
    .setOrigin(vx < 0 ? 0.38 : 0.62, (H - SURGE_FOOT) / H)
    .setDepth(41)
    .setFlipX(vx < 0)
    .setTint(mix(tint, 0xff_ff_ff, 0.3))
    .play(key);
};

/** What a wave throws up behind it as it runs. */
export const flySurge = (scene: Phaser.Scene, x: number, y: number, biome: number) => {
  if (Math.random() < 0.35) {
    sparkle(scene, x, y + SURGE_FOOT - 3, bossKind(biome).tint);
  }
};
