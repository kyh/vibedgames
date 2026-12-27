import {
  FIRE_CRATER,
  FIRE_QUAKE,
  FIRE_REFLECT,
  FIRE_SHRAPNEL,
  weaponCode,
} from "../net/fire-wire.ts";
import { OVERDRIVE_RATE_MULT, SHIP_RADIUS } from "../shared/constants.ts";
import type { Vec, Weapon } from "../shared/constants.ts";
import { BARE_GUNS, SPIN_MS, chargeMs, gunsOf, ownGun, spinGap } from "../shared/guns.ts";
import { rand } from "../shared/rng.ts";
import type { TargetRef } from "../sys/beam.ts";
import { CRATER_WEAPON, QUAKE_WEAPON, REFLECT_WEAPON, SHRAPNEL_WEAPON } from "../sys/volley.ts";
import type { FireKind, FireSpec } from "../sys/volley.ts";
import { breakCover, opensWith } from "../sys/perks.ts";
import { twinAngle } from "../sys/weapons.ts";
import type { Rival } from "./rival.ts";

const CRATER_GAP_MS = 3000;

const EXTRAS = {
  crater: { code: FIRE_CRATER, kind: "bolt", weapon: CRATER_WEAPON },
  quake: { code: FIRE_QUAKE, kind: "volley", weapon: QUAKE_WEAPON },
  reflect: { code: FIRE_REFLECT, kind: "bolt", weapon: REFLECT_WEAPON },
  shrapnel: { code: FIRE_SHRAPNEL, kind: "burst", weapon: SHRAPNEL_WEAPON },
} as const satisfies Record<string, { code: number; kind: FireKind; weapon: Weapon }>;

/** A shot that is not its gun's: what a skill sets off. `t` is server time. */
export const rivalExtra = (
  which: keyof typeof EXTRAS,
  at: Vec,
  angle: number,
  t: number,
  lock: TargetRef | null = null,
) =>
  ({
    ...EXTRAS[which],
    angle,
    chain: null,
    guns: BARE_GUNS,
    lock,
    seed: 0,
    t,
    twin: null,
    twinLock: null,
    x: at.x,
    y: at.y,
  }) satisfies FireSpec;

const volley = (r: Rival, lock: TargetRef | null, t: number, now: number) => {
  const { pilot } = r;
  const charged = pilot.skills.has("charge") && r.savedMs >= chargeMs(pilot.skills);
  const opening = opensWith(pilot, charged, now);
  const guns = gunsOf(pilot.skills, opening);
  const weapon = opening ? ownGun(guns) : pilot.weapon;
  const homes = weapon.homing ? lock : null;
  const twin = pilot.skills.has("drone") ? twinAngle() : null;

  return {
    angle: pilot.shipAngle,
    chain: null,
    code: weaponCode(weapon),
    guns,
    kind: "volley",
    lock: homes,
    seed: Math.floor(rand() * 0x1_00_00),
    t,
    twin,
    twinLock: twin === null ? null : homes,
    weapon,
    x: pilot.shipX,
    y: pilot.shipY,
  } satisfies FireSpec;
};

/** Work the trigger for one frame: what leaves its guns, at the rate a player's
 *  would. `t` is server time, `now` the sim clock. */
export const pullTrigger = (
  r: Rival,
  held: boolean,
  lock: TargetRef | null,
  dtMs: number,
  t: number,
  now: number,
) => {
  const out: FireSpec[] = [];
  const { pilot } = r;
  const rate = pilot.boosts.has("overdrive") ? OVERDRIVE_RATE_MULT : 1;
  const interval = pilot.weapon.intervalMs * rate * spinGap(pilot.skills, r.heldMs);
  r.shootIn = Math.max(-interval, r.shootIn - dtMs);
  const saves = pilot.skills.has("charge") && pilot.specialBase === null;

  if (!held) {
    r.heldMs = Math.max(0, r.heldMs - dtMs);
    r.savedMs = saves ? Math.min(chargeMs(pilot.skills), r.savedMs + dtMs) : 0;
    r.windup = r.savedMs / chargeMs(pilot.skills);

    return out;
  }

  r.heldMs = Math.min(SPIN_MS, r.heldMs + dtMs);

  if (r.shootIn <= 0) {
    r.shootIn += interval;
    out.push(volley(r, lock, t, now));
    breakCover(pilot, now);
    r.savedMs = 0;
    r.windup = 0;
  }

  if (pilot.skills.has("crater") && now - r.craterAt >= CRATER_GAP_MS) {
    r.craterAt = now;
    const { shipAngle, shipX, shipY } = pilot;

    const nose = {
      x: shipX + Math.cos(shipAngle) * SHIP_RADIUS,
      y: shipY + Math.sin(shipAngle) * SHIP_RADIUS,
    };

    out.push(rivalExtra("crater", nose, shipAngle, t));
  }

  return out;
};
