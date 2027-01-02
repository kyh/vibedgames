const now = () => performance.now();

const RESYNC_MS = 250;
const SLEW = 0.1;
const BUCKET_MS = 1000;
const HOLD_WINDOW_MS = 5000;
const HOLD_SAMPLES = 256;
const HOLD_MIN_SAMPLES = 8;
const HOLD_PERCENTILE = 0.95;
const GAP_HISTORY = 8;
const MIN_SILENCE_MS = 300;
const CLOCK_RESTART_MS = 1000;
const CLOCK_JUMP_MS = 3_600_000;
const OUTAGE_MS = 500;
const OUTAGE_BURSTS = 2;

const coveringHold = (holds: readonly { gap: number; ms: number }[]) => {
  const sorted = holds.toSorted((a, b) => a.ms - b.ms);
  let left = HOLD_PERCENTILE * sorted.reduce((sum, { gap }) => sum + gap, 0);

  for (const { gap, ms } of sorted) {
    left -= gap;

    if (left <= 0) {
      return ms;
    }
  }

  return sorted.at(-1)?.ms ?? null;
};

const live = new Set<WeakRef<RemoteClock>>();

/**
 * Relearn every live `RemoteClock` on the page: the client calls this when its
 * own connection comes back, since every sender's route to it is new.
 */
export const relearnAllClocks = () => {
  for (const ref of live) {
    const clock = ref.deref();

    if (clock === undefined) {
      live.delete(ref);
    } else {
      clock.relearn();
    }
  }
};

/**
 * The clock an `Interpolator` renders against: something that learns from
 * stamped arrivals (`observe`) and maps local time to the senders' time
 * (`now`). `RemoteClock` estimates one sender's clock; a client's
 * `serverClock` is the room's shared server time, with nothing to estimate.
 */
export interface SenderClock {
  /** True once `now` reads the senders' time rather than falling back to the local clock. */
  readonly synced: boolean;
  /** Learn from one stamped arrival; a shared clock with nothing to estimate omits it. */
  observe?: (sentAt: number, receivedAt: number) => void;
  now: (localNow?: number) => number;
  /** Forget the estimate (the sender restarted its clock). */
  reset?: () => void;
  /**
   * How far behind this clock to render for the sender's stream to never run
   * dry, as measured (ms); 0 until measured. `floor` is the least delay the
   * reader draws at. See `RemoteClock.hold`.
   */
  hold?: (localNow?: number, floor?: number) => number;
}

export interface RemoteClockOptions {
  /**
   * How long one fast arrival keeps defining the offset (ms). Longer rides out
   * more jitter; shorter adapts sooner when the route gets slower. Default 3000.
   */
  windowMs?: number;
}

/**
 * Maps a remote sender's timestamps onto this client's clock.
 *
 * Two machines' `performance.now()` share no epoch, so all a receiver can
 * measure is `receivedAt - sentAt`: clock skew plus that packet's one-way
 * latency. Latency only ever adds, so the smallest difference seen recently —
 * the packet that made the trip fastest — is the best estimate of the skew
 * plus the path's floor. A sliding-window minimum (not an all-time one) lets
 * it rise again after a route change; the offset actually used slews toward
 * the estimate, so a revision speeds or slows playback slightly instead of
 * jumping it.
 *
 * One clock per sender: share it across every entity that sender reports (a
 * host's world snapshot: use the client's `hostClock`, which relearns itself
 * when the host changes). Every clock relearns itself when this page's own
 * connection comes back. A stamp more than an hour ahead of the last one is a
 * new timebase (a sender that stamped `serverNow()` before its clock synced),
 * and resets the clock rather than skewing it.
 */
export class RemoteClock implements SenderClock {
  private readonly windowMs: number;
  private readonly buckets: { start: number; min: number }[] = [];
  private target: number | null = null;
  private applied: number | null = null;
  private lastRead = 0;
  private lastStamp: number | null = null;
  private readonly gaps: number[] = [];
  private readonly holds: { at: number; gap: number; ms: number }[] = [];
  private readonly outages: number[] = [];
  private outage = false;
  private holdTarget: number | null = null;
  private holdApplied: number | null = null;
  private holdRead = 0;

  constructor(options: RemoteClockOptions = {}) {
    this.windowMs = options.windowMs ?? 3000;
    live.add(new WeakRef(this));
  }

  /** True once at least one timestamp has been observed. */
  get synced() {
    return this.target !== null;
  }

  /**
   * Record one arrival: the sender's stamp and when it reached us. Feed it the
   * stream the `Interpolator` draws and nothing else: `hold()` sizes the buffer
   * from the gaps between the stamps it sees, so an event stamped between two
   * updates (a shot between two poses) reads as one more update and shrinks it.
   */
  observe(sentAt: number, receivedAt: number = now()) {
    if (this.lastStamp !== null && sentAt - this.lastStamp > CLOCK_JUMP_MS) {
      this.reset();
    }

    const offset = receivedAt - sentAt;
    const head = this.buckets.at(-1);

    if (head !== undefined && receivedAt - head.start < BUCKET_MS) {
      head.min = Math.min(head.min, offset);
    } else {
      this.buckets.push({ min: offset, start: receivedAt });

      while (this.buckets.length > 1) {
        const [oldest] = this.buckets;

        if (oldest === undefined || receivedAt - (oldest.start + BUCKET_MS) <= this.windowMs) {
          break;
        }

        this.buckets.shift();
      }
    }

    let min = Number.POSITIVE_INFINITY;

    for (const bucket of this.buckets) {
      min = Math.min(min, bucket.min);
    }

    this.target = min;
    this.learnHold(sentAt, receivedAt);
  }

