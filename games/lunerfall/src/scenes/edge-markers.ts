import type Phaser from "phaser";
import type { Scene } from "phaser";

import { BASE_H, BASE_W } from "../config.ts";
import { canvasTexture } from "../render/terrain.ts";
import { touchHudBand } from "../sys/screen.ts";
import type { Spot } from "../sys/world.ts";

const FOE = "lf-chevron";
const GOAL = "lf-chevron-goal";
const FOE_CORNER = "lf-chevron-corner";
const GOAL_CORNER = "lf-chevron-goal-corner";
const POOL = 14;
const MARGIN = 10;
const TOP = 46;
const COMBO_W = 76;
const COMBO_FOOT = 76;
const FAR = 460;

export interface Mark extends Spot {
  color: number;
  /** Something worth crossing the map for, rather than something hunting you. */
  goal: boolean;
}

const paint = (scene: Scene, key: string, half: number) => {
  if (scene.textures.exists(key)) {
    return;
  }

  const tall = half * 2 + 1;
  const wide = half + 3;
  const texture = canvasTexture(scene, key, wide, tall);

  const row = (y: number, inset: number) =>
    Math.max(0, wide - inset * 2 - Math.floor(Math.abs(y - half) * (wide / (half + 1))));

  texture.context.fillStyle = "#0a0c11";

  for (let y = 0; y < tall; y += 1) {
    texture.context.fillRect(0, y, row(y, 0), 1);
  }

  texture.context.fillStyle = "#ffffff";

  for (let y = 1; y < tall - 1; y += 1) {
    texture.context.fillRect(1, y, row(y, 1), 1);
  }

  texture.refresh();
};

const paintCorner = (scene: Scene, key: string, size: number) => {
  if (scene.textures.exists(key)) {
    return;
  }

  const texture = canvasTexture(scene, key, size, size);

  for (let y = 0; y < size; y += 1) {
    texture.context.fillStyle = "#0a0c11";
    texture.context.fillRect(size - 1 - y, y, y + 1, 1);
    texture.context.fillStyle = "#ffffff";
    texture.context.fillRect(size + 1 - y, y, y < size - 1 ? Math.max(0, y - 2) : 0, 1);
  }

  texture.refresh();
};

/** Chevrons on the rim of the view for what is happening just past it. */
export class EdgeMarkers {
  private readonly scene: Scene;
  private readonly pool: Phaser.GameObjects.Image[] = [];

  constructor(scene: Scene) {
    this.scene = scene;
    paint(scene, FOE, 4);
    paint(scene, GOAL, 6);
    paintCorner(scene, FOE_CORNER, 9);
    paintCorner(scene, GOAL_CORNER, 13);

    for (let i = 0; i < POOL; i += 1) {
      this.pool.push(scene.add.image(0, 0, FOE).setScrollFactor(0).setDepth(78).setVisible(false));
    }
  }

  hide() {
    for (const spr of this.pool) {
      spr.setVisible(false);
    }
  }

  update(marks: readonly Mark[]) {
    this.hide();
    const cam = this.scene.cameras.main;
    const now = this.scene.time.now / 1000;
    const band = touchHudBand(this.scene);
    let used = 0;

    for (const m of marks) {
      const spr = this.pool[used];
      const x = m.x - cam.scrollX;
      const y = m.y - cam.scrollY;
      const ceiling = m.goal ? TOP - 6 : 0;
      const inside = x > 0 && x < BASE_W && y > ceiling && y < BASE_H + 8;
      const dx = x - BASE_W / 2;
      const dy = y - BASE_H / 2;
      const far = Math.hypot(dx, dy);

      if (!spr || inside || (!m.goal && far > FAR)) {
        continue;
      }

      used += 1;
      const near = Math.max(0, 1 - far / FAR);
      const beat = m.goal ? 0.75 + 0.25 * Math.sin(now * 6) : 0.35 + near * 0.6;
      const px = Math.min(Math.max(x, MARGIN), BASE_W - MARGIN);
      const top = px > BASE_W - COMBO_W ? COMBO_FOOT + band : TOP;
      const py = Math.min(Math.max(y, top), BASE_H - MARGIN);
      const eighth = Math.round((Math.atan2(y - py, x - px) * 4) / Math.PI);
      const slant = eighth % 2 !== 0;
      const flat = m.goal ? GOAL : FOE;
      const corner = m.goal ? GOAL_CORNER : FOE_CORNER;
      spr
        .setPosition(Math.round(px), Math.round(py))
        .setRotation(((slant ? eighth - 1 : eighth) * Math.PI) / 4)
        .setDepth(m.goal ? 79 : 78)
        .setTint(m.color)
        .setAlpha(beat)
        .setTexture(slant ? corner : flat)
        .setVisible(true);
    }
  }
}
