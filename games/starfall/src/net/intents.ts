import { HOLD_KIND_MAX, ORE_SPECS } from "../shared/ore.ts";
import type { Hold } from "../shared/ore.ts";
import type { PlayerNetState, Vec } from "../shared/constants.ts";
import type { Link } from "../state/link.ts";
import { asWireRecord, wireNum, wireStr } from "./wire-read.ts";
import type { WireRecord, WireValue } from "./wire-read.ts";

/** One reported hit. `kx`/`ky` is knockback (enemies only). */
export type HostHit =
  | { kind: "asteroid"; id: string; damage: number }
  | { kind: "enemy"; id: string; damage: number; kx: number; ky: number }
  | { kind: "ufo"; damage: number };

/** What one ship's shots did to another in one frame, before its shield has a say. */
export interface Salvo {
  /** From shots, which a REFLECTOR can throw back. */
  shot: number;
  /** From blasts, which it cannot. */
  blast: number;
  /** A blast, a glaive or a big shot: the target is left alone longer after. */
  heavy: boolean;
  /** Where it struck. */
  at: Vec;
}

/** A decoded `intents` event. */
export interface IntentBatch {
  hits: HostHit[];
  /** Hits on the ships the host flies (rivals/). */
  strikes: { id: string; salvo: Salvo }[];
  shots: string[];
  pulls: { x: number; y: number; ms: number }[];
  /** What the sender's death dropped, and where. */
  spill: Spill | null;
  /** What a raider's hit just shook out of the sender. */
  knock: Spill | null;
  /** The round the sender was in. */
  round: number;
}

export interface Spill {
  x: number;
  y: number;
  /** Pieces by ore kind. */
  ore: Hold;
}

const q3 = (n: number) => Math.round(n * 1000) / 1000;
const q1 = (n: number) => Math.round(n * 10) / 10;

const strings = (raw: WireValue | undefined) => {
  const out: string[] = [];

  if (Array.isArray(raw)) {
    for (const v of raw) {
      const s = wireStr(v);

      if (s !== null) {
        out.push(s);
      }
    }
  }

  return out;
};

const readHit: (raw: WireValue) => HostHit | null = (raw) => {
  if (!Array.isArray(raw)) {
    return null;
  }

  const [kind, a, b, c, d] = raw;

  if (kind === "u") {
    const damage = wireNum(a);

    return damage === null ? null : { damage, kind: "ufo" };
  }

  const id = wireStr(a);
  const damage = wireNum(b);

  if (id === null || damage === null) {
    return null;
  }

  if (kind === "a") {
    return { damage, id, kind: "asteroid" };
  }

  if (kind === "e") {
    return { damage, id, kind: "enemy", kx: wireNum(c) ?? 0, ky: wireNum(d) ?? 0 };
  }

  return null;
};

const readStrike = (raw: WireValue) => {
  const [who, shot, blast, heavy, x, y] = Array.isArray(raw) ? raw : [];
  const id = wireStr(who);

  return id === null
    ? null
    : {
        id,
        salvo: {
          at: { x: wireNum(x) ?? 0, y: wireNum(y) ?? 0 },
          blast: Math.max(0, wireNum(blast) ?? 0),
          heavy: heavy === 1,
          shot: Math.max(0, wireNum(shot) ?? 0),
        } satisfies Salvo,
      };
};

const readStrikes = (raw: WireValue | undefined) => {
  const out: IntentBatch["strikes"] = [];

  for (const one of Array.isArray(raw) ? raw : []) {
    const strike = readStrike(one);

    if (strike) {
      out.push(strike);
    }
  }

  return out;
};

const spillWire = (x: number, y: number, ore: Hold) =>
  [
    q1(x),
    q1(y),
    ...Array.from(ORE_SPECS.keys(), (kind) => ore.get(kind) ?? 0),
  ] satisfies WireValue[];

const readSpill = (raw: WireValue | undefined) => {
  if (!Array.isArray(raw)) {
    return null;
  }

  const x = wireNum(raw[0]);
  const y = wireNum(raw[1]);

  if (x === null || y === null) {
    return null;
  }

  const ore: Hold = new Map();

  for (const [i, kind] of [...ORE_SPECS.keys()].entries()) {
    const count = Math.floor(wireNum(raw[i + 2]) ?? 0);

    if (count > 0) {
      ore.set(kind, Math.min(HOLD_KIND_MAX, count));
    }
  }

  return { ore, x, y } satisfies Spill;
};

