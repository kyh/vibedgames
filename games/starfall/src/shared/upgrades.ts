import { SHIELD_MAX } from "./constants.ts";
import { ORE_CORE, ORE_IRON, ORE_LUMEN } from "./ore.ts";
import type { Hold } from "./ore.ts";
import { ORE_SCOOP_R } from "./terrain.ts";

/** The four ways to build a ship, in the order the shop lists them. */
export const PATHS = ["gunner", "miner", "tank", "raider"] as const;

export type Path = (typeof PATHS)[number];

/** Tiers bought on each path, 0 to TIER_MAX. */
export type Tiers = Record<Path, number>;

export const TIER_MAX = 3;

/** The first tier of every path is open to all. Buying this one picks a path
 *  for the round: no other path goes past its first tier after that. */
export const COMMIT_TIER = 2;

interface PathSpec {
  name: string;
  tint: number;
  /** What each tier gives, as the shop says it. */
  gives: readonly [string, string, string];
}

export const PATH_SPECS = {
  tank: {
    gives: [
      "Shield 140",
      "Shield 180, recharges twice as soon",
      "Shield 220. Fly through rock, ram ships",
    ],
    name: "TANK",
    tint: 0x8f_b4_ff,
  },
  gunner: {
    gives: ["Twin guns, 2x damage", "Triple guns, 3x damage", "Shots pierce every target"],
    name: "GUNNER",
    tint: 0xff_d0_8a,
  },
  miner: {
    gives: [
      "Digs 2x as fast, ore flies in from afar",
      "Shots drill deep into rock",
      "Huge cuts, double ore",
    ],
    name: "MINER",
    tint: 0x7f_e3_ff,
  },
  raider: {
    gives: [
      "Speed +15%",
      "Speed +30%, arrows to core and to loaded rivals",
      "Speed +45%, keep half your ore when you die",
    ],
    name: "RAIDER",
    tint: 0xd8_a6_ff,
  },
} satisfies Record<Path, PathSpec>;

const ROMAN = ["", "I", "II", "III"] as const;

/** A tier as the HUD writes it: "GUNNER II". */
export const tierName = (path: Path, tier: number) =>
  `${PATH_SPECS[path].name} ${ROMAN[tier] ?? ""}`.trim();

type Cost = readonly (readonly [kind: number, count: number])[];

const COSTS: readonly Cost[] = [
  [[ORE_IRON, 30]],
  [
    [ORE_IRON, 60],
    [ORE_LUMEN, 30],
  ],
  [
    [ORE_LUMEN, 80],
    [ORE_CORE, 30],
  ],
];

const FREE: Cost = [];

export const newTiers = () => ({ tank: 0, gunner: 0, miner: 0, raider: 0 }) satisfies Tiers;

/** The path this ship has gone down past the open first tier, or null. */
export const committedTo = (tiers: Tiers) =>
  PATHS.find((path) => tiers[path] >= COMMIT_TIER) ?? null;

export const nextCost = (tiers: Tiers, path: Path) => COSTS[tiers[path]] ?? FREE;

export const canPay = (hold: Hold, cost: Cost) =>
  cost.every(([kind, count]) => (hold.get(kind) ?? 0) >= count);

export type Offer = "ready" | "short" | "locked" | "maxed";

/** Whether the next tier of a path can be bought right now, and if not, why. */
export const offer: (tiers: Tiers, hold: Hold, path: Path) => Offer = (tiers, hold, path) => {
  if (tiers[path] >= TIER_MAX) {
    return "maxed";
  }

  const picked = committedTo(tiers);

  if (picked !== null && picked !== path && tiers[path] + 1 >= COMMIT_TIER) {
    return "locked";
  }

  return canPay(hold, nextCost(tiers, path)) ? "ready" : "short";
};

/** Pay for the next tier of a path and fit it. False when it is not on offer. */
export const buyTier = (tiers: Tiers, hold: Hold, path: Path) => {
  if (offer(tiers, hold, path) !== "ready") {
    return false;
  }

  for (const [kind, count] of nextCost(tiers, path)) {
    hold.set(kind, (hold.get(kind) ?? 0) - count);
  }

  tiers[path] += 1;

  return true;
};

/** Take what a death drops out of the hold, by kind. */
export const spillHold = (tiers: Tiers, hold: Hold) => {
  const kept = tiers.raider >= 3 ? 0.5 : 0;
  const out: Hold = new Map();

  for (const [kind, count] of hold) {
    const keep = Math.floor(count * kept);
    out.set(kind, count - keep);
    hold.set(kind, keep);
  }

  return out;
};

const STEP = TIER_MAX + 1;

/** All four tiers as one number, for the wire. */
export const packTiers = (tiers: Tiers) =>
  PATHS.reduceRight((sum, path) => sum * STEP + tiers[path], 0);

export const unpackTiers = (packed: number) => {
  const tiers: Tiers = newTiers();
  let rest = Math.max(0, Math.floor(packed));

  for (const path of PATHS) {
    tiers[path] = rest % STEP;
    rest = Math.floor(rest / STEP);
  }

  return tiers;
};

/** The guns' level: 1 bare, one more per GUNNER tier. */
export const gunLevel = (tiers: Tiers) => 1 + tiers.gunner;

export const HULL_LEVEL_MAX = 4;

/** How grown the hull looks, 1 to HULL_LEVEL_MAX: every other tier fills it out. */
export const hullLevel = (tiers: Tiers) => {
  const bought = PATHS.reduce((sum, path) => sum + tiers[path], 0);

  return Math.min(HULL_LEVEL_MAX, 1 + Math.ceil(bought / 2));
};

export const shieldMax = (tiers: Tiers) => SHIELD_MAX + tiers.tank * 40;

/** Share of the wait before the shield recharges that is left. */
export const regenWait = (tiers: Tiers) => (tiers.tank >= 2 ? 0.5 : 1);

export const shieldRegen = (tiers: Tiers) => (tiers.tank >= 2 ? 1.6 : 1);

/** Ramming is built in, no RAM pickup needed. */
export const ramsAlways = (tiers: Tiers) => tiers.tank >= 3;

export const speedMult = (tiers: Tiers) => 1 + tiers.raider * 0.15;

/** Arrows point at core in the rock, and at rivals carrying ore. */
export const scentsOre = (tiers: Tiers) => tiers.raider >= 2;

const DIG_WIDTH = [1, 1.4, 1.5, 1.8] as const;
const DIG_POWER = [1, 1.5, 1.6, 1.9] as const;

/** Widest any ship's dig multiplies a weapon's cut. */
export const DIG_WIDTH_MAX = Math.max(...DIG_WIDTH);

export const digWidth = (tiers: Tiers) => DIG_WIDTH[tiers.miner] ?? 1;

export const digPower = (tiers: Tiers) => DIG_POWER[tiers.miner] ?? 1;

/** How far a shot that rock would stop drills on instead, px. */
export const digBore = (tiers: Tiers) => (tiers.miner >= 2 ? 90 : 0);

export const scoopReach = (tiers: Tiers) => (tiers.miner >= 1 ? 175 : ORE_SCOOP_R);

/** Pieces banked for each piece of ore dug. */
export const oreYield = (tiers: Tiers) => (tiers.miner >= 3 ? 2 : 1);
