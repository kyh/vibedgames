import type Phaser from "phaser";
import { BlendModes, Math as PhaserMath } from "phaser";

import {
  MINIMAP_H,
  MINIMAP_PAD,
  MINIMAP_W,
  PIP_EDGE_MARGIN,
  PIP_SIZE,
} from "../shared/constants.ts";
import type { Vec } from "../shared/constants.ts";
import { REDUCED_MOTION } from "./battle-fx.ts";
import type { EdgeLane } from "./edge-lane.ts";

const HUD_W = 240;
const HUD_H = 112;
const NARROW_W = 620;
const NARROW_HUD_H = 200;
const BOSS_BAR_H = 62;

/** A place at the screen's edge, and the way from it to what is out there. */
export interface EdgeSpot {
  x: number;
  y: number;
  ang: number;
}

/** Where an arrow to an off-screen target goes, clear of the readouts and the
 *  minimap; null when the target is on screen. `s` is world px per screen px. */
export const edgeSpot = (view: Phaser.Geom.Rectangle, s: number, t: Vec) => {
  const inX = t.x >= view.x - 20 && t.x <= view.right + 20;
  const inY = t.y >= view.y - 20 && t.y <= view.bottom + 20;

  if (inX && inY) {
    return null;
  }

  const margin = PIP_EDGE_MARGIN * s;
  const x = PhaserMath.Clamp(t.x, view.x + margin, view.right - margin);
  const besideHud = Math.min(x - view.x, view.right - x) < HUD_W * s;
  const aboveMap = view.right - x < (MINIMAP_W + MINIMAP_PAD * 2) * s;
  const narrow = view.width / s < NARROW_W;
  const wideTop = besideHud ? HUD_H : BOSS_BAR_H;
  const top = view.y + (narrow ? NARROW_HUD_H : wideTop) * s;

  const low =
    view.bottom - (aboveMap ? MINIMAP_H + MINIMAP_PAD * 2 + PIP_SIZE : PIP_EDGE_MARGIN) * s;

  const y = PhaserMath.Clamp(t.y, top, low);

  return { ang: Math.atan2(t.y - y, t.x - x), x, y } satisfies EdgeSpot;
};

/** A filled arrowhead at an edge spot, pointing its way. */
export const drawArrow = (
  g: Phaser.GameObjects.Graphics,
  at: EdgeSpot,
  size: number,
  tint: number,
  alpha: number,
) => {
  const cos = Math.cos(at.ang) * size;
  const sin = Math.sin(at.ang) * size;
  g.fillStyle(tint, alpha);
  g.fillTriangle(
    at.x + cos,
    at.y + sin,
    at.x - sin * 0.55 - cos * 0.6,
    at.y + cos * 0.55 - sin * 0.6,
    at.x + sin * 0.55 - cos * 0.6,
    at.y - cos * 0.55 - sin * 0.6,
  );
};

const CHEVRONS = 3;
const CHEVRON_MS = 640;
const SWARM_SCALE = 1.9;
const SWARM_RING = 0.36;

const roundShip = (view: Phaser.Geom.Rectangle, t: Vec) => {
  const ang = Math.atan2(t.y - view.centerY, t.x - view.centerX);
  const r = Math.min(view.width, view.height) * SWARM_RING;

  return {
    ang,
    x: view.centerX + Math.cos(ang) * r,
    y: view.centerY + Math.sin(ang) * r,
  } satisfies EdgeSpot;
};

const drawChevrons = (
  g: Phaser.GameObjects.Graphics,
  at: EdgeSpot,
  size: number,
  tint: number,
  now: number,
) => {
  const cos = Math.cos(at.ang);
  const sin = Math.sin(at.ang);
  const lead = REDUCED_MOTION.matches ? 0 : (now % CHEVRON_MS) / CHEVRON_MS;

  for (let i = 0; i < CHEVRONS; i += 1) {
    const back = (i + lead) * size * 0.95;
    const x = at.x - cos * back;
    const y = at.y - sin * back;
    const wide = size * (1.7 - 0.2 * i);
    g.lineStyle(size * 0.26, tint, 1 - (i + lead) / CHEVRONS);
    g.beginPath();
    g.moveTo(x + cos * size * 0.6 - sin * wide, y + sin * size * 0.6 + cos * wide);
    g.lineTo(x - cos * size * 0.3, y - sin * size * 0.3);
    g.lineTo(x + cos * size * 0.6 + sin * wide, y + sin * size * 0.6 - cos * wide);
    g.strokePath();
  }
};

export type PipGlyph = "diamond" | "triangle" | "circle" | "ore" | "ship" | "swarm";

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

  private readonly lane: EdgeLane;

  constructor(scene: Phaser.Scene, depth: number, lane: EdgeLane) {
    this.lane = lane;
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
    const size = PIP_SIZE * s;

    for (const t of targets) {
      if (t.glyph === "swarm") {
        drawChevrons(g, roundShip(view, t), size * SWARM_SCALE, t.tint, now);
        continue;
      }

      const wanted = edgeSpot(view, s, t);

      if (!wanted || (t.blink === true && Math.floor(now / 250) % 2 === 1)) {
        continue;
      }

      const at = this.lane.place(wanted, size * 1.3);
      const { ang, x: px, y: py } = at;

      if (t.glyph === "triangle") {
        drawArrow(g, at, size, t.tint, 0.9);
      } else if (t.glyph === "ore" || t.glyph === "ship") {
        const back = size * 1.9;
        const mark = { ang, x: px - Math.cos(ang) * back, y: py - Math.sin(ang) * back };
        drawArrow(g, at, size * 1.15, t.tint, 1);

        if (t.glyph === "ship") {
          drawArrow(g, { ...mark, ang: -Math.PI / 2 }, size * 0.95, 0xff_ff_ff, 0.95);
        } else {
          const r = size * 0.8;
          g.fillStyle(t.tint, 1);
          g.fillTriangle(mark.x, mark.y - r, mark.x + r * 0.75, mark.y, mark.x - r * 0.75, mark.y);
          g.fillTriangle(mark.x, mark.y + r, mark.x + r * 0.75, mark.y, mark.x - r * 0.75, mark.y);
        }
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
