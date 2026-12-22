/* oxlint-disable no-bitwise -- foe flags pack into one integer on the wire */
import type { JsonRecord, JsonValue } from "@vibedgames/multiplayer";

import { round1, round2 } from "../core/math.ts";
import type { Foe } from "../sim/foes.ts";
import type { Phase, Run } from "../sim/mission.ts";
import type { ShipPlan } from "../sim/ship.ts";
import { FOE_KINDS, kindAt } from "../sim/types.ts";
import type { FoeKind } from "../sim/types.ts";

type WireField = JsonValue | undefined;

const isNumber = (v: WireField): v is number => Number.isFinite(v);

const isString = (v: WireField): v is string =>
  Object.prototype.toString.call(v) === "[object String]";

const isRecord = (v: WireField): v is JsonRecord =>
  Object.prototype.toString.call(v) === "[object Object]";

export const num = (v: WireField, fallback = 0) => (isNumber(v) ? v : fallback);
export const str = (v: WireField, fallback = "") => (isString(v) ? v : fallback);

export const rec = (v: WireField) => {
  const none: JsonRecord = {};

  return isRecord(v) ? v : none;
};

export const arr = (v: WireField) => {
  const none: JsonValue[] = [];

  return Array.isArray(v) ? v : none;
};

const PHASES: readonly Phase[] = ["launch", "fly", "clear", "finale", "won", "lost"];

const FLAG = { evade: 16, hurt: 32, leader: 2, objective: 1, ram: 4, stun: 8 } as const;

/** A foe as it rides the wire and as a guest draws it. */
export interface FoeFrame {
  kind: FoeKind;
  role: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  bank: number;
  hp: number;
  max: number;
  flags: number;
}

export const packFoe = (e: Foe) =>
  [
    FOE_KINDS.indexOf(e.kind),
    e.role,
    round1(e.p.x),
    round1(e.p.y),
    round1(e.p.z),
    round2(e.yaw),
    round2(e.pitch),
    round2(e.bank + e.roll),
    Math.ceil(e.hp),
    e.max,
    (e.objective ? FLAG.objective : 0) |
      (e.leader ? FLAG.leader : 0) |
      (e.ram ? FLAG.ram : 0) |
      (e.stun > 0 || e.tow !== null ? FLAG.stun : 0) |
      (e.evade > 0 ? FLAG.evade : 0) |
      (e.hurt > 0 ? FLAG.hurt : 0),
  ] satisfies JsonValue[];

export const unpackFoe = (v: JsonValue | undefined) => {
  const a = arr(v);

  return {
    bank: num(a[7]),
    flags: num(a[10]),
    hp: num(a[8]),
    kind: kindAt(num(a[0])),
    max: num(a[9], 1),
    pitch: num(a[6]),
    role: num(a[1]),
    x: num(a[2]),
    y: num(a[3]),
    yaw: num(a[5]),
    z: num(a[4]),
  } satisfies FoeFrame;
};

export const hasFlag = (f: FoeFrame, flag: keyof typeof FLAG) => (f.flags & FLAG[flag]) !== 0;

export const packRun = (run: Run) => {
  const out: JsonRecord = {
    chain: run.chain,
    chainUntil: round2(run.chainUntil),
    crew: run.crew,
    id: run.id,
    kills: run.kills,
    level: run.level,
    pending: run.pending,
    phase: run.phase,
    phaseAt: round2(run.phaseAt),
    score: run.score,
    side: run.side,
    stage: run.stage,
    stageAt: round2(run.stageAt),
    startAt: round2(run.startAt),
    wave: run.wave,
  };

  if (run.ship) {
    out.ship = [
      run.ship.ox,
      run.ship.oy,
      run.ship.oz,
      round2(run.ship.yaw),
      round2(run.ship.arrival),
    ];
  }

  return out;
};

export const unpackRun = (v: JsonValue | undefined) => {
  const r = rec(v);

  if (!isNumber(r.id)) {
    return null;
  }

  const s = arr(r.ship);

  const ship: ShipPlan | null =
    s.length === 5
      ? { arrival: num(s[4]), ox: num(s[0]), oy: num(s[1]), oz: num(s[2]), yaw: num(s[3]) }
      : null;

  const phase = PHASES.find((p) => p === r.phase) ?? "launch";

  return {
    chain: num(r.chain),
    chainUntil: num(r.chainUntil),
    crew: num(r.crew, 1),
    id: num(r.id),
    kills: num(r.kills),
    level: num(r.level, 1),
    pending: num(r.pending),
    phase,
    phaseAt: num(r.phaseAt),
    score: num(r.score),
    ship,
    side: num(r.side, 1),
    stage: num(r.stage),
    stageAt: num(r.stageAt),
    startAt: num(r.startAt),
    wave: num(r.wave),
  } satisfies Run;
};

/** A pilot as their own page sends it: pose, guns and how they're doing. */
export interface PilotFrame {
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  bank: number;
  spin: number;
  speed: number;
  boost: boolean;
  shots: number;
  hp: number;
  max: number;
  lives: number;
  life: number;
  alive: boolean;
  out: boolean;
  plane: number;
  special: number;
  name: string;
  run: number;
}

export const unpackPilot = (v: JsonValue | undefined) => {
  const s = rec(v);

  return {
    alive: num(s.a) === 1,
    bank: num(s.bk),
    boost: num(s.b) === 1,
    hp: num(s.hp),
    life: num(s.l),
    lives: num(s.lv),
    max: num(s.mx, 100),
    name: str(s.n, "Pilot"),
    out: num(s.o) === 1,
    pitch: num(s.pt),
    plane: num(s.k),
    run: num(s.r, -1),
    shots: num(s.g),
    special: num(s.sp),
    speed: num(s.v),
    spin: num(s.sn),
    t: num(s.t),
    x: num(s.x),
    y: num(s.y),
    yaw: num(s.yw),
    z: num(s.z),
  } satisfies PilotFrame;
};
