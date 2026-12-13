import type Phaser from "phaser";
import { TILE } from "../config";

// Pixel corners leave the crop, ore or tool impact in the center unobscured.
export const drawTarget = (
  g: Phaser.GameObjects.Graphics,
  tx: number,
  ty: number,
  color: number,
  active: boolean,
) => {
  const x = tx * TILE;
  const y = ty * TILE;
  g.fillStyle(color, active ? 0.11 : 0.05).fillRect(x, y, TILE, TILE);
  for (const dx of [-1, 1]) {
    for (const dy of [-1, 1]) {
      const cx = x + (dx === 1 ? 0 : TILE - 1);
      const cy = y + (dy === 1 ? 0 : TILE - 1);
      const left = dx === 1 ? cx : cx - 3;
      const top = dy === 1 ? cy : cy - 3;
      g.fillStyle(0x27_18_1b, active ? 0.85 : 0.45);
      g.fillRect(left, cy + 1, 4, 1).fillRect(cx, top + 1, 1, 4);
      g.fillStyle(color, active ? 1 : 0.72);
      g.fillRect(left, cy, 4, 1).fillRect(cx, top, 1, 4);
    }
  }
};
