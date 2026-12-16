import { lerp, lerpAngle } from "@vibedgames/multiplayer";
import type { SharedState } from "../shared/constants.ts";

/** The host sim's fixed step (s). */
export const SIM_STEP_S = 1 / 60;

const STEP_MS = SIM_STEP_S * 1000;

const MAX_CATCH_UP_STEPS = 6;

interface Body {
  x: number;
  y: number;
}

interface Pose {
  x: number;
  y: number;
  angle: number;
  gen: number;
}

interface Held {
  body: Body;
  x: number;
  y: number;
  angle: number;
}

const hasAngle = (b: Body): b is Body & { angle: number } => "angle" in b;

/**
 * The host's world on wall-clock fixed steps: `advance` turns real elapsed
 * time into whole SIM_STEP_S steps (a stall catches up at most
 * MAX_CATCH_UP_STEPS and drops the rest), and the world is drawn between its
 * last two steps by the accumulator's leftover fraction, so motion stays
 * even whatever the frame rate. `remember` before each step keeps the pose it
 * starts from; `drawBetween` swaps the blended pose in for the render pass
 * and `restore` puts the simulated one back.
 */
export class SimStepper {
  private acc = 0;

  private lastAt = Number.NaN;

  private gen = 0;

  private readonly before = new Map<Body, Pose>();

  private readonly held: Held[] = [];

  /** Whole steps due at wall-clock `perfNow`. */
  advance(perfNow: number) {
    this.acc += Number.isFinite(this.lastAt) ? Math.max(0, perfNow - this.lastAt) : STEP_MS;
    this.lastAt = perfNow;
    const due = Math.floor(this.acc / STEP_MS);

    if (due > MAX_CATCH_UP_STEPS) {
      this.acc %= STEP_MS;

      return MAX_CATCH_UP_STEPS;
    }

    this.acc -= due * STEP_MS;

    return due;
  }

  /** How far (ms) step `i` of this frame's `count` lands behind the frame's
   *  clock; the last step's is how old the simulated world is now. */
  behindMs(i: number, count: number) {
    return this.acc + (count - 1 - i) * STEP_MS;
  }

  /** Not stepping (a guest): the next `advance` starts afresh. */
  idle() {
    this.acc = 0;
    this.lastAt = Number.NaN;
    this.before.clear();
  }

  /** Keep every body's pose as this step starts. */
  remember(w: SharedState) {
    this.gen += 1;

    eachBody(w, (b) => {
      let pose = this.before.get(b);

      if (!pose) {
        pose = { angle: 0, gen: 0, x: 0, y: 0 };
        this.before.set(b, pose);
      }

      pose.x = b.x;
      pose.y = b.y;
      pose.angle = hasAngle(b) ? b.angle : 0;
      pose.gen = this.gen;
    });

    for (const [b, pose] of this.before) {
      if (pose.gen !== this.gen) {
        this.before.delete(b);
      }
    }
  }

  /** Draw each body between its last two steps until `restore`. */
  drawBetween(w: SharedState) {
    const alpha = Math.min(1, this.acc / STEP_MS);

    eachBody(w, (b) => {
      const pose = this.before.get(b);

      if (pose?.gen !== this.gen) {
        return;
      }

      const angled = hasAngle(b);
      this.held.push({ angle: angled ? b.angle : 0, body: b, x: b.x, y: b.y });
      b.x = lerp(pose.x, b.x, alpha);
      b.y = lerp(pose.y, b.y, alpha);

      if (angled) {
        b.angle = lerpAngle(pose.angle, b.angle, alpha);
      }
    });
  }

  /** Put the simulated poses back after the render pass. */
  restore() {
    for (const h of this.held) {
      h.body.x = h.x;
      h.body.y = h.y;

      if (hasAngle(h.body)) {
        h.body.angle = h.angle;
      }
    }

    this.held.length = 0;
  }
}

const eachBody = (w: SharedState, visit: (b: Body) => void) => {
  for (const list of [w.asteroids, w.enemies, w.enemyShots, w.items, w.shards]) {
    for (const b of list) {
      visit(b);
    }
  }

  if (w.ufo) {
    visit(w.ufo);
  }
};
