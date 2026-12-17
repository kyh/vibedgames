import { Interpolator, RemoteClock, lerp } from "@vibedgames/multiplayer";
import type { JsonValue, TickClock } from "@vibedgames/multiplayer";

import { TICK_MS } from "../shared/constants.ts";
import { encodeInput, readInput, readStamp, sameInput } from "../shared/input.ts";
import type { SlotInput } from "../shared/input.ts";
import { newMatch, paddleOf } from "../shared/sim.ts";
import type { Slot } from "../shared/sim.ts";
import type { MatchRecord } from "./match-record.ts";
import { RivalTrack } from "./rival-track.ts";
import { Rollback } from "./rollback.ts";
import type { SlotInputs } from "./rollback.ts";

/** What a match needs from the tick room: NetSession in the game, a simulated room in the tests. */
export interface TickRoom {
  readonly clockSynced: boolean;
  /** Fastest recent round trip (ms); NaN until measured. */
  readonly rtt: number;
  readonly tickClock: TickClock | null;
  serverNow: () => number;
  sendInput: (input: JsonValue, n?: number) => void;
  tickInputs: (n?: number) => Record<string, JsonValue> | null;
}

const START_MARGIN_MS = 40;
const DEFAULT_HALF_RTT_MS = 50;
const MIN_LEAD_MS = 20;
const MAX_LEAD_MS = 250;
const LATE_STEP_MS = 8;
const ON_TIME_STEP_MS = 0.4;
const SNAP_TICKS = 30;
const CATCH_UP_TICKS = 3;
const HORIZON_SLEW = 0.1;
const MAX_FILL_TICKS = 6;
const RIVAL_DELAY_MS = 50;

const slotInputs: (record: MatchRecord, inputs: Record<string, JsonValue> | null) => SlotInputs = (
  record,
  inputs,
) => [readInput(inputs?.[record.a]), readInput(inputs?.[record.b])];

export class TickDriver {
  readonly kind = "tick";
  readonly record: MatchRecord;
  readonly mySlot: Slot;
  readonly engine: Rollback;
  /** The rival's paddle where its owner steered it (see RivalTrack), drawn a
   *  little behind the newest tick so a gap or a burst in the stream never shows. */
  readonly rival: Interpolator<number>;
  private readonly room: TickRoom;
  private readonly rivalSlot: Slot;
  private readonly rivalId: string;
  private readonly track: RivalTrack;
  private readonly ticks = new RemoteClock();
  private brokenTimeline = false;
  private horizon: number;
  private leadMs: number;
  private lastSent: SlotInput | null = null;
  private lastSentAt = Number.NaN;
  private sampled = Number.NEGATIVE_INFINITY;
  private lastServerMs = Number.NaN;

  constructor(room: TickRoom, record: MatchRecord, mySlot: Slot) {
    this.room = room;
    this.record = record;
    this.mySlot = mySlot;
    this.rivalSlot = mySlot === 0 ? 1 : 0;
    this.rivalId = mySlot === 0 ? record.b : record.a;
    this.rival = new Interpolator({ clock: this.ticks, delayMs: RIVAL_DELAY_MS, lerp });

    const base = newMatch({
      autoServe: true,
      scoreA: record.scoreA,
      scoreB: record.scoreB,
      seed: record.seed,
      tick: record.start - 1,
    });

    const clock = room.tickClock;
    const known = clock === null ? record.start - 1 : Math.min(record.start - 1, clock.n);
    this.engine = new Rollback(base, mySlot, slotInputs(record, room.tickInputs(known)));
    this.track = new RivalTrack(base.tick, paddleOf(base, this.rivalSlot).x);
    this.horizon = base.tick;
    const { rtt } = room;
    const half = Number.isFinite(rtt) ? rtt / 2 : DEFAULT_HALF_RTT_MS;
    this.leadMs = Math.min(MAX_LEAD_MS, half + START_MARGIN_MS);
    this.catchUp();
  }

  /** The timeline broke (a gap, or the room restarted): this match needs a re-base. */
  get broken() {
    return this.brokenTimeline;
  }

  /** How far ahead of the server this client runs (ms). */
  get lead() {
    return this.leadMs;
  }

  /** A tick from the room, received at local time `receivedAt`. */
  onTick(n: number, inputs: Record<string, JsonValue>, receivedAt?: number) {
    if (this.brokenTimeline) {
      return;
    }

    const clock = this.room.tickClock;

    if (clock !== null && clock.epoch !== this.record.epoch) {
      this.brokenTimeline = true;

      return;
    }

    if (n <= this.engine.confirmedTick) {
      return;
    }

    if (!this.confirm(n, inputs, receivedAt)) {
      this.brokenTimeline = true;
    }
  }

