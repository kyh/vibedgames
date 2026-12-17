import { issueOrder } from "../sim/orders.ts";
import type { Order, Unit, World } from "../sim/types.ts";
import { InputBuffer } from "./input.ts";
import type { TimedIntent } from "./input.ts";

/**
 * A guest's hero as its intents drive it on the host. A guest silent for
 * INPUT_STARVED_MS of steps (an outage: the keepalive never leaves that long
 * a gap while a direction is held) stops walking and firing rather than
 * running on its last input; its guest stops predicting after the same
 * silence from the host, so the two agree when it comes back. The first
 * intents to arrive after it resume what was held unless they change it.
 */
export class GuestInput {
  readonly buffer = new InputBuffer();
  private stalled: { order: Order | null; firing: boolean } | null = null;

  /** Play this host step's intents on `hero` (null: dead, gone or between
   *  rounds — they are spent unplayed). */
  step(hostTick: number, w: World, hero: Unit | null, apply: (hero: Unit, p: TimedIntent) => void) {
    const heard = { aimed: false, any: false, ordered: false };
    const still = !hero || (hero.vx === 0 && hero.vy === 0);

    this.buffer.drain(hostTick, w.now, still, (p) => {
      heard.any = true;
      heard.ordered ||= p.kind === "order";
      heard.aimed ||= p.kind === "aim";

      if (hero) {
        apply(hero, p);
      }
    });

    if (hero?.alive !== true) {
      this.stalled = null;

      return;
    }

    if (heard.any) {
      this.resume(w, hero, heard.ordered, heard.aimed);
    }

    if (this.buffer.starved && !this.stalled) {
      this.stall(w, hero);
    }
  }

  private resume(w: World, hero: Unit, ordered: boolean, aimed: boolean) {
    const { stalled } = this;
    this.stalled = null;

    if (stalled?.order && !ordered && hero.order.type === "hold") {
      issueOrder(w, hero, stalled.order);
    }

    if (stalled?.firing === true && !aimed && hero.hero) {
      hero.hero.firing = true;
    }
  }

  private stall(w: World, hero: Unit) {
    const walking = hero.order.type === "moveDir";
    const firing = hero.hero?.firing === true;

    if (!walking && !firing) {
      return;
    }

    this.stalled = { firing, order: walking ? hero.order : null };

    if (walking) {
      issueOrder(w, hero, { type: "hold" });
    }

    if (firing && hero.hero) {
      hero.hero.firing = false;
    }
  }
}
