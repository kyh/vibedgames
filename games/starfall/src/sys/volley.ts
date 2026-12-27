import { lerpTint } from "../render/tint.ts";
import {
  ARC_RENDER_MS,
  MINE_ARM_MS,
  MINE_LIFETIME_MS,
  SHIELD_MOD_SPECS,
  SHIP_RADIUS,
  TWIN_ORBIT_RADIUS,
  TWIN_POWER_MULT,
  WEAPONS_SPECIAL,
  WEAPON_DEFAULT,
  UFO_RADIUS,
} from "../shared/constants.ts";
import type { Vec, Weapon } from "../shared/constants.ts";
import type { Guns } from "../shared/guns.ts";
import { mulberry32 } from "../shared/rng.ts";
import { PLATE_TINT, TREES } from "../shared/upgrades.ts";
import { newBeam } from "./beam.ts";
import type { Beam, TargetRef } from "./beam.ts";
import { DEG } from "./geometry.ts";

/** What left the gun: a weapon volley (pellets, a mine, a NOVA ring), a single
 *  bolt from anywhere (a SENTRY turret, a REFLECT return, a DEMOLITION charge),
 *  a ring of bolts (SHRAPNEL), or an ARC / TESLA bolt with its hops. */
export type FireKind = "volley" | "bolt" | "burst" | "chain";

export interface FireSpec {
  kind: FireKind;
  /** When the trigger was pulled: the shooter's sim clock for its own beams;
   *  on the wire, server time — the clock its pose is stamped with, so
   *  receivers play the shot on the timeline the hull is drawn on. */
  t: number;
  /** WEAPONS_SPECIAL index, or one of the FIRE_* codes (net/fire-wire.ts). */
  code: number;
  /** What the shooter's skills made of its guns. */
  guns: Guns;
  weapon: Weapon;
  /** Ship centre, or wherever a bolt or burst left from, and aim. */
  x: number;
  y: number;
  angle: number;
  /** Seeds the per-pellet jitter (16 bits), so every client fans the same spread. */
  seed: number;
  /** TWIN drone orbit angle at the shot; null without the booster. */
  twin: number | null;
  /** HOMING locks taken by the shooter at the nose and at the twin drone; for a
   *  burst, what it burst from, which it flies clear of. */
  lock: TargetRef | null;
  twinLock: TargetRef | null;
  /** ARC / TESLA bolt anchors, muzzle first. */
  chain: Vec[] | null;
}

/** SENTRY stat block: the turret keeps firing it even after the owner's
 *  weapon slot moves on (the turret outlives the trigger). */
export const SENTRY_WEAPON = WEAPONS_SPECIAL.find((w) => w.sentry) ?? WEAPON_DEFAULT;

/** REFLECT return bolt: NORMAL stats in the mod's tint. */
export const REFLECT_WEAPON: Weapon = { ...WEAPON_DEFAULT, tint: SHIELD_MOD_SPECS.reflect.tint };

/** SHRAPNEL: what a kill bursts into. */
export const SHRAPNEL_WEAPON: Weapon = {
  ...WEAPON_DEFAULT,
  length: 9,
  name: "SHRAPNEL",
  power: 0.3,
  range: 210,
  speed: 560,
  tint: TREES.gunner.tint,
  width: 2,
};

const SHRAPNEL_BOLTS = 8;

/** DEMOLITION's charge. */
export const CRATER_WEAPON: Weapon = {
  ...WEAPON_DEFAULT,
  explosion: { growth: 620, range: 120 },
  length: 9,
  name: "CRATER CHARGE",
  power: 0.6,
  sfx: "boom",
  speed: 420,
  tint: TREES.miner.tint,
  width: 5,
};

/** SHOCKWAVE's blast, round the ship that rammed. */
export const QUAKE_WEAPON: Weapon = {
  ...WEAPON_DEFAULT,
  explosion: { growth: 900, range: 170 },
  length: 0,
  name: "SHOCKWAVE",
  power: 0.45,
  sfx: "nova",
  speed: 0,
  tint: PLATE_TINT,
};

/** PLASMA CONE per-shot tint gradient endpoints (hot pink -> orange). */
export const PLASMA_TINT_A = 0xff_2d_78;

export const PLASMA_TINT_B = 0xff_9a_3d;

/** A NOVA-family weapon: a ring centred on the ship, no projectile. */
export const isNova = (w: Weapon) => w.explosion !== null && w.speed === 0;

