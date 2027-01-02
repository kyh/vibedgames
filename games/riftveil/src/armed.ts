import { isSpellSlot } from "./heroes.ts";
import type { Input, Point } from "./state.ts";

const patience = 0.4;
const relay = 0.1;

/**
 * The spell in hand: a number picks it, a click casts it, and a second press puts it away. `slot` is
 * the one being aimed, or -1. `queued` is the one that was clicked and is still being pressed.
 *
 * `apply` holds the key of a clicked spell until the fighter is free to begin, for a moment at most.
 * `ready` is false once the cast has begun. The key stays down a little longer all the same: a guest
 * sends its input only every 40 ms, and the host has to see the press.
 */
export const createArming = () => {
  let slot = -1;
  let queued: { slot: number; aim: Point; left: number } | undefined;

  return {
    get slot() {
      return slot;
    },
    get queued() {
      return queued?.slot;
    },
    pick(next: number) {
      slot = next === slot || !isSpellSlot(next) ? -1 : next;
    },
    drop() {
      slot = -1;
    },
    cast(aim: Point) {
      if (slot >= 0) {
        queued = { slot, aim, left: patience };
        slot = -1;
      }
    },
    apply(input: Input, ready: boolean, dt: number) {
      if (!queued) {
        return input;
      }

      const { aim, slot: cast } = queued;
      queued.left = Math.min(queued.left, ready ? patience : relay) - dt;

      if (queued.left <= 0) {
        queued = undefined;
      }

      const keys = input.keys?.map((down, i) => i === cast || (down && i === 1));

      return { ...input, aim, keys };
    },
    clear() {
      slot = -1;
      queued = undefined;
    },
  };
};
