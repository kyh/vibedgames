import { SIM_DT } from "../data/config.ts";
import type { Intent } from "./protocol.ts";

/** Silence (ms) after which a held input is no longer believed: the host
 *  stops a guest's hero that has sent nothing for this long, and the guest
 *  stops predicting it after as long without hearing the host. */
export const INPUT_STARVED_MS = 450;

/** While a direction is held a guest says so this often, so a host that has
 *  heard nothing for INPUT_STARVED_MS knows the line is down, not the key up. */
export const INPUT_KEEPALIVE_MS = 100;

const STEP_MS = SIM_DT * 1000;
const JITTER_TICKS = 2;
const SLACK_BUCKET_TICKS = 30;
const SLACK_WINDOW_TICKS = 90;
const MAX_EXTRA_TICKS = 2;
const STARVED_TICKS = Math.ceil(INPUT_STARVED_MS / STEP_MS);

/** A guest intent with its place in the guest's stream. */
export type TimedIntent = Exclude<Intent, { kind: "join" }> & { seq: number; tick: number };

/** Whether an intent carries the seq and tick the host schedules it by. */
export const isTimed = (intent: Intent): intent is TimedIntent =>
  intent.kind !== "join" && intent.seq !== undefined && intent.tick !== undefined;

/**
 * One guest's intents on the host. Each carries the guest's prediction step;
 * the host plays it at `tick + offset`, so every input runs for exactly as
 * many steps as the guest predicted it, whatever the network did to the
 * packets in between. The offset is the fastest recent arrival (host step it
 * could first be played on − guest step) plus JITTER_TICKS of headroom, grown
 * to cover the slowest recent arrival but never more than MAX_EXTRA_TICKS
 * further, so one lag spike cannot buy a second of delay (a packet slower
 * still is played on arrival). The window keeps the last bucket from before a
 * silence, so the burst an outage releases is judged against the route as it
 * was, never alone. It rises at once only when a packet would otherwise be
 * late; otherwise it moves a step a second while the hero stands still, where
 * shifting the schedule is invisible — unless even the slowest packet has
 * waited more than MAX_EXTRA_TICKS beyond need for a whole window (a clock
 * that jumped): then it drops to fit at once.
 */
export class InputBuffer {
  /** Newest seq played, and World.now when it was (the tick's ack reports both). */
  ack = 0;
  ackAt = 0;
  private readonly queue: TimedIntent[] = [];
  private readonly buckets: { start: number; min: number; max: number }[] = [];
  private offset: number | null = null;
  private movedAt = 0;
  private earlySince: number | null = null;
  private quiet = 0;

  /** Nothing has arrived for INPUT_STARVED_MS of host steps. */
  get starved() {
    return this.quiet > STARVED_TICKS;
  }

  /** Queue an intent whose first chance to be played is host step `hostTick`. */
  push(p: TimedIntent, hostTick: number) {
    this.quiet = 0;

    if (p.seq <= this.ack || this.queue.some((q) => q.seq === p.seq)) {
      return;
    }

    this.observe(hostTick - p.tick, hostTick);
    const at = this.queue.findIndex((q) => q.seq > p.seq);

    if (at === -1) {
      this.queue.push(p);
    } else {
      this.queue.splice(at, 0, p);
    }
  }

  /** Hand each intent due at `hostTick` to `apply`, oldest first. `now` is
   *  World.now before the step — when the hero starts acting on it; `still`
   *  says the hero stands, so the schedule may shift unseen. */
  drain(hostTick: number, now: number, still: boolean, apply: (p: TimedIntent) => void) {
    this.retarget(hostTick, still);
    const offset = this.offset ?? 0;
    let [head] = this.queue;

    while (head && head.tick + offset <= hostTick) {
      this.queue.shift();
      this.ack = head.seq;
      this.ackAt = now;
      apply(head);
      [head] = this.queue;
    }

    this.quiet += 1;
  }

  private observe(slack: number, hostTick: number) {
    const last = this.buckets.at(-1);

    if (last && hostTick - last.start < SLACK_BUCKET_TICKS) {
      last.min = Math.min(last.min, slack);
      last.max = Math.max(last.max, slack);
    } else {
      this.buckets.push({ max: slack, min: slack, start: hostTick });
    }

    while (
      this.buckets.length > 2 &&
      hostTick - (this.buckets[0]?.start ?? hostTick) > SLACK_WINDOW_TICKS
    ) {
      this.buckets.shift();
    }
  }

  private retarget(hostTick: number, still: boolean) {
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;

    for (const bucket of this.buckets) {
      min = Math.min(min, bucket.min);
      max = Math.max(max, bucket.max);
    }

    if (!Number.isFinite(min)) {
      return;
    }

    const cap = min + JITTER_TICKS + MAX_EXTRA_TICKS;
    const needed = Math.min(max, cap);
    const wanted = Math.min(Math.max(max, min + JITTER_TICKS), cap);

    if (this.offset === null || needed > this.offset) {
      this.offset = this.offset === null ? wanted : needed;
      this.movedAt = hostTick;
      this.earlySince = null;

      return;
    }

    if (max + MAX_EXTRA_TICKS >= this.offset) {
      this.earlySince = null;
    } else if (this.earlySince === null) {
      this.earlySince = hostTick;
    } else if (hostTick - this.earlySince >= SLACK_WINDOW_TICKS) {
      this.offset = Math.max(wanted, max);
      this.movedAt = hostTick;
      this.earlySince = null;

      return;
    }

    const settled =
      hostTick - this.movedAt >= SLACK_BUCKET_TICKS && still && this.queue.length === 0;

    if (settled && wanted !== this.offset) {
      this.offset += wanted > this.offset ? 1 : -1;
      this.movedAt = hostTick;
    }
  }
}