/** TWIN drone position for an orbit angle around a ship. */
export const twinOrigin = (x: number, y: number, orbit: number) => ({
  x: x + Math.cos(orbit) * TWIN_ORBIT_RADIUS,
  y: y + Math.sin(orbit) * TWIN_ORBIT_RADIUS,
});

const pellets = (
  out: Beam[],
  origin: Vec,
  aim: number,
  weapon: Weapon,
  lock: TargetRef | null,
  roll: () => number,
  now: number,
) => {
  const n = weapon.pellets;

  for (let i = 0; i < n; i += 1) {
    const spread = n > 1 ? -weapon.spreadDeg / 2 + (weapon.spreadDeg * i) / (n - 1) : 0;
    const jitter = (roll() * 2 - 1) * weapon.jitterDeg;
    const side = (i - (n - 1) / 2) * weapon.abreast;
    const from = { x: origin.x - Math.sin(aim) * side, y: origin.y + Math.cos(aim) * side };
    const b = newBeam(from, aim + (spread + jitter) * DEG, weapon, now);
    b.target = weapon.homing ? lock : null;
    out.push(b);
  }
};

const pelletVolley = (spec: FireSpec, roll: () => number) => {
  const { x, y, angle, t } = spec;

  const w =
    spec.weapon.sfx === "plasma"
      ? { ...spec.weapon, tint: lerpTint(PLASMA_TINT_A, PLASMA_TINT_B, roll()) }
      : spec.weapon;

  const out: Beam[] = [];
  const nose = { x: x + Math.cos(angle) * SHIP_RADIUS, y: y + Math.sin(angle) * SHIP_RADIUS };
  pellets(out, nose, angle, w, spec.lock, roll, t);

  if (w.mirror) {
    const back = { x: x - Math.cos(angle) * SHIP_RADIUS, y: y - Math.sin(angle) * SHIP_RADIUS };
    pellets(out, back, angle + Math.PI, w, null, roll, t);
  }

  if (spec.twin !== null) {
    const drone = twinOrigin(x, y, spec.twin);
    const tw = { ...w, power: w.power * TWIN_POWER_MULT };
    pellets(out, drone, angle, tw, spec.twinLock, roll, t);

    if (tw.mirror) {
      pellets(out, drone, angle + Math.PI, tw, null, roll, t);
    }
  }

  return out;
};

/** Every beam one trigger pull puts in the air, built identically on the
 *  shooter and on every client that receives its `fire` event. */
export const buildVolley = (spec: FireSpec) => {
  const { weapon: w, x, y, angle, t } = spec;

  switch (spec.kind) {
    case "chain": {
      const [muzzle] = spec.chain ?? [];
      const b = newBeam(muzzle ?? { x, y }, angle, w, t);
      b.chain = spec.chain;
      b.diesAt = t + ARC_RENDER_MS;

      return [b];
    }

    case "bolt": {
      return [newBeam({ x, y }, angle, w, t)];
    }

    case "burst": {
      return Array.from({ length: SHRAPNEL_BOLTS }, (_, i) => {
        const out = angle + (Math.PI * 2 * i) / SHRAPNEL_BOLTS;
        const clear = spec.lock?.kind === "ufo" ? UFO_RADIUS + 8 : 0;
        const at = { x: x + Math.cos(out) * clear, y: y + Math.sin(out) * clear };
        const b = newBeam(at, out, w, t);

        if (spec.lock && spec.lock.kind !== "ufo") {
          b.hitIds.add(spec.lock.id);
        }

        return b;
      });
    }

    case "volley": {
      break;
    }

    default: {
      spec.kind satisfies never;
    }
  }

  if (w.mine) {
    const tail = {
      x: x - Math.cos(angle) * (SHIP_RADIUS + 4),
      y: y - Math.sin(angle) * (SHIP_RADIUS + 4),
    };

    const b = newBeam(tail, angle, w, t);
    b.released = true;
    b.mine = { armAt: t + MINE_ARM_MS };
    b.diesAt = t + MINE_LIFETIME_MS;

    return [b];
  }

  if (isNova(w)) {
    const b = newBeam({ x, y }, angle, w, t);
    b.released = true;
    b.exploding = true;

    return [b];
  }

  return pelletVolley(spec, mulberry32(spec.seed));
};