  /** The fractional tick the rival's paddle is drawn at, local time
   *  `localNow`: the horizon until the stream has been heard from. */
  rivalTick(localNow?: number) {
    if (!this.ticks.synced) {
      return this.horizon;
    }

    return (this.rival.renderTime(localNow) - this.record.epoch) / TICK_MS + 1;
  }

  /**
   * Each frame: move the horizon with the server's clock, send this player's
   * input for the newest tick when it changed, and predict up to it. Returns
   * the horizon.
   */
  frame(input: SlotInput) {
    const clock = this.room.tickClock;

    if (clock !== null && clock.epoch !== this.record.epoch) {
      this.brokenTimeline = true;
    }

    if (this.brokenTimeline || clock === null || !this.room.clockSynced) {
      return this.horizon;
    }

    if (this.engine.takeResend()) {
      this.lastSent = null;
    }

    this.adaptLead();
    const serverMs = this.room.serverNow();
    const target = (serverMs - clock.epoch + this.leadMs) / clock.ms;
    this.horizon = this.slewHorizon(target, (serverMs - this.lastServerMs) / clock.ms);
    this.lastServerMs = serverMs;
    const tick = Math.floor(this.horizon);

    if (tick > this.sampled) {
      const from = this.sampled;
      this.sampled = tick;
      this.sendThrough(from, tick, input);
    }

    this.engine.predictTo(tick);

    return this.horizon;
  }

  private sendThrough(from: number, tick: number, input: SlotInput) {
    const prev = this.lastSent;
    const span = tick - from;

    if (prev !== null && span > 1 && span <= MAX_FILL_TICKS && prev.x !== input.x) {
      for (let t = Math.max(from + 1, this.engine.confirmedTick + 1); t < tick; t += 1) {
        this.send(t, { ...prev, x: Math.round(prev.x + ((input.x - prev.x) * (t - from)) / span) });
      }
    }

    this.send(Math.max(tick, this.engine.confirmedTick + 1), input);
  }

  private send(at: number, input: SlotInput) {
    if (sameInput(input, this.lastSent)) {
      return;
    }

    const back = Number.isNaN(this.lastSentAt) ? 0 : Math.max(0, at - this.lastSentAt);
    this.engine.setLocal(at, input);
    this.room.sendInput(encodeInput(input, { at, back }), at);
    this.lastSent = input;
    this.lastSentAt = at;
  }

  private slewHorizon(target: number, elapsed: number) {
    const free = this.horizon + elapsed;
    const gap = target - free;

    if (!(elapsed > 0) || gap > CATCH_UP_TICKS || target < this.horizon - SNAP_TICKS) {
      return target < this.horizon - SNAP_TICKS ? target : Math.max(this.horizon, target);
    }

    if (gap < -CATCH_UP_TICKS) {
      return Math.max(this.horizon, target);
    }

    const slew = elapsed * HORIZON_SLEW;

    return free + Math.min(slew, Math.max(-slew, gap));
  }

  private catchUp() {
    const clock = this.room.tickClock;

    if (clock === null) {
      return;
    }

    for (let n = this.engine.confirmedTick + 1; n <= clock.n; n += 1) {
      const inputs = this.room.tickInputs(n);

      if (inputs === null || !this.confirm(n, inputs, null)) {
        this.brokenTimeline = true;

        return;
      }
    }
  }

  private confirm(n: number, inputs: Record<string, JsonValue>, receivedAt?: number | null) {
    if (!this.engine.confirm(n, slotInputs(this.record, inputs))) {
      return false;
    }

    const { x } = paddleOf(this.engine.confirmed, this.rivalSlot);

    this.track.confirm(n, x, readStamp(inputs[this.rivalId]), (tick, at) => {
      if (receivedAt !== null) {
        this.rival.push(this.record.epoch + tick * TICK_MS, at, receivedAt);
      }
    });

    return true;
  }

  private adaptLead() {
    const late = this.engine.takeOwnLate();
    const onTime = this.engine.takeOwnOnTime();
    const next = this.leadMs + late * LATE_STEP_MS - onTime * ON_TIME_STEP_MS;
    this.leadMs = Math.min(MAX_LEAD_MS, Math.max(MIN_LEAD_MS, next));
  }
}