  /**
   * How far behind this clock to render so the sender's stream never runs
   * dry (ms), as measured: an update stays the newest until the next one
   * arrives, so render time must trail by each send interval plus however
   * late the next update lands — on a jittery route, or a busy device that
   * reads its messages a frame late. This covers 95% of the last five
   * seconds of the stream (a rarer late update extrapolates), counting each
   * update for the time since the one before: a game that reads once a frame
   * sees a late burst as a single update, and must not take it for a rare one.
   * It ignores idle silences
   * and outages (a burst landing over half a second later than the rest,
   * unless it keeps happening: then that is the route, not a stall),
   * and moves at most 10% of elapsed time per read, so a change slows or
   * speeds playback a little instead of jumping it. 0 until enough updates
   * have arrived. `floor` is the least delay the reader draws at, the one it
   * takes the larger of this and: the first estimate eases in from there the
   * same way, so a stream that needs more slows into it from where it was
   * drawn, never back. An `Interpolator` passes its `delayMs`.
   */
  hold(localNow: number = now(), floor = 0) {
    const target = this.holdTarget;

    if (target === null) {
      return 0;
    }

    if (this.holdApplied === null) {
      this.holdApplied = Math.min(target, floor);
    } else {
      const step = Math.max(0, localNow - this.holdRead) * SLEW;
      this.holdApplied += Math.max(-step, Math.min(step, target - this.holdApplied));
    }

    this.holdRead = localNow;

    return this.holdApplied;
  }

  private learnHold(sentAt: number, receivedAt: number) {
    const last = this.lastStamp;

    if (last !== null && sentAt <= last) {
      if (last - sentAt > CLOCK_RESTART_MS) {
        this.lastStamp = sentAt;
        this.gaps.length = 0;
      }

      return;
    }

    this.lastStamp = sentAt;

    if (last === null || this.target === null) {
      return;
    }

    const gap = sentAt - last;
    let typical = Number.POSITIVE_INFINITY;

    for (const seen of this.gaps) {
      typical = Math.min(typical, seen);
    }

    this.gaps.push(gap);

    if (this.gaps.length > GAP_HISTORY) {
      this.gaps.shift();
    }

    if (Number.isFinite(typical) && gap > Math.max(typical * 3, MIN_SILENCE_MS)) {
      return;
    }

    const ms = receivedAt - this.target - last;

    if (this.inOutage(ms, receivedAt)) {
      return;
    }

    this.holds.push({ at: receivedAt, gap, ms });

    while (
      this.holds.length > HOLD_SAMPLES ||
      (this.holds[0] !== undefined && receivedAt - this.holds[0].at > HOLD_WINDOW_MS)
    ) {
      this.holds.shift();
    }

    if (this.holds.length >= HOLD_MIN_SAMPLES) {
      this.holdTarget = coveringHold(this.holds);
    }
  }

  private inOutage(ms: number, receivedAt: number) {
    while (this.outages[0] !== undefined && receivedAt - this.outages[0] > HOLD_WINDOW_MS) {
      this.outages.shift();
    }

    const limit = this.outage ? 0 : OUTAGE_MS;

    if (
      this.holdTarget === null ||
      ms <= this.holdTarget + limit ||
      (!this.outage && this.outages.length >= OUTAGE_BURSTS)
    ) {
      this.outage = false;

      return false;
    }

    if (!this.outage) {
      this.outages.push(receivedAt);
    }

    this.outage = true;

    return true;
  }

  /**
   * The sender's clock at local time `localNow`: the stamp a packet arriving
   * this instant over the fastest recent path would carry. Before any
   * observation it is the local clock.
   */
  now(localNow: number = now()) {
    const { target } = this;

    if (target === null) {
      return localNow;
    }

    if (this.applied === null || Math.abs(target - this.applied) > RESYNC_MS) {
      this.applied = target;
    } else {
      const step = Math.max(0, localNow - this.lastRead) * SLEW;
      this.applied += Math.max(-step, Math.min(step, target - this.applied));
    }

    this.lastRead = localNow;

    return localNow - this.applied;
  }

  /**
   * The updates now take a different route on the same timebase — a new host
   * relaying server-time stamps, a reconnect: forget the old route's arrivals
   * and measure afresh, so the new route takes over from its first arrival
   * instead of after the window. The applied offset stays and eases onto the
   * new one, so a change of up to RESYNC_MS never jumps what is rendered. A
   * bigger one is taken at once: easing onto a route that much slower would
   * draw remotes past their newest update for seconds, where taking it moves
   * them back at most the delay, as they stood at their newest update anyway.
   */
  relearn() {
    this.buckets.length = 0;
    this.holds.length = 0;
    this.outages.length = 0;
    this.outage = false;
    this.gaps.length = 0;
    this.lastStamp = null;
  }

  /** Forget everything — call when the sender's clock itself changes (a sender stamping its own clock reloaded). */
  reset() {
    this.buckets.length = 0;
    this.target = null;
    this.applied = null;
    this.holds.length = 0;
    this.outages.length = 0;
    this.outage = false;
    this.gaps.length = 0;
    this.lastStamp = null;
    this.holdTarget = null;
    this.holdApplied = null;
  }
}
