import { Interpolator, lerp } from "@vibedgames/multiplayer";

import { GRAVITY } from "../shared/constants.ts";
import { RivalClock, STREAM_GAP_MS } from "./rival-clock.ts";

/** What a rival's dragon streams per tick, as rendered between ticks. */
export interface DragonPose {
  live: boolean;
  vy: number;
  y: number;
}

interface Stamped extends DragonPose {
  t: number;
}

const EXTRAPOLATE_MS = 100;
const LOST_MS = 250;
const KICK_MIN = 20;
const SETTLE_PX_PER_MS = 0.6;

const coast = (p: Stamped, ms: number) => {
  const s = ms / 1000;

  return {
    live: p.live,
    t: p.t + ms,
    vy: p.vy + GRAVITY * s,
    y: p.y + p.vy * s + 0.5 * GRAVITY * s * s,
  };
};

const flight = (a: Stamped, b: Stamped, k: number) => {
  const span = b.t - a.t;

  if (k >= 1) {
    return coast(b, (k - 1) * span);
  }

  const ms = k * span;
  const free = coast(a, span);
  const kick = b.vy - free.vy;
  const sinceKick = (1000 * (b.y - free.y)) / kick;

  if (Math.abs(kick) >= KICK_MIN && sinceKick >= 0 && sinceKick <= span) {
    return ms < span - sinceKick ? coast(a, ms) : coast(b, ms - span);
  }

  const drift = coast(a, ms);

  return { ...drift, vy: lerp(a.vy, b.vy, k), y: drift.y + (b.y - free.y) * k };
};

const blendPose = (a: Stamped, b: Stamped, k: number) =>
  a.live && b.live
    ? flight(a, b, k)
    : {
        live: k < 0.5 ? a.live : b.live,
        t: lerp(a.t, b.t, k),
        vy: lerp(a.vy, b.vy, k),
        y: lerp(a.y, b.y, k),
      };

/**
 * One rival's dragon, drawn behind the moment its samples land, on the
 * rival's own clock (room-time stamps, its own route here). Between samples
 * it flies the game's ballistics: each tick carries y and vy, so a flap
 * between two ticks is solved for (when, how hard) and drawn as the kink it
 * was, and a late tick coasts on under gravity. If a late tick then shows a
 * flap the coast missed, the miss settles out at a bounded speed instead of
 * snapping. The rival's clock holds render time behind the 99th percentile of
 * the last twenty seconds' late updates rather than the SDK's 95th over five:
 * a flap reverses the dragon, so the late update a percentile leaves to
 * extrapolation is exactly the one that pops, and a rival you never touch can
 * wait for it
 * (outages, over 600 ms late, are no route and are left out). It grows as
 * the SDK's does, at a tenth of real time, and gives delay back five times
 * slower, so a quiet spell does not speed the dragon up into the next stall.
 * A stream that
 * stalls past a quarter second is a lost signal: the
 * dragon is not drawn until updates cover the render time again, so the
 * stale burst a dropped link delivers late never drags it about.
 */
export class RivalMotion {
  /** Stamp of the newest sample pushed: state is polled every frame, but only a new stamp is news. */
  stamp = Number.NaN;
  private readonly clock = new RivalClock();
  private readonly interp = new Interpolator<Stamped>({
    clock: this.clock,
    lerp: blendPose,
    maxExtrapolateMs: EXTRAPOLATE_MS,
  });
  private life = Number.NaN;
  private newest = Number.NaN;
  private resume = Number.NEGATIVE_INFINITY;
  private born = Number.NEGATIVE_INFINITY;
  private lost = false;
  private fresh = false;
  private starved = false;
  private drawnAt = Number.NaN;
  private drawnY = 0;
  private drawnRate = 0;
  private settle = 0;
  private sampledAt = Number.NaN;

  /**
   * Add the sample stamped `t` (server time), seen at local time
   * `receivedAt`. A new `life` (a respawn or restart) is a teleport: the
   * history goes, and the dragon is not drawn until render time reaches the
   * new life, then appears there instead of gliding across the screen. Any
   * jump within one life is flight and blends.
   */
  push(t: number, life: number, pose: DragonPose, receivedAt?: number) {
    if (life !== this.life) {
      this.interp.clear();
      this.newest = Number.NaN;
      this.resume = t;
      this.born = t;
      this.starved = false;
      this.drawnAt = Number.NaN;
      this.settle = 0;
    }

    this.life = life;
    this.stamp = t;
    const before = this.newest;

    if (this.interp.push(t, { ...pose, t }, receivedAt)) {
      if (t - before > STREAM_GAP_MS) {
        this.resume = t;
      }

      this.newest = t;
      this.fresh = true;
    }
  }

  /**
   * The pose to draw at local time `now`; null before render time
   * reaches the first sample of this life, and while the signal is lost.
   */
  sample(now: number = performance.now()) {
    const pose = this.interp.sample(now);

    if (pose === undefined) {
      return null;
    }

    const r = this.interp.renderTime(now);
    const ahead = r - this.newest;
    const { fresh } = this;
    this.fresh = false;
    const elapsed = Number.isFinite(this.sampledAt) ? Math.max(0, now - this.sampledAt) : 0;
    this.sampledAt = now;

    if (r < this.born || (this.lost ? r < this.resume || ahead > 0 : ahead > LOST_MS)) {
      this.lost = r >= this.born;
      this.drawnAt = Number.NaN;
      this.settle = 0;

      return null;
    }

    this.lost = false;

    if (fresh && this.starved && Number.isFinite(this.drawnAt)) {
      this.settle += this.drawnY + this.drawnRate * (r - this.drawnAt) - pose.y;
    }

    const step = SETTLE_PX_PER_MS * elapsed;
    this.settle = Math.sign(this.settle) * Math.max(0, Math.abs(this.settle) - step);
    this.starved = ahead > 0;
    this.drawnAt = r;
    this.drawnY = pose.y;
    this.drawnRate = ahead >= EXTRAPOLATE_MS ? 0 : pose.vy / 1000;

    return { live: pose.live, vy: pose.vy, y: pose.y + this.settle };
  }

  /**
   * The rival's server time this frame's pose is drawn at (`now` is local):
   * pipes scrolled to the room's now sit `PIPE_SPEED * (now - renderTime)`
   * further on than the ones the rival was flying past.
   */
  renderTime(now?: number) {
    return this.interp.renderTime(now);
  }

  /**
   * The rival's samples come by another route from here on: back from its
   * own dropped connection, its socket may have redialled another way (a
   * phone off wifi). The clock forgets the old route's trips and measures the
   * new one, easing its offset across. (Our own reconnects are relearned by
   * the SDK.)
   */
  relearn() {
    this.clock.relearn();
  }
}
