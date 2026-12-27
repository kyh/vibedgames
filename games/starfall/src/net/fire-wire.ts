import { WEAPONS_SPECIAL } from "../shared/constants.ts";
import type { Vec, Weapon } from "../shared/constants.ts";
import { BARE_GUNS, ownGun, packGuns, scalePickup, unpackGuns } from "../shared/guns.ts";
import type { Guns } from "../shared/guns.ts";
import { decodeTarget, encodeTarget } from "../sys/beam.ts";
import {
  CRATER_WEAPON,
  QUAKE_WEAPON,
  REFLECT_WEAPON,
  SENTRY_WEAPON,
  SHRAPNEL_WEAPON,
} from "../sys/volley.ts";
import type { FireKind, FireSpec } from "../sys/volley.ts";
import { asWireRecord, wireNum, wireStr } from "./wire-read.ts";
import type { WireRecord, WireValue } from "./wire-read.ts";

/** The shooter's own gun. */
export const FIRE_BASE = -1;

/** A SENTRY turret bolt (fires the unscaled SENTRY stat block). */
export const FIRE_TURRET = -2;

/** A REFLECT return bolt. */
export const FIRE_REFLECT = -3;

/** What a kill bursts into (SHRAPNEL). */
export const FIRE_SHRAPNEL = -4;

/** The charge a DEMOLITION miner lobs. */
export const FIRE_CRATER = -5;

/** The blast round a ram (SHOCKWAVE). */
export const FIRE_QUAKE = -6;

const FIXED: ReadonlyMap<number, Weapon> = new Map([
  [FIRE_TURRET, SENTRY_WEAPON],
  [FIRE_REFLECT, REFLECT_WEAPON],
  [FIRE_SHRAPNEL, SHRAPNEL_WEAPON],
  [FIRE_CRATER, CRATER_WEAPON],
  [FIRE_QUAKE, QUAKE_WEAPON],
]);

const KIND_CODES: readonly FireKind[] = ["volley", "bolt", "burst", "chain"];

const q1 = (n: number) => Math.round(n * 10) / 10;
const q3 = (n: number) => Math.round(n * 1000) / 1000;

/** The weapon a code names, or null for a code this build lacks. */
export const fireWeapon: (code: number, guns: Guns) => Weapon | null = (code, guns) => {
  if (code === FIRE_BASE) {
    return ownGun(guns);
  }

  const w = WEAPONS_SPECIAL[code];

  return w ? scalePickup(w, guns) : (FIXED.get(code) ?? null);
};

/** The code that names a weapon: a pickup's, or the ship's own gun. */
export const weaponCode = (w: Weapon) => {
  const idx = WEAPONS_SPECIAL.findIndex((special) => special.name === w.name);

  return idx === -1 ? FIRE_BASE : idx;
};

export const encodeFire = (spec: FireSpec) => {
  const out: WireRecord = {
    a: q3(spec.angle),
    t: Math.round(spec.t),
    w: spec.code,
    x: q1(spec.x),
    y: q1(spec.y),
  };

  if (spec.kind !== "volley") {
    out.k = KIND_CODES.indexOf(spec.kind);
  }

  if (spec.code >= 0 || spec.code === FIRE_BASE) {
    out.l = packGuns(spec.guns);
  }

  if (spec.weapon.jitterDeg > 0 || spec.weapon.sfx === "plasma") {
    out.s = spec.seed;
  }

  if (spec.twin !== null) {
    out.tw = q3(spec.twin);
  }

  if (spec.lock) {
    out.h = encodeTarget(spec.lock);
  }

  if (spec.twinLock) {
    out.ht = encodeTarget(spec.twinLock);
  }

  if (spec.chain) {
    out.c = spec.chain.flatMap((p) => [q1(p.x), q1(p.y)]);
  }

  return out;
};

const readChain = (raw: WireValue | undefined) => {
  if (!Array.isArray(raw)) {
    return null;
  }

  const pts: Vec[] = [];

  for (let i = 0; i + 1 < raw.length; i += 2) {
    const x = wireNum(raw[i]);
    const y = wireNum(raw[i + 1]);

    if (x !== null && y !== null) {
      pts.push({ x, y });
    }
  }

  return pts.length >= 2 ? pts : null;
};

const readLock = (raw: WireValue | undefined) => {
  const code = wireStr(raw);

  return code === null ? null : decodeTarget(code);
};

/** A received `fire` payload as the spec its shooter built, or null. */
export const decodeFire: (payload: WireValue) => FireSpec | null = (payload) => {
  const p = asWireRecord(payload);

  if (!p) {
    return null;
  }

  const t = wireNum(p.t);
  const code = wireNum(p.w);
  const x = wireNum(p.x);
  const y = wireNum(p.y);
  const angle = wireNum(p.a);
  const kind = KIND_CODES[wireNum(p.k) ?? 0];

  if (t === null || code === null || x === null || y === null || angle === null || !kind) {
    return null;
  }

  const packed = wireNum(p.l);
  const guns = packed === null ? BARE_GUNS : unpackGuns(packed);
  const weapon = fireWeapon(code, guns);

  if (!weapon) {
    return null;
  }

  const chain = readChain(p.c);

  if (kind === "chain" && !chain) {
    return null;
  }

  return {
    angle,
    chain,
    code,
    guns,
    kind,
    lock: readLock(p.h),
    seed: wireNum(p.s) ?? 0,
    t,
    twin: wireNum(p.tw),
    twinLock: readLock(p.ht),
    weapon,
    x,
    y,
  };
};
