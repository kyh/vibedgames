import { barrelPower } from "../shared/guns.ts";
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
  ["TINY BEAM", bite(26, 70)],
  ["BLASTER", bite(38, 90)],
  ["LASER", bite(28, 80, 260)],
  ["EXPLOSION BEAM", bite(62, 150)],
  ["SCATTER", bite(27, 70)],
  ["HOMING", bite(34, 66)],
  ["ARC", bite(36, 125)],
  ["GLAIVE", bite(29, 80, 110)],
  ["RAILGUN", bite(30, 64, 420)],
  ["MINES", bite(84, 80)],
  ["NOVA", bite(120, 72)],
  ["RICOCHET", bite(30, 95)],
  ["FLAK", bite(38, 95)],
  ["FLAK FRAG", bite(27, 110)],
  ["CLUSTER", bite(28, 70)],
  ["DRILL", bite(36, 62, 470)],
  ["PLASMA CONE", bite(28, 80)],
  ["PHASE LANCE", bite(32, 90)],
  ["MIRROR", bite(29, 90)],
  ["TESLA AURA", bite(28, 52)],
  ["SENTRY", bite(30, 72)],
  ["SINGULARITY", bite(84, 62)],
  ["GRAVITON WELL", bite(112, 80)],
  ["SUPERNOVA", bite(250, 62)],
  ["SEEKER SWARM", bite(26, 80)],
  ["CHAIN REACTOR", bite(40, 130)],
  ["PLASMA STORM", bite(40, 80)],
  ["SHRAPNEL", bite(24, 60)],
  ["CRATER CHARGE", bite(84, 110)],
  ["SHOCKWAVE", bite(110, 80)],
]);

const GUN_BITE = bite(37, 70);
const BLAST_BITE = bite(62, 90);
const GUN_VOLLEY_POWER = 0.29;

/** The widest cut any weapon makes. */
export const WIDEST_BITE = Math.max(...Array.from(BITES.values(), (b) => b.radius));

export const rockBite = (w: Weapon) => BITES.get(w.name) ?? (w.explosion ? BLAST_BITE : GUN_BITE);

/** Hardness a shot wears away at the middle of its cut. The ship's own gun
 *  shares one volley's worth between its barrels: more of them fight harder,
 *  and digging is the MINER's. A volley saved up digs as much harder as it hits. */
export const bitePower = (w: Weapon) => {
  const { perPower } = rockBite(w);
  const own = !BITES.has(w.name) && w.pellets > 1;

  const saved = Math.max(1, w.power / barrelPower(w.pellets));

  return Math.round(perPower * (own ? (GUN_VOLLEY_POWER / w.pellets) * saved : w.power));
};
