import { sfx } from "../audio/sfx.ts";
import type { FxPool } from "../render/fx-pool.ts";
import type { Vec } from "../shared/constants.ts";
import { ORE_IRON } from "../shared/ore.ts";
import { TREES } from "../shared/upgrades.ts";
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

/** Is my ship out of sight: CLOAK bought, and quiet for long enough. */
export const isVeiled = (pilot: Pilot, now: number) =>
  pilot.skills.has("cloak") &&
  pilot.alive &&
  pilot.spawned &&
  now - pilot.foughtAt >= CLOAK_AFTER_MS;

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
    const { boosts, skills } = this.pilot;

    if (skills.has("shrapnel")) {
      this.weapons.fireShrapnel(at, victim, now);
    }

    if (skills.has("steal") && victim.kind === "enemy") {
      this.cargo.steal(at.x, at.y, ORE_IRON, STOLEN_IRON, now);
    }

    if (skills.has("frenzy") && this.pilot.alive && victim.kind !== "asteroid") {
      const until = now + FRENZY_MS;

      if (!boosts.has("overdrive")) {
        const { shipX, shipY } = this.pilot;
        sfx.play("combo_up", { priority: "local", rate: 0.8 });
        this.fx.ring(shipX, shipY, 6, 60, 260, TREES.raider.tint, 0.7);
      }

      boosts.set("overdrive", Math.max(until, boosts.get("overdrive") ?? 0));
      boosts.set("nitro", Math.max(until, boosts.get("nitro") ?? 0));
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
