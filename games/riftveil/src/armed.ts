import { isSpellSlot } from "./heroes.ts";
import type { Input, Point } from "./state.ts";

const patience = 1.1;
const relay = 0.1;

interface Click {
  slot: number;
  aim: Point;
  left: number;
  age: number;
  begun: boolean;
}

/**
 * The spell in hand: a number picks it, a click casts it, and a second press puts it away. `slot` is
 * the one being aimed, or -1. `queued` is the one that was clicked and is still being pressed.
 *
 * `apply` holds the key of a clicked spell until the fighter is free to begin. Until then the spell
 * still counts as `held`, follows the aim and can be put away. When that takes too long it goes back
 * in hand. `counting` is the countdown, which costs no patience.
 *
 * `ready` is false once the cast has begun. The key stays down a little longer all the same: a guest
 * sends its input only every 40 ms, and the host has to see the press.
 */
export const createArming = () => {
  let slot = -1;
  let queued: Click | undefined;

  const waiting = () => queued !== undefined && !queued.begun;

  const drop = () => {
    slot = -1;

    if (waiting()) {
      queued = undefined;
    }
  };

  return {
    get slot() {
      return slot;
    },
    get queued() {
      return queued?.slot;
    },
    get waiting() {
      return slot < 0 && waiting();
    },
    get held() {
      return slot < 0 && waiting() ? (queued?.slot ?? -1) : slot;
    },
    pick(next: number) {
      if (waiting() && queued?.slot === next) {
        drop();
      } else {
        slot = next === slot || !isSpellSlot(next) ? -1 : next;
      }
    },
    drop,
    cast(aim: Point) {
      if (slot >= 0) {
        queued = { slot, aim, left: patience, age: 0, begun: false };
        slot = -1;
      }
    },
    apply(input: Input, ready: boolean, dt: number, counting = false) {
      if (!queued) {
        return input;
      }

      const click = queued;
      const aim = click.begun || click.age < relay ? click.aim : (input.aim ?? click.aim);
      click.aim = aim;
      click.age += dt;
      click.begun ||= !ready;
      click.left = Math.min(click.left, ready ? patience : relay) - (counting ? 0 : dt);

      if (click.left <= 0) {
        queued = undefined;
        slot = click.begun || slot >= 0 ? slot : click.slot;
      }

      const keys = input.keys?.map((down, i) => i === click.slot || (down && i === 1));

      return { ...input, aim, keys };
    },
    clear() {
      slot = -1;
      queued = undefined;
    },
  };
};
