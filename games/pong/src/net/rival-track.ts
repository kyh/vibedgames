import type { InputStamp } from "../shared/input.ts";

const LATE_SAMPLES = 300;
const LATE_PERCENTILE = 0.99;
const MAX_WAIT_TICKS = 24;
const WAIT_STEP_TICKS = 4;
const MAX_GLIDE_TICKS = 12;

interface Key {
  tick: number;
  x: number;
}

/**
 * The rival's paddle on the timeline its owner steered it on, for drawing.
 *
 * The room applies an input that reaches it after its tick on the next tick,
 * and a burst of late inputs all on that one tick, so the confirmed paddle
 * stands still and then jumps. Every input carries the tick it was meant for:
 * a late one is placed there, the motion between it and the last one known
 * glides, and positions are released a few ticks behind the confirmed tick —
 * as long as recent inputs have landed late — as one evenly stamped stream.
 */
export class RivalTrack {
  private readonly keys: Key[];
  private readonly late: number[] = [];
  private meant = Number.NEGATIVE_INFINITY;
  private released: number;
  private waitTicks = 0;
  private waitSince: number;

  /** The paddle at `x` after tick `tick`, the newest one already drawn. */
  constructor(tick: number, x: number) {
    this.keys = [{ tick, x }];
    this.released = tick;
    this.waitSince = tick;
  }

  /** How many ticks behind the confirmed tick positions are released. */
  get wait() {
    return this.waitTicks;
  }

  /**
   * Tick `n` confirmed the paddle at `x`, steered by an input with `stamp`
   * (null while nobody steers it). Calls `release` for every tick whose
   * position is now settled, in order.
   */
  confirm(
    n: number,
    x: number,
    stamp: InputStamp | null,
    release: (tick: number, x: number) => void,
  ) {
    if (stamp !== null && stamp.at > this.meant) {
      this.heard(n, x, stamp);
    } else {
      this.place(n, x, n - 1);
    }

    this.adaptWait(n);

    for (let t = this.released + 1; t <= n - this.waitTicks; t += 1) {
      release(t, this.at(t));
      this.released = t;
    }

    while ((this.keys[1]?.tick ?? Number.POSITIVE_INFINITY) <= this.released) {
      this.keys.shift();
    }
  }

  private heard(n: number, x: number, stamp: InputStamp) {
    const tick = Math.max(Math.min(stamp.at, n), this.released + 1);
    const whole = !Number.isFinite(this.meant) || stamp.at - stamp.back === this.meant;
    const from = Number.isFinite(this.meant) ? this.meant : stamp.at - 1;

    if (whole) {
      this.noteLate(0, Math.min(stamp.back, MAX_GLIDE_TICKS) - 1);
      this.noteLate(n - stamp.at, 1);
      this.place(tick, x, tick - 1);
    } else {
      for (let t = Math.max(from + 1, stamp.at - MAX_GLIDE_TICKS); t <= stamp.at; t += 1) {
        this.noteLate(Math.max(0, n - t), 1);
      }

      this.place(tick, x, Math.max(from, tick - MAX_GLIDE_TICKS));
    }

    this.meant = stamp.at;
  }

  private place(tick: number, x: number, holdUntil: number) {
    const last = this.keys.at(-1);

    if (last === undefined || last.x === x || tick <= last.tick) {
      return;
    }

    if (last.tick < holdUntil) {
      this.keys.push({ tick: holdUntil, x: last.x });
    }

    this.keys.push({ tick, x });
  }

  private at(tick: number) {
    for (let i = this.keys.length - 1; i >= 0; i -= 1) {
      const a = this.keys[i];

      if (a !== undefined && a.tick <= tick) {
        const b = this.keys[i + 1];

        return b === undefined ? a.x : a.x + ((b.x - a.x) * (tick - a.tick)) / (b.tick - a.tick);
      }
    }

    return this.keys[0]?.x ?? 0;
  }

  private noteLate(ticks: number, count: number) {
    for (let i = count; i > 0; i -= 1) {
      this.late.push(ticks);
    }

    while (this.late.length > LATE_SAMPLES) {
      this.late.shift();
    }
  }

  private adaptWait(n: number) {
    if (n - this.waitSince < WAIT_STEP_TICKS) {
      return;
    }

    const sorted = this.late.toSorted((a, b) => a - b);

    const want = Math.min(
      MAX_WAIT_TICKS,
      sorted[Math.floor((sorted.length - 1) * LATE_PERCENTILE)] ?? 0,
    );

    if (want !== this.waitTicks) {
      this.waitTicks += want > this.waitTicks ? 1 : -1;
      this.waitSince = n;
    }
  }
}
