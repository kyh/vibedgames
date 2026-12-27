import type Phaser from "phaser";
import type { Scene } from "phaser";
import { BlendModes } from "phaser";

import { afterImage } from "../sys/fx.ts";
import type { Spot } from "../sys/world.ts";
import { canvasTexture } from "./terrain.ts";

const KEY = "lf-orbit";
const RADIUS = 36;
const TURN = 3.4;
const MOON = 0xcf_e2_ff;
const TRAIL = 0.05;

/** Where the `i`th of `n` moons is at `t`, round a hero standing at `at`. */
export const moonAt = (at: Spot, t: number, i: number, n: number) => {
  const a = t * TURN + (i / n) * Math.PI * 2;

  return { x: at.x + Math.cos(a) * RADIUS, y: at.y - 13 + Math.sin(a) * RADIUS * 0.8 };
};

const paint = (scene: Scene) => {
  if (scene.textures.exists(KEY)) {
    return;
  }

  const texture = canvasTexture(scene, KEY, 13, 13);

  for (let y = 0; y < 13; y += 1) {
    for (let x = 0; x < 13; x += 1) {
      const full = Math.hypot(x - 6, y - 6) < 6.2;
      const bite = Math.hypot(x - 2, y - 4) < 5.4;

      if (full && !bite) {
        texture.context.fillStyle = Math.hypot(x - 6, y - 6) > 5 ? "#9fc0ff" : "#ffffff";
        texture.context.fillRect(x, y, 1, 1);
      }
    }
  }

  texture.refresh();
};

/** The blades of moonlight circling whoever wears them. */
export class Orbit {
  private readonly scene: Scene;
  private readonly pool: Phaser.GameObjects.Sprite[] = [];
  private lastTrail = 0;

  constructor(scene: Scene) {
    this.scene = scene;
    paint(scene);
  }

  update(t: number, n: number, heroes: readonly Spot[]) {
    const now = this.scene.time.now / 1000;
    const trail = now - this.lastTrail > TRAIL;
    let used = 0;

    if (trail) {
      this.lastTrail = now;
    }

    for (const at of heroes) {
      for (let i = 0; i < n; i += 1) {
        const spr = this.pool[used] ?? this.grow();
        const p = moonAt(at, t, i, n);
        used += 1;
        spr
          .setPosition(Math.round(p.x), Math.round(p.y))
          .setRotation(t * TURN * 2 + i)
          .setVisible(true);

        if (trail) {
          afterImage(this.scene, spr, MOON);
        }
      }
    }

    for (const spr of this.pool.slice(used)) {
      spr.setVisible(false);
    }
  }

  private grow() {
    const spr = this.scene.add
      .sprite(0, 0, KEY)
      .setTint(MOON)
      .setBlendMode(BlendModes.ADD)
      .setDepth(12);

    this.pool.push(spr);

    return spr;
  }
}
