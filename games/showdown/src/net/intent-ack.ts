import { STILL } from "./input-intent.ts";
import type { SequencedIntent } from "./protocol.ts";

const LATENESS_SAMPLES = 48;
const LATENESS_PERCENTILE = 0.8;
const MAX_BUFFER_STEPS = 6;
const RESYNC_STEPS = 120;
const SLACK_STEPS = 1;
const LOWER_EVERY_STEPS = 60;
const OUTAGE_STEPS = 60;

/**
 * Host side, per remote human body: plays the guest's intents on the guest's
 * own timeline and acknowledges the newest one applied.
 *
 * Each intent carries the guest's sim step (`tick`). Applying intents as they
 * arrive would squeeze or stretch the gaps between them by the route's
 * jitter, so the host's copy would hold an input a step or two longer or
 * shorter than the guest did and the guest would be corrected for it. Instead
 * each intent runs at `tick + offset`: the offset is how many steps behind
 * the guest's clock the host plays, enough that 80% of recent intents arrive
 * before their step, and never more than MAX_BUFFER_STEPS past the quickest:
 * a rarer late one (a resent packet, a stalled page) runs at once and costs
 * the guest a correction rather than everyone a longer delay. It rises at once
 * when arrivals get later. It sinks to a step above that at once while the
 * guest stands still, where playing its next intent sooner moves nothing, and
 * a step a second while it moves, each costing at most one step's slip.
 * A burst over RESYNC_STEPS late (the guest's link came back after an
 * outage) runs at once and leaves the offset alone, and so does the rest of
 * it still landing late over the next second; only lateness that stays
 * that far off for a second, or intents from the future, mean the guest's
 * clock restarted and resync it.
 */
export class IntentAck {
  /** Newest intent applied. */
  seq = 0;
  private appliedAt = 0;
  private offset: number | null = null;
  private standing = true;
  private loweredAt = 0;
  private farLateSince: number | null = null;
  private recoverUntil = Number.NEGATIVE_INFINITY;
  private readonly lateness: number[] = [];
  private readonly queue: SequencedIntent[] = [];

  /** An intent arrived during host sim step `step`; false for a stale or duplicate sequence. */
  schedule(intent: SequencedIntent, step: number) {
    if (intent.seq <= this.seq || this.queue.some((queued) => queued.seq === intent.seq)) {
      return false;
    }

    const lateness = step - intent.tick;

    if (this.offset !== null && lateness - this.offset > RESYNC_STEPS) {
      this.farLateSince ??= step;
    } else {
      this.farLateSince = null;
    }

    const burst = this.farLateSince !== null && step - this.farLateSince <= OUTAGE_STEPS;

    const tail =
      this.farLateSince === null &&
      step <= this.recoverUntil &&
      this.offset !== null &&
      lateness > this.offset + MAX_BUFFER_STEPS;

    const outage = burst || tail;

    if (burst) {
      this.recoverUntil = step + OUTAGE_STEPS;
    } else if (!tail) {
      this.recoverUntil = Number.NEGATIVE_INFINITY;
    }

    if (
      this.offset === null ||
      lateness - this.offset < -RESYNC_STEPS ||
      (this.farLateSince !== null && !outage)
    ) {
      this.lateness.length = 0;
      this.offset = lateness + SLACK_STEPS;
      this.farLateSince = null;
    }

    if (!outage) {
      this.lateness.push(lateness);

      if (this.lateness.length > LATENESS_SAMPLES) {
        this.lateness.shift();
      }

      this.offset = Math.max(this.offset, this.typicalLateness());
    }

    const at = this.queue.findIndex((queued) => queued.seq > intent.seq);
    this.queue.splice(at === -1 ? this.queue.length : at, 0, intent);

    return true;
  }

  /** The intents due by host step `step` (which began at sim time `stepStartMs`), oldest first. */
  due(step: number, stepStartMs: number) {
    const { offset } = this;
    const out: SequencedIntent[] = [];

    if (offset === null) {
      return out;
    }

    while (this.queue[0] !== undefined && this.queue[0].tick + offset <= step) {
      const intent = this.queue.shift();

      if (intent !== undefined && intent.seq > this.seq) {
        this.seq = intent.seq;
        this.appliedAt = stepStartMs;
        this.standing = intent.kind === "input" ? intent.dir === STILL : this.standing;
        out.push(intent);
      }
    }

    const settled = this.typicalLateness() + SLACK_STEPS;

    if (this.offset !== null && this.offset > settled) {
      if (this.standing && this.queue.length === 0) {
        this.offset = settled;
      } else if (step - this.loweredAt >= LOWER_EVERY_STEPS) {
        this.offset -= 1;
        this.loweredAt = step;
      }
    }

    return out;
  }

  /** How many steps the host holds intents beyond the quickest recent arrival: the input buffer. */
  get bufferedSteps() {
    return this.offset === null || this.lateness.length === 0
      ? 0
      : this.offset - Math.min(...this.lateness);
  }

  /** How long the newest intent has been applied as of `nowMs` (whole ms). */
  age(nowMs: number) {
    return this.seq === 0 ? 0 : Math.max(0, Math.round(nowMs - this.appliedAt));
  }

  private typicalLateness() {
    const sorted = this.lateness.toSorted((a, b) => a - b);
    const [quickest] = sorted;
    const typical = sorted[Math.floor((sorted.length - 1) * LATENESS_PERCENTILE)];

    return typical === undefined || quickest === undefined
      ? (this.offset ?? 0)
      : Math.min(typical, quickest + MAX_BUFFER_STEPS);
  }
}
