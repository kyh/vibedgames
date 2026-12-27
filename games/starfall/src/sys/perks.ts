import { sfx } from "../audio/sfx.ts";
import type { FxPool } from "../render/fx-pool.ts";
import { MAGNET_RANGE } from "../shared/constants.ts";
import type { BoosterKind, Vec } from "../shared/constants.ts";
import { ORE_IRON } from "../shared/ore.ts";
import { TREES, scoopReach, shieldMax } from "../shared/upgrades.ts";
import type { Pilot } from "../state/pilot.ts";
import type { TargetRef } from "./beam.ts";
import type { Cargo } from "./cargo.ts";
import type { Weapons } from "./weapons.ts";

const CLOAK_AFTER_MS = 2000;

/** How long FRENZY runs after a kill. */
export const FRENZY_MS = 5000;

/** One SHOCKWAVE this often at most. */
export const QUAKE_GAP_MS = 900;

/** Iron PLUNDER tears out of an enemy. */
export const STOLEN_IRON = 3;

const PHANTOM_MS = CLOAK_AFTER_MS + 200;
const SWEEP_MS = 4000;
const GASP_AT = 0.4;
const GASP_MS = 3000;
const GASP_REST_MS = 20_000;

/** Is a ship out of sight: CLOAK bought, and quiet for long enough or hidden by
 *  another skill. */
export const isVeiled = (pilot: Pilot, now: number) =>
  pilot.skills.has("cloak") &&
  pilot.alive &&
  pilot.spawned &&
  (now < pilot.hiddenUntil || now - pilot.foughtAt >= CLOAK_AFTER_MS);

/** What a ship's next volley is let go with, by its own gun alone. */
export const opensWith = (pilot: Pilot, charged: boolean, now: number) => {
  if (pilot.specialBase !== null) {
    return null;
  }

  if (charged) {
    return "charged" as const;
  }

  return pilot.skills.has("ambush") && isVeiled(pilot, now) ? ("ambush" as const) : null;
};

/** It fired: everyone sees it. */
export const breakCover = (pilot: Pilot, now: number) => {
  pilot.foughtAt = now;
  pilot.hiddenUntil = 0;
};

const boost = ({ boosts }: Pilot, kind: BoosterKind, until: number) => {
  boosts.set(kind, Math.max(until, boosts.get(kind) ?? 0));
};

/** What a kill sets going in the ship that made it. */
export const thrillOf = (pilot: Pilot, victim: TargetRef, now: number) => {
  if (!pilot.alive || victim.kind === "asteroid") {
    return;
  }

  if (pilot.skills.has("frenzy")) {
    boost(pilot, "overdrive", now + FRENZY_MS);
    boost(pilot, "nitro", now + FRENZY_MS);
  }

  if (pilot.skills.has("sweep")) {
    boost(pilot, "magnet", now + SWEEP_MS);
  }

  if (pilot.skills.has("phantom")) {
    pilot.hiddenUntil = now + PHANTOM_MS;
  }
};

/** A hit left `hp`: a ship with LAST GASP that is low vanishes and bolts. True
 *  when it did. `gaspedAt` is when it last did. */
export const gasps = (pilot: Pilot, hp: number, gaspedAt: number, now: number) => {
  const low = hp > 0 && hp < shieldMax(pilot.skills) * GASP_AT;

  if (!pilot.skills.has("gasp") || !low || now - gaspedAt < GASP_REST_MS) {
    return false;
  }

  pilot.hiddenUntil = now + GASP_MS;
  boost(pilot, "nitro", now + GASP_MS);

  return true;
};

/** How far a ship's scoop reaches this moment. */
export const reachNow = ({ boosts, skills }: Pilot) =>
  Math.max(scoopReach(skills), boosts.has("magnet") ? MAGNET_RANGE : 0);

export interface PerksDeps {
  pilot: Pilot;
  cargo: Cargo;
  fx: FxPool;
  weapons: Weapons;
}

/** Skills that answer something I did: a kill, or a ram. */
export class Perks {
  private quakeAt = 0;

  private readonly pilot: Pilot;

  private readonly cargo: Cargo;

  private readonly fx: FxPool;

  private readonly weapons: Weapons;

  constructor(deps: PerksDeps) {
    this.pilot = deps.pilot;
    this.cargo = deps.cargo;
    this.fx = deps.fx;
    this.weapons = deps.weapons;
  }

  /** I destroyed `victim` at `at`. */
  onKill(victim: TargetRef, at: Vec, now: number) {
    const { skills } = this.pilot;

    if (skills.has("shrapnel")) {
      this.weapons.fireShrapnel(at, victim, now);
    }

    if (skills.has("steal") && victim.kind === "enemy") {
      this.cargo.steal(at.x, at.y, ORE_IRON, STOLEN_IRON, now);
    }

    if (this.pilot.alive && victim.kind !== "asteroid") {
      this.thrill(now);
    }

    thrillOf(this.pilot, victim, now);
  }

  private thrill(now: number) {
    const { boosts, shipX, shipY, skills } = this.pilot;
    const { tint } = TREES.raider;

    if (skills.has("frenzy") && !boosts.has("overdrive")) {
      sfx.play("combo_up", { priority: "local", rate: 0.8 });
      this.fx.ring(shipX, shipY, 6, 60, 260, tint, 0.7);
    }

    if (skills.has("sweep")) {
      this.fx.converge(shipX, shipY, 14, MAGNET_RANGE * 0.7, 340, tint);
    }

    if (skills.has("phantom") && !isVeiled(this.pilot, now)) {
      this.fx.vanish(shipX, shipY, tint);
      sfx.play("shield_regen", { gain: 0.6, priority: "local", rate: 0.6 });
    }
  }

  /** My hull just rammed something. */
  onRam(now: number) {
    this.pilot.foughtAt = now;

    if (!this.pilot.skills.has("quake") || now - this.quakeAt < QUAKE_GAP_MS) {
      return;
    }

    this.quakeAt = now;
    this.weapons.fireQuake(now);
  }
}
