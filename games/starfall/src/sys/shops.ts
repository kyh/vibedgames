import { sfx } from "../audio/sfx.ts";
import type { Vec } from "../shared/constants.ts";
import { PATHS, buyTier, offer, tierName } from "../shared/upgrades.ts";
import type { Path } from "../shared/upgrades.ts";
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
 *  buying. Inside one nobody can be hurt, and nobody can fire. */
export class Shops {
  /** The shop I am in, or null. */
  dock: Vec | null = null;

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
  tick() {
    const { alive, shipX, shipY, spawned } = this.pilot;
    const dock = alive && spawned ? this.rocks.terrain.shopAt(shipX, shipY) : null;

    if (dock && !this.dock) {
      this.shield.lastDamageAt = 0;
      sfx.play("shield_regen", { priority: "local", rate: 1.2 });
    }

    this.dock = dock;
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

  /** The hold pays for something right now. */
  canBuy() {
    const { hold, tiers } = this.pilot;

    return PATHS.some((path) => offer(tiers, hold, path) === "ready");
  }

  /** Buy the next tier of a path here. False (and it sounds refused) when it
   *  is not on offer. */
  buy(path: Path, now: number) {
    const { pilot } = this;

    if (!this.dock) {
      return false;
    }

    const before = this.shield.max;

    if (!buyTier(pilot.tiers, pilot.hold, path)) {
      sfx.play("shield_low", { priority: "local", rate: 0.7 });

      return false;
    }

    this.shield.shieldHp += this.shield.max - before;
    this.progress.fitted(now, tierName(path, pilot.tiers[path]));

    return true;
  }
}
