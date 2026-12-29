/** Basic-attack cleave cone half-angle (radians) — a 100° frontal cone. */
export const MELEE_HALF_ANGLE = (5 * Math.PI) / 18;

/** Basic melee reaches attackRange + this (a little cleave overreach). */
export const MELEE_OVERREACH = 1.4;

/** Ranged BASIC attack projectile collision radius — deliberately fatter than
 *  the ability default (0.55) so autos land without pixel-perfect aim. Basics
 *  are straight and non-homing, so at full kiting range (11–12u) the flight
 *  time is long enough for a strafing target to walk out of a tight hitbox —
 *  the shot must forgive the lead, or ranged simply can't farm its own range. */
export const RANGED_BASIC_HIT_RADIUS = 1.15;

/** rogue:Q Poison Lunge — corridor half-width along the lunge. */
export const ROGUE_LUNGE_WIDTH = 1.4;

/** rogue:Q Poison Lunge — blade reach past the end of the lunge, so a target
 *  the lunge has shoved ahead of it is still cut. */
export const ROGUE_LUNGE_REACH = 1.5;

/** rogue:W Rupture — corridor half-width of the gash. */
export const ROGUE_GASH_WIDTH = 1.2;

/** rogue:R Execute — half-arc (radians) it scans for a target in front. */
export const ROGUE_EXECUTE_ARC = (70 * Math.PI) / 180;

/** witch:Q Hex Bolt — projectile splash radius. */
export const WITCH_HEXBOLT_SPLASH = 1.8;
