import type Phaser from "phaser";
import { BEACON_TINT, ENEMY_SHOT_TINT } from "../shared/constants.ts";
import type { ItemState, SharedState, Vec } from "../shared/constants.ts";
import { inWorld } from "../sys/geometry.ts";
import { SHOP_TINT, itemTint } from "./tint.ts";

/** Minimap box origin + the live play-area → box scale. */
export interface MinimapFrame {
  x0: number;
  y0: number;
  sx: number;
  sy: number;
  pw: number;
  ph: number;
}

/** Host-owned world on the minimap: rocks, enemies (boss = hollow square),
 *  the blinking UFO marker and the pulsing BEACON diamond. Graphics has no
 *  auto-clip, so everything is bounds-checked against the play area. */
export const drawMinimapWorld = (
  g: Phaser.GameObjects.Graphics,
  w: SharedState,
  m: MinimapFrame,
  now: number,
) => {
  for (const a of w.asteroids) {
    if (!inWorld(a.x, a.y, 0, m.pw, m.ph)) {
      continue;
    }

    g.fillStyle(0xff_ff_ff, 0.3);
    g.fillCircle(m.x0 + a.x * m.sx, m.y0 + a.y * m.sy, Math.max(1, a.radius * m.sx * 0.3));
  }

  for (const e of w.enemies) {
    if (!inWorld(e.x, e.y, 0, m.pw, m.ph)) {
      continue;
    }

    if (e.kind === "dreadnought") {
      g.lineStyle(1, ENEMY_SHOT_TINT, 1);
      g.strokeRect(m.x0 + e.x * m.sx - 2, m.y0 + e.y * m.sy - 2, 4, 4);
    } else {
      g.fillStyle(ENEMY_SHOT_TINT, 1);
      g.fillRect(m.x0 + e.x * m.sx - 1, m.y0 + e.y * m.sy - 1, 2, 2);
    }
  }

  const { ufo } = w;

  if (ufo && inWorld(ufo.x, ufo.y, 0, m.pw, m.ph) && Math.floor(now / 250) % 2 === 0) {
    g.lineStyle(1, 0xff_ff_ff, 1);
    g.strokeCircle(m.x0 + ufo.x * m.sx, m.y0 + ufo.y * m.sy, 2.5);
  }

  const { beacon } = w;

  if (beacon && now < beacon.diesAt) {
    const r = 3 + Math.sin((now / 1000) * Math.PI * 2) * 1.2;
    const bx = m.x0 + beacon.x * m.sx;
    const by = m.y0 + beacon.y * m.sy;
    g.lineStyle(1, BEACON_TINT, 1);
    g.beginPath();
    g.moveTo(bx, by - r);
    g.lineTo(bx + r * 0.7, by);
    g.lineTo(bx, by + r);
    g.lineTo(bx - r * 0.7, by);
    g.closePath();
    g.strokePath();
  }
};

/** Shops: green squares, bigger than anything but the boss. */
export const drawMinimapShops = (
  g: Phaser.GameObjects.Graphics,
  shops: readonly Vec[],
  m: MinimapFrame,
) => {
  for (const s of shops) {
    const x = m.x0 + s.x * m.sx;
    const y = m.y0 + s.y * m.sy;
    g.fillStyle(0x02_05_0e, 1).fillRect(x - 3.5, y - 3.5, 7, 7);
    g.fillStyle(SHOP_TINT, 1).fillRect(x - 2.5, y - 2.5, 5, 5);
  }
};

/** Where my last death dropped its ore. */
export const drawMinimapWreck = (g: Phaser.GameObjects.Graphics, at: Vec, m: MinimapFrame) => {
  const x = m.x0 + at.x * m.sx;
  const y = m.y0 + at.y * m.sy;
  g.fillStyle(0xff_d1_66, 1);
  g.fillTriangle(x, y - 4, x + 4, y, x, y + 4);
  g.fillTriangle(x, y - 4, x - 4, y, x, y + 4);
};

/** Item dot in its tint; boosters are 2px diamonds so the third shell shape
 *  reads on the minimap too. */
export const drawMinimapItem = (g: Phaser.GameObjects.Graphics, it: ItemState, m: MinimapFrame) => {
  g.fillStyle(itemTint(it), 1);
  const px = m.x0 + it.x * m.sx;
  const py = m.y0 + it.y * m.sy;

  if (it.kind === "booster") {
    g.beginPath();
    g.moveTo(px, py - 2);
    g.lineTo(px + 2, py);
    g.lineTo(px, py + 2);
    g.lineTo(px - 2, py);
    g.closePath();
    g.fillPath();
  } else {
    g.fillCircle(px, py, 1.5);
  }
};