export const readIntents = (payload: WireValue) => {
  const p = asWireRecord(payload);

  if (!p) {
    return null;
  }

  const hits: HostHit[] = [];
  const rawHits = p.h;

  if (Array.isArray(rawHits)) {
    for (const raw of rawHits) {
      const hit = readHit(raw);

      if (hit) {
        hits.push(hit);
      }
    }
  }

  const pulls: IntentBatch["pulls"] = [];
  const rawPulls = p.g;

  if (Array.isArray(rawPulls)) {
    for (const raw of rawPulls) {
      const [x, y, ms] = Array.isArray(raw) ? raw : [];
      const px = wireNum(x);
      const py = wireNum(y);
      const pms = wireNum(ms);

      if (px !== null && py !== null && pms !== null) {
        pulls.push({ ms: pms, x: px, y: py });
      }
    }
  }

  return {
    hits,
    knock: readSpill(p.k),
    pulls,
    round: wireNum(p.n) ?? 0,
    shots: strings(p.c),
    spill: readSpill(p.o),
    strikes: readStrikes(p.r),
  };
};

/** Sent by everyone who saw a player leave for good: the host may be too far
 *  off to know what that ship carried. */
export const LEFT_EVENT = "left_ore";

export const leftWire = (id: string, last: PlayerNetState) =>
  ({ i: id, n: last.round, o: spillWire(last.x, last.y, last.hold) }) satisfies WireRecord;

export const readLeft = (payload: WireValue) => {
  const p = asWireRecord(payload);
  const id = wireStr(p?.i);
  const spill = readSpill(p?.o);

  return id === null || spill === null ? null : { id, round: wireNum(p?.n) ?? 0, spill };
};

/** The per-frame outbox. Producers queue; the scene flushes once per frame. */
export class HostIntents {
  private hits: WireValue[] = [];
  private shots: string[] = [];
  private pulls: WireValue[] = [];
  private strikes: WireValue[] = [];
  private dropped: WireValue[] | null = null;
  private knocked: WireValue[] | null = null;

  asteroidHit(id: string, damage: number) {
    this.hits.push(["a", id, q3(damage)]);
  }

  enemyHit(id: string, damage: number, kx = 0, ky = 0) {
    this.hits.push(
      kx === 0 && ky === 0 ? ["e", id, q3(damage)] : ["e", id, q3(damage), q1(kx), q1(ky)],
    );
  }

  ufoHit(damage: number) {
    this.hits.push(["u", q3(damage)]);
  }

  /** My shots struck a ship the host flies. */
  rivalHit(id: string, { at, blast, heavy, shot }: Salvo) {
    this.strikes.push([id, q1(shot), q1(blast), heavy ? 1 : 0, q1(at.x), q1(at.y)]);
  }

  /** An enemy shot my shield (or hull) consumed. */
  shotConsumed(id: string) {
    this.shots.push(id);
  }

  /** A SINGULARITY collapse: the host drags bodies toward (x,y) for `ms`. A
   *  duration, not a deadline — the two clocks share no epoch. */
  pull(x: number, y: number, ms: number) {
    this.pulls.push([q1(x), q1(y), Math.round(ms)]);
  }

  /** My death at (x,y): the host sets the ore adrift. */
  spill(x: number, y: number, ore: Hold) {
    this.dropped = spillWire(x, y, ore);
  }

  /** A hit shook this ore out of my hold at (x,y). */
  knock(x: number, y: number, ore: Hold) {
    this.knocked = spillWire(x, y, ore);
  }

  /** Send this frame's batch (if any), all of it from `round`, and start a new one. */
  flush(link: Link, round: number) {
    const quiet =
      this.hits.length + this.shots.length + this.pulls.length + this.strikes.length === 0;

    if (quiet && this.dropped === null && this.knocked === null) {
      return;
    }

    const batch: WireRecord = {};

    if (this.hits.length > 0) {
      batch.h = this.hits;
    }

    if (this.shots.length > 0) {
      batch.c = this.shots;
    }

    if (this.pulls.length > 0) {
      batch.g = this.pulls;
    }

    if (this.strikes.length > 0) {
      batch.r = this.strikes;
      batch.n = round;
    }

    if (this.dropped !== null) {
      batch.o = this.dropped;
      batch.n = round;
    }

    if (this.knocked !== null) {
      batch.k = this.knocked;
      batch.n = round;
    }

    this.hits = [];
    this.shots = [];
    this.pulls = [];
    this.strikes = [];
    this.dropped = null;
    this.knocked = null;
    link.toHost("intents", batch);
  }
}
