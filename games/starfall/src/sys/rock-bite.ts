import type { Weapon } from "../shared/constants.ts";

/** What one shot takes out of the rock. */
export interface RockBite {
  /** Reach of the cut, px. */
  radius: number;
  /** Node hardness worn away at its middle, per point of weapon power. */
  perPower: number;
  /** Rock a piercing beam drills through before it is spent, px. */
  bore: number;
}

const bite = (radius: number, perPower: number, bore = 0) =>
  ({ bore, perPower, radius }) satisfies RockBite;

const BITES = new Map<string, RockBite>([
  ["TINY BEAM", bite(20, 90)],
  ["BLASTER", bite(38, 90)],
  ["LASER", bite(16, 90, 260)],
  ["EXPLOSION BEAM", bite(62, 150)],
  ["SCATTER", bite(22, 70)],
  ["HOMING", bite(34, 66)],
  ["ARC", bite(32, 115)],
  ["GLAIVE", bite(25, 80, 120)],
  ["RAILGUN", bite(25, 64, 420)],
  ["MINES", bite(84, 80)],
  ["NOVA", bite(120, 72)],
  ["RICOCHET", bite(26, 80)],
  ["FLAK", bite(34, 66)],
  ["FLAK FRAG", bite(22, 110)],
  ["CLUSTER", bite(28, 70)],
  ["DRILL", bite(36, 62, 700)],
  ["PLASMA CONE", bite(24, 80)],
  ["PHASE LANCE", bite(0, 0)],
  ["MIRROR", bite(24, 60)],
  ["TESLA AURA", bite(28, 52)],
  ["SENTRY", bite(26, 60)],
  ["SINGULARITY", bite(84, 62)],
  ["GRAVITON WELL", bite(112, 80)],
  ["SUPERNOVA", bite(250, 62)],
  ["SEEKER SWARM", bite(26, 80)],
  ["CHAIN REACTOR", bite(40, 130)],
  ["PLASMA STORM", bite(40, 80)],
]);

const GUN_BITE = bite(27, 72);

export const rockBite = (w: Weapon) => BITES.get(w.name) ?? GUN_BITE;

/** Hardness a shot wears away at the middle of its cut. */
export const bitePower = (w: Weapon) => Math.round(rockBite(w).perPower * w.power);
