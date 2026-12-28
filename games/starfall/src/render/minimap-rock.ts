import type Phaser from "phaser";
import { CELL, GRID, RING_2_R, RING_3_R } from "../shared/terrain.ts";
import type { Terrain } from "../shared/terrain.ts";
import { ORE_CORE, ORE_SPECS } from "../shared/ore.ts";
import { lerpTint } from "./tint.ts";

const REFRESH_MS = 1000;

const SUB = 2;

const OPEN_RGB = 0x02_05_0e;

const CORE_RGB = ORE_SPECS.get(ORE_CORE)?.tint ?? 0xff_ff_ff;

const ringRgb = (fromMid: number) => {
  if (fromMid > RING_3_R) {
    return 0x4a_40_70;
  }

  return fromMid > RING_2_R ? 0x35_56_70 : 0x4c_5c_78;
};

/* oxlint-disable no-bitwise -- unpacks 8-bit channels */
const paint = (data: Uint8ClampedArray, at: number, rgb: number, alpha: number) => {
  data[at] = rgb >> 16;
  data[at + 1] = (rgb >> 8) & 0xff;
  data[at + 2] = rgb & 0xff;
  data[at + 3] = Math.round(alpha * 255);
};
/* oxlint-enable no-bitwise */

/** The rock on the minimap: one small picture, redrawn about once a second
 *  while the rock is changing. Rings differ in tone, and CORE shows through. */
export class MinimapRock {
  readonly image: Phaser.GameObjects.Image;

  private readonly texture: Phaser.Textures.CanvasTexture;

  private readonly terrain: Terrain;

  private readonly size: number;

  private drawnAt = -Infinity;

  private drawnStamp = -1;

  private drawnSeed = -1;

  constructor(scene: Phaser.Scene, terrain: Terrain, size: number) {
    this.terrain = terrain;
    this.size = size;
    const name = "minimap-rock";

    if (scene.textures.exists(name)) {
      scene.textures.remove(name);
    }

    const texture = scene.textures.createCanvas(name, size, size);

    if (!texture) {
      throw new Error("no canvas for the minimap");
    }

    this.texture = texture;
    this.image = scene.add
      .image(0, 0, name)
      .setScrollFactor(0)
      .setDepth(99)
      .setOrigin(0)
      .setVisible(false);
  }

  /** Show it with its corner at (x, y) on the screen. */
  show(x: number, y: number, now: number) {
    const { terrain } = this;
    this.image.setVisible(terrain.ready && terrain.seed !== 0).setDisplayOrigin(-x, -y);

    if (!this.image.visible || (now - this.drawnAt < REFRESH_MS && now >= this.drawnAt)) {
      return;
    }

    this.drawnAt = now;
    const stamp = terrain.stamps.reduce((sum, s) => sum + s, 0);

    if (stamp !== this.drawnStamp || terrain.seed !== this.drawnSeed) {
      this.drawnStamp = stamp;
      this.drawnSeed = terrain.seed;
      this.draw();
    }
  }

  hide() {
    this.image.setVisible(false);
  }

  private draw() {
    const { size, terrain, texture } = this;
    const ctx = texture.getContext();
    const img = ctx.createImageData(size, size);
    const step = GRID / (size * SUB);

    for (let py = 0; py < size; py += 1) {
      for (let px = 0; px < size; px += 1) {
        let solid = 0;
        let core = false;

        for (let s = 0; s < SUB * SUB; s += 1) {
          const i = Math.floor((px * SUB + (s % SUB) + 0.5) * step);
          const j = Math.floor((py * SUB + Math.floor(s / SUB) + 0.5) * step);

          if (terrain.node(i, j) > 0) {
            solid += 1;
            core ||= terrain.oreIn(i, j) === ORE_CORE;
          }
        }

        const at = (py * size + px) * 4;

        if (solid === 0) {
          paint(img.data, at, OPEN_RGB, 0.86);
          continue;
        }

        const out = Math.hypot(px - size / 2, py - size / 2) * (GRID / size) * CELL;
        const rgb = core ? CORE_RGB : ringRgb(out);
        paint(
          img.data,
          at,
          lerpTint(OPEN_RGB, rgb, (core ? 0.9 : 0.75) * (solid / (SUB * SUB))),
          0.9,
        );
      }
    }

    ctx.putImageData(img, 0, 0);
    texture.refresh();
  }
}
