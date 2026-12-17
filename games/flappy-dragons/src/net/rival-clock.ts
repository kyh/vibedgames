import { RemoteClock } from "@vibedgames/multiplayer";
import type { SenderClock } from "@vibedgames/multiplayer";

/** A gap between two stamps longer than this (ms) is a break in the stream, not its rhythm. */
export const STREAM_GAP_MS = 150;
const OUTAGE_MS = 600;
const LATE_WINDOW_MS = 20_000;
const LATE_PERCENTILE = 0.99;
const ROUTE_WINDOW_MS = 3000;
const GROW = 0.1;
const EASE = 0.02;

const prune = (log: { at: number }[], now: number, windowMs: number) => {
  while (log[0] !== undefined && now - log[0].at > windowMs) {
    log.shift();
  }
};

/**
 * One rival's clock: its `RemoteClock`, holding render time behind the 99th
 * percentile of the last twenty seconds' late updates rather than the SDK's
 * 95th over five. A flap reverses a dragon, so the late update a percentile
 * leaves to extrapolation is exactly the one that pops, and a rival you never
 * touch can wait for it. Outages (over 600 ms late) are no route and are left
 * out. The hold grows as the SDK's does, at a tenth of real time, and gives
 * delay back five times slower, so a quiet spell does not speed the dragon up
 * into the next stall.
 */
export class RivalClock implements SenderClock {
  private readonly route = new RemoteClock();
  private readonly trips: { at: number; ms: number }[] = [];
  private readonly lates: { at: number; ms: number }[] = [];
  private last = Number.NaN;
  private target = 0;
  private applied: number | null = null;
  private read = 0;

  get synced() {
    return this.route.synced;
  }

  observe(sentAt: number, receivedAt: number = performance.now()) {
    this.route.observe(sentAt, receivedAt);
    const trip = receivedAt - sentAt;
    this.trips.push({ at: receivedAt, ms: trip });
    prune(this.trips, receivedAt, ROUTE_WINDOW_MS);
    const gap = sentAt - this.last;

    if (gap > 0 && gap <= STREAM_GAP_MS) {
      let fastest = trip;

      for (const seen of this.trips) {
        fastest = Math.min(fastest, seen.ms);
      }

      const late = trip - fastest + gap;

      if (late <= OUTAGE_MS) {
        this.lates.push({ at: receivedAt, ms: late });
      }
    }

    if (Number.isNaN(gap) || gap > 0 || -gap > OUTAGE_MS) {
      this.last = sentAt;
    }

    prune(this.lates, receivedAt, LATE_WINDOW_MS);
    const sorted = this.lates.map((late) => late.ms).toSorted((a, b) => a - b);
    this.target = sorted[Math.floor((sorted.length - 1) * LATE_PERCENTILE)] ?? 0;
  }

  now(localNow?: number) {
    return this.route.now(localNow);
  }

  hold(localNow: number = performance.now(), floor = 0) {
    const { target } = this;

    if (this.applied === null) {
      this.applied = Math.min(target, floor);
    } else {
      const elapsed = Math.max(0, localNow - this.read);
      this.applied += Math.max(-elapsed * EASE, Math.min(elapsed * GROW, target - this.applied));
    }

    this.read = localNow;

    return Math.max(this.route.hold(localNow, floor), this.applied);
  }

  relearn() {
    this.route.relearn();
    this.trips.length = 0;
    this.lates.length = 0;
    this.last = Number.NaN;
    this.target = 0;
  }
}
