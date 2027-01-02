import { isSpellSlot } from "./heroes.ts";
import type { Input } from "./state.ts";

/** Seconds a click waits for the fighter to be free again. */
const patience = 0.4;

/** The spell in hand: a number picks it, a click casts it, and a second press puts it away. */
export const createArming = () => {
  let slot = -1;
  let queued: { slot: number; aim: { x: number; z: number }; left: number } | undefined;

  return {
    /** Slot being aimed, or -1. */
    get slot() {
      return slot;
    },
    /** Slot that will be cast as soon as the fighter can, or undefined. */
    get queued() {
      return queued?.slot;
    },
    pick(next: number) {
      slot = next === slot || !isSpellSlot(next) ? -1 : next;
      queued = undefined;
    },
    drop() {
      slot = -1;
    },
    /** The click: the spell goes where it is aimed now. */
    cast(aim: { x: number; z: number }) {
      if (slot >= 0) {
        queued = { slot, aim, left: patience };
        slot = -1;
      }
    },
    /** Presses the key of a spell that was clicked, until the cast begins or the wait is over. */
    apply(input: Input, ready: boolean, dt: number): Input {
      if (!queued) {
        return input;
      }

      if (!ready) {
        queued = undefined;

        return input;
      }

      const { aim, slot: cast } = queued;
      queued.left -= dt;

      if (queued.left <= 0) {
        queued = undefined;
      }

      return { ...input, aim, keys: input.keys?.map((down, i) => i === cast || (down && i === 1)) };
    },
    clear() {
      slot = -1;
      queued = undefined;
    },
  };
};
