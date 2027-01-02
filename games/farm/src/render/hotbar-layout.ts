import type { Viewport } from "@vibedgames/gamepad/phaser";
import { HOTBAR } from "../systems/inventory.ts";

const MIN_TAP = 44;
const KEY_LABELS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

/** Only the first ten slots have number-key bindings. */
export const hotbarKey = (index: number) => KEY_LABELS[index] ?? "";

/** Keep the original 16px UI scale while fitting larger world-object textures. */
export const slotIconScale = (image: { width: number; height: number }, contentSize: number) =>
  contentSize / Math.max(16, image.width, image.height);

export interface HotbarGrid {
  readonly slot: number;
  readonly perRow: number;
  readonly rows: number;
}

/**
 * Slot size and row split for a hotbar `avail` px wide, where a slot is at most
 * `maxSlot` and its tap zone is `slot + pad`. Rows are added — halving the
 * slots per row — until each one clears MIN_TAP, or until a single column is
 * left on a viewport too narrow for even that.
 */
export const hotbarGrid = (avail: number, maxSlot: number, pad: number) => {
  const sizeFor = (perRow: number) => Math.floor(avail / perRow) - pad;
  const min = Math.min(maxSlot, MIN_TAP - pad);
  let perRow = HOTBAR;

  while (perRow > 1 && sizeFor(perRow) < min) {
    perRow = Math.ceil(perRow / 2);
  }

  return {
    perRow,
    rows: Math.ceil(HOTBAR / perRow),
    slot: Math.min(maxSlot, sizeFor(perRow)),
  };
};

/** Where the movement stick shows before its first use: above the hotbar and,
 *  on a wide screen, right of the menu buttons. */
export const stickHint = ({ width, height, inset }: Viewport) => {
  const { slot, rows } = hotbarGrid(width - inset.left - inset.right - 24, 48, 4);

  return {
    x: inset.left + (height > width ? 100 : 178),
    y: height - inset.bottom - rows * (slot + 4) - 88,
  };
};
