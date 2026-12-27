import { sfx } from "../audio/sfx.ts";
import { SHOP_GUARD_MS } from "../shared/constants.ts";
import type { Vec } from "../shared/constants.ts";
import {
  SKILLS,
  buySkill,
  buyable,
  committedTo,
  placeOf,
  stripSkills,
} from "../shared/upgrades.ts";
import type { Skill } from "../shared/upgrades.ts";
import type { Pilot } from "../state/pilot.ts";
import type { Progression } from "./progression.ts";
import type { Rocks } from "./rocks.ts";
import type { Shield } from "./shield.ts";

/** Fastest a ship flies inside a shop, px/s. */
export const DOCK_SPEED = 130;

export interface ShopsDeps {
  pilot: Pilot;
  progress: Progression;
  rocks: Rocks;
  shield: Shield;
}

/** The shops from where I sit: which one I am in, which is nearest, and
 *  buying. Inside one nobody can fire, and once the last fight is
 *  SHOP_GUARD_MS past, nobody can be hurt. */
export class Shops {
  /** The shop I am in, or null. */
  dock: Vec | null = null;

  /** How long until this shop shelters me, ms: 0 once it does. */
  guardMs = 0;

  private readonly pilot: Pilot;

  private readonly progress: Progression;

  private readonly rocks: Rocks;

  private readonly shield: Shield;

  constructor(deps: ShopsDeps) {
    this.pilot = deps.pilot;
    this.progress = deps.progress;
    this.rocks = deps.rocks;
    this.shield = deps.shield;
  }

  /** Once per frame, after my ship has moved. */
  tick(now: number) {
    const { alive, shipX, shipY, spawned } = this.pilot;
    const dock = alive && spawned ? this.rocks.terrain.shopAt(shipX, shipY) : null;

    if (!dock) {
      this.dock = null;

      return;
    }

    const wasSafe = this.safe;
    this.dock = dock;

    if (!wasSafe) {
      const { foughtAt } = this.pilot;
      this.guardMs = foughtAt === 0 ? 0 : Math.max(0, foughtAt + SHOP_GUARD_MS - now);
    }

    if (this.safe && !wasSafe) {
      sfx.play("shield_regen", { priority: "local", rate: 1.2 });
    }
  }

  /** In a shop and sheltered by it. */
  get safe() {
    return this.dock !== null && this.guardMs === 0;
  }

  /** The shop closest to my ship, and how far it is. */
  nearest() {
    let best: { spot: Vec; dist: number } | null = null;

    for (const spot of this.rocks.terrain.shops) {
      const dist = Math.hypot(spot.x - this.pilot.shipX, spot.y - this.pilot.shipY);

      if (!best || dist < best.dist) {
        best = { dist, spot };
      }
    }

    return best;
  }

  /** The hold pays for a skill right now: on any path until one is picked,
   *  then on that path alone. */
  canBuy() {
    const { hold, skills } = this.pilot;
    const picked = committedTo(skills);

    return buyable(skills, hold).some((skill) => picked === null || placeOf(skill).path === picked);
  }

  /** Buy a skill here. False (and it sounds refused) when it is not on offer. */
  buy(skill: Skill, now: number) {
    const { pilot } = this;

    if (!this.dock) {
      return false;
    }

    const before = this.shield.max;

    if (!buySkill(pilot.skills, pilot.hold, skill)) {
      sfx.play("shield_low", { priority: "local", rate: 0.7 });

      return false;
    }

    this.shield.shieldHp += this.shield.max - before;
    this.progress.fitted(now, SKILLS[skill].name);

    return true;
  }

  /** Sell every skill back here for part of its price. */
  strip(now: number) {
    const { pilot } = this;

    if (!this.dock || pilot.skills.size === 0) {
      return false;
    }

    stripSkills(pilot.skills, pilot.hold);
    this.shield.shieldHp = Math.min(this.shield.shieldHp, this.shield.max);
    this.progress.fitted(now, "STRIPPED");

    return true;
  }
}
