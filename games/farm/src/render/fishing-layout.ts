import type { Inset } from "@vibedgames/gamepad/phaser";
import { hotbarGrid } from "./hotbar-layout";

export const BAR_H = 150;
const PANEL_W = 56;
const PANEL_H = BAR_H + 24;

// Fixed screen pixels, clear of the top status panels, touch pause and the
// wrapped hotbar. The trailer hides all three and uses a larger close-up.
export const reelLayout = (width: number, height: number, safe: Inset, trailer: boolean) => {
  if (trailer) {
    const scale = 2.2;
    return { scale, x: width - 96 - PANEL_W * scale, y: (height - PANEL_H * scale) / 2 };
  }
  const { slot, rows } = hotbarGrid(width - safe.left - safe.right - 24, 48, 4);
  const top = safe.top + 84;
  const bottom = height - safe.bottom - 40 - rows * (slot + 4);
  const scale = Math.max(0.5, Math.min(1.5, (bottom - top) / PANEL_H));
  const x = Math.min(width / 2 + 165, width - safe.right - 65 - PANEL_W * scale);
  const y = Math.max(top, Math.min(bottom - PANEL_H * scale, (height - PANEL_H * scale) / 2));
  return { scale, x, y };
};
