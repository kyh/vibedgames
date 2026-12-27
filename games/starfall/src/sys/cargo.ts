import { sfx } from "../audio/sfx.ts";
import type { HostIntents, Spill } from "../net/intents.ts";
import { KNOCK_GAP_MS, SALVAGE_MULT, SPILL_LIFETIME_MS } from "../shared/constants.ts";
import {
  HOLD_KIND_MAX,
  KNOCK_MAX,
  ORE_IRON,
  ORE_LUMEN,
  ORE_SPECS,
  holdTotal,
} from "../shared/ore.ts";
import type { Hold } from "../shared/ore.ts";
import type { Vec } from "../shared/constants.ts";
import { oreYield, spillHold } from "../shared/upgrades.ts";
import type { Pilot } from "../state/pilot.ts";
import type { Progression } from "./progression.ts";

/** How long a scooped piece takes to reach the hull. */
export const FLIGHT_MS = 240;

const STREAK_MS = 700;
const STREAK_MAX = 14;

/** A REFINERY makes lumen of every so many pieces of iron. */
export const REFINE_EVERY = 3;
const KNOCK_SHARE = 0.06;
const KNOCK_THROW = 230;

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

/** Shake a little ore out of a hold, thrown the raider's way. Null when there
 *  is none. */
export const knockLoose = (hold: Hold, from: Vec, raider: Vec) => {
  const ore: Hold = new Map();

  for (const [kind, count] of hold) {
    const off = Math.min(KNOCK_MAX, Math.ceil(count * KNOCK_SHARE));

    if (off > 0) {
      ore.set(kind, off);
      hold.set(kind, count - off);
    }
  }

  const dx = raider.x - from.x;
  const dy = raider.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const thrown = Math.min(dist, KNOCK_THROW) / dist;

  return ore.size > 0
    ? ({ ore, x: from.x + dx * thrown, y: from.y + dy * thrown } satisfies Spill)
    : null;
};

/** My hold: ore flying in, ore banked, and all of it lost when I die. */
export class Cargo {
  flights: OreFlight[] = [];

  /** Pieces the last death dropped, and kept (the recovery card says so). */
  lastSpill = 0;

  lastStash = 0;

  /** Where the last death dropped it, until it is gone. */
  wreck: Wreck | null = null;

  private lastBankedAt = 0;

  private streak = 0;

  private smelted = 0;

  private knockedAt = 0;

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
    this.smelted = 0;
  }

  /** A piece in reach starts for the hull: at once, before its claim is
   *  settled. */
  reel(x: number, y: number, kind: number, now: number) {
    this.flights.push({ at: now, kind, x, y });
  }

  tick(now: number) {
    this.flights = this.flights.filter((f) => now - f.at < FLIGHT_MS);
  }

  /** Ore dug from rock starts for the hull. What it lands as: a REFINERY makes
   *  lumen of some of the iron. */
  dig(x: number, y: number, raw: number, now: number) {
    const kind = this.refined(raw);
    this.reel(x, y, kind, now);

    return kind;
  }

  /** Dug ore is mine: a MINER's yield and SALVAGE add up. */
  dug(kind: number, now: number) {
    const salvage = this.pilot.boosts.has("salvage") ? SALVAGE_MULT - 1 : 0;
    this.bank(kind, oreYield(this.pilot.skills) + salvage, now);
  }

  /** Ore picked up adrift: worth what it says. */
  found(kind: number, count: number, now: number) {
    this.bank(kind, this.pilot.boosts.has("salvage") ? count * SALVAGE_MULT : count, now);
  }

  private refined(kind: number) {
    if (kind !== ORE_IRON || !this.pilot.skills.has("refine")) {
      return kind;
    }

    this.smelted = (this.smelted + 1) % REFINE_EVERY;

    return this.smelted === 0 ? ORE_LUMEN : kind;
  }

  /** Torn straight out of a wreck and into my hold, for nobody else to claim. */
  steal(x: number, y: number, kind: number, count: number, now: number) {
    for (let i = 0; i < count; i += 1) {
      const turn = (Math.PI * 2 * i) / count;
      this.reel(x + Math.cos(turn) * 14, y + Math.sin(turn) * 14, kind, now);
    }

    this.bank(kind, count, now);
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
    this.progress.mend(count, now);
    sfx.play("ore", {
      gain: 0.4,
      priority: "local",
      rate: (kind === ORE_IRON ? 1 : 1.25) * 2 ** (this.streak / 12),
    });
  }

  /** A raider's hit shakes a little of my hold loose, and throws it their way:
   *  out of my own scoop. */
  knock(raider: Vec, now: number) {
    if (now - this.knockedAt < KNOCK_GAP_MS) {
      return;
    }

    const { hold, shipX, shipY } = this.pilot;
    const lost = knockLoose(hold, { x: shipX, y: shipY }, raider);

    if (lost) {
      this.knockedAt = now;
      this.intents.knock(lost.x, lost.y, lost.ore);
    }
  }

  /** I died here: the hold breaks open for anyone to grab. */
  spill(now: number) {
    const { hold, shipX, shipY, skills } = this.pilot;
    const lost = spillHold(skills, hold);
    this.lastSpill = holdTotal(lost);
    this.lastStash = holdTotal(hold);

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
