import { sfx } from "../audio/sfx.ts";
import type { HostIntents } from "../net/intents.ts";
import { SALVAGE_MULT, SPILL_LIFETIME_MS } from "../shared/constants.ts";
import { HOLD_KIND_MAX, ORE_IRON, ORE_SPECS } from "../shared/ore.ts";
import { oreYield, spillHold } from "../shared/upgrades.ts";
import type { Pilot } from "../state/pilot.ts";
import type { Progression } from "./progression.ts";

/** How long a scooped piece takes to reach the hull. */
export const FLIGHT_MS = 240;

const STREAK_MS = 700;
const STREAK_MAX = 14;

/** A scooped piece on its way to my hull. */
export interface OreFlight {
  x: number;
  y: number;
  kind: number;
  at: number;
}

/** What I dropped where I died, and when it burns out. */
export interface Wreck {
  x: number;
  y: number;
  count: number;
  at: number;
  until: number;
}

export interface CargoDeps {
  pilot: Pilot;
  intents: HostIntents;
  progress: Progression;
}

/** My hold: ore flying in, ore banked, and all of it lost when I die. */
export class Cargo {
  flights: OreFlight[] = [];

  /** Pieces the last death dropped (the recovery card says so). */
  lastSpill = 0;

  /** Where the last death dropped it, until it is gone. */
  wreck: Wreck | null = null;

  private lastBankedAt = 0;

  private streak = 0;

  private readonly pilot: Pilot;

  private readonly intents: HostIntents;

  private readonly progress: Progression;

  constructor(deps: CargoDeps) {
    this.pilot = deps.pilot;
    this.intents = deps.intents;
    this.progress = deps.progress;
  }

  restart() {
    this.flights = [];
    this.lastSpill = 0;
    this.wreck = null;
  }

  /** A piece in reach starts for the hull: at once, before its claim is
   *  settled. */
  reel(x: number, y: number, kind: number, now: number) {
    this.flights.push({ at: now, kind, x, y });
  }

  tick(now: number) {
    this.flights = this.flights.filter((f) => now - f.at < FLIGHT_MS);
  }

  /** Ore dug from rock: a MINER's yield and SALVAGE add up. */
  dug(kind: number, now: number) {
    const salvage = this.pilot.boosts.has("salvage") ? SALVAGE_MULT - 1 : 0;
    this.bank(kind, oreYield(this.pilot.tiers) + salvage, now);
  }

  /** Ore picked up adrift: worth what it says. */
  found(kind: number, count: number, now: number) {
    this.bank(kind, this.pilot.boosts.has("salvage") ? count * SALVAGE_MULT : count, now);
  }

  private bank(kind: number, count: number, now: number) {
    const spec = ORE_SPECS.get(kind);

    if (!spec) {
      return;
    }

    const { hold } = this.pilot;
    hold.set(kind, Math.min(HOLD_KIND_MAX, (hold.get(kind) ?? 0) + count));
    this.streak = now - this.lastBankedAt < STREAK_MS ? Math.min(STREAK_MAX, this.streak + 1) : 0;
    this.lastBankedAt = now;
    this.progress.addPoints(spec.points * count);
    sfx.play("ore", {
      gain: 0.4,
      priority: "local",
      rate: (kind === ORE_IRON ? 1 : 1.25) * 2 ** (this.streak / 12),
    });
  }

  /** I died here: the hold breaks open for anyone to grab. */
  spill(now: number) {
    const { hold, shipX, shipY, tiers } = this.pilot;
    const lost = spillHold(tiers, hold);
    this.lastSpill = 0;

    for (const count of lost.values()) {
      this.lastSpill += count;
    }

    if (this.lastSpill > 0) {
      this.intents.spill(shipX, shipY, lost);
      this.wreck = {
        at: now,
        count: this.lastSpill,
        until: now + SPILL_LIFETIME_MS,
        x: shipX,
        y: shipY,
      };
    }
  }
}
