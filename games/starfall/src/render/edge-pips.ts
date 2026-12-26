import type Phaser from "phaser";
import { BlendModes, Math as PhaserMath } from "phaser";

import { PIP_EDGE_MARGIN, PIP_SIZE } from "../shared/constants.ts";

const HUD_W = 240;
const HUD_H = 112;

export type PipGlyph = "diamond" | "triangle" | "circle";

export interface PipTarget {
  x: number;
  y: number;
  tint: number;
  glyph: PipGlyph;
  /** 2Hz blink (UFO marker language). */
  blink?: boolean;
}

export class EdgePips {
  private readonly gfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, depth: number) {
    this.gfx = scene.add.graphics().setDepth(depth).setBlendMode(BlendModes.ADD);
  }

  /** Redraw all pips for this frame. Targets already on-viewport are skipped. */
  draw(cam: Phaser.Cameras.Scene2D.Camera, targets: readonly PipTarget[], now: number) {
    const g = this.gfx;
    g.clear();

    if (targets.length === 0) {
      return;
    }

    const view = cam.worldView;
    const s = 1 / Math.max(0.01, cam.zoom);
    const margin = PIP_EDGE_MARGIN * s;
    const size = PIP_SIZE * s;

    for (const t of targets) {
      if (
        t.x >= view.x - 20 &&
        t.x <= view.right + 20 &&
        t.y >= view.y - 20 &&
        t.y <= view.bottom + 20
      ) {
        continue;
      }

      if (t.blink === true && Math.floor(now / 250) % 2 === 1) {
        continue;
      }

      const px = PhaserMath.Clamp(t.x, view.x + margin, view.right - margin);
      const besideHud = Math.min(px - view.x, view.right - px) < HUD_W * s;
      const top = view.y + (besideHud ? HUD_H * s : margin);
      const py = PhaserMath.Clamp(t.y, top, view.bottom - margin);
      const ang = Math.atan2(t.y - py, t.x - px);

      if (t.glyph === "triangle") {
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        g.fillStyle(t.tint, 0.9);
        g.beginPath();
        g.moveTo(px + cos * size, py + sin * size);
        g.lineTo(
          px - sin * size * 0.55 - cos * size * 0.6,
          py + cos * size * 0.55 - sin * size * 0.6,
        );
        g.lineTo(
          px + sin * size * 0.55 - cos * size * 0.6,
          py - cos * size * 0.55 - sin * size * 0.6,
        );
        g.closePath();
        g.fillPath();
      } else if (t.glyph === "diamond") {
        g.lineStyle(2 * s, t.tint, 0.9);
        g.beginPath();
        g.moveTo(px, py - size);
        g.lineTo(px + size * 0.7, py);
        g.lineTo(px, py + size);
        g.lineTo(px - size * 0.7, py);
        g.closePath();
        g.strokePath();
        g.lineBetween(
          px + Math.cos(ang) * size,
          py + Math.sin(ang) * size,
          px + Math.cos(ang) * size * 1.6,
          py + Math.sin(ang) * size * 1.6,
        );
      } else {
        g.lineStyle(2 * s, t.tint, 0.9);
        g.strokeCircle(px, py, size * 0.7);
        g.lineBetween(
          px + Math.cos(ang) * size * 0.7,
          py + Math.sin(ang) * size * 0.7,
          px + Math.cos(ang) * size * 1.4,
          py + Math.sin(ang) * size * 1.4,
        );
      }
    }
  }
}
