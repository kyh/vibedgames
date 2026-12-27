import { WEAPON_DEFAULT } from "./constants.ts";
import type { Weapon } from "./constants.ts";
import { depthOf, treeOf } from "./upgrades.ts";
import type { Skills } from "./upgrades.ts";

/** What a ship's GUNNER skills do to its shots: enough to rebuild any of them
 *  on another client. */
export interface Guns {
  /** Steps up the GUNNER tree, 0 to 6: what a picked-up gun is scaled by. */
  depth: number;
  barrels: number;
  pierce: boolean;
  tail: boolean;
  bounce: boolean;
  seek: boolean;
  /** Faster shots that hit harder from afar (LONGSHOT). */
  long: boolean;
  /** A saved-up volley blows up where it lands (WARHEAD). */
  warhead: boolean;
  /** This volley was saved up (OVERCHARGE). */
  charged: boolean;
  /** This volley came out of a cloak (AMBUSH). */
  ambush: boolean;
}

const CHARGE_MS = 1000;
const WARHEAD_CHARGE_MS = 700;

/** How long a ship holds its fire to charge a volley. */
export const chargeMs = (skills: Skills) => (skills.has("warhead") ? WARHEAD_CHARGE_MS : CHARGE_MS);

const CHARGE_POWER = 4;
const AMBUSH_POWER = 3;
const LONG_SPEED = 1.6;

const RIPENS = { at: 230, power: 1.6 };

/** What a volley was let go with. */
export type Opening = "charged" | "ambush" | null;

export const BARE_GUNS: Guns = {
  ambush: false,
  barrels: 1,
  bounce: false,
  charged: false,
  depth: 0,
  long: false,
  pierce: false,
  seek: false,
  tail: false,
  warhead: false,
};

const barrelsOf = (skills: Skills) => {
  if (skills.has("shrapnel")) {
    return 3;
  }

  return skills.has("twin") ? 2 : 1;
};

export const gunsOf = (skills: Skills, opening: Opening = null) =>
  ({
    ambush: opening === "ambush",
    barrels: barrelsOf(skills),
    bounce: skills.has("bounce"),
    charged: opening === "charged",
    depth: treeOf(skills) === "gunner" ? depthOf(skills) : 0,
    long: skills.has("long"),
    pierce: skills.has("pierce"),
    seek: skills.has("seek"),
    tail: skills.has("tail"),
    warhead: skills.has("warhead"),
  }) satisfies Guns;

const DEPTHS = 7;
const BARRELS = 4;

/** As one small number, for a fire event. */
export const packGuns = (g: Guns) => {
  const flags = [g.pierce, g.tail, g.bounce, g.seek, g.charged, g.long, g.warhead, g.ambush];

  return (
    flags.reduceRight((sum, on) => sum * 2 + (on ? 1 : 0), 0) * DEPTHS * BARRELS +
    g.barrels * DEPTHS +
    g.depth
  );
};

export const unpackGuns = (packed: number) => {
  const n = Math.max(0, Math.floor(packed));
  const barrels = Math.floor(n / DEPTHS) % BARRELS;
  const flags = Math.floor(n / (DEPTHS * BARRELS));
  const flag = (i: number) => Math.floor(flags / 2 ** i) % 2 === 1;

  return {
    ambush: flag(7),
    barrels: Math.max(1, barrels),
    bounce: flag(2),
    charged: flag(4),
    depth: n % DEPTHS,
    long: flag(5),
    pierce: flag(0),
    seek: flag(3),
    tail: flag(1),
    warhead: flag(6),
  } satisfies Guns;
};

const NAMES = ["BEAM", "TWIN BEAM", "TRI BEAM"] as const;
const TINTS = [0xff_ff_ff, 0xea_f6_ff, 0xff_f1_a8] as const;
const CHARGED_TINT = 0xff_d0_8a;
const AMBUSH_TINT = 0xd8_a6_ff;
const WARHEAD = { growth: 760, range: 105 };
const BARREL_POWER = [0.25, 0.18, 0.19] as const;

/** What one barrel of the ship's own gun hits for, before any skill adds to it. */
export const barrelPower = (barrels: number) => BARREL_POWER[barrels - 1] ?? BARREL_POWER[0];

const letGo = (g: Guns) => {
  if (g.charged) {
    return { power: CHARGE_POWER, tint: CHARGED_TINT };
  }

  return g.ambush ? { power: AMBUSH_POWER, tint: AMBUSH_TINT } : null;
};

/** The gun a ship has without a pickup. */
export const ownGun = (g: Guns) => {
  const i = g.barrels - 1;
  const quick = g.long ? LONG_SPEED : 1;
  const big = letGo(g);
  const bursts = g.charged && g.warhead;

  return {
    ...WEAPON_DEFAULT,
    abreast: g.barrels > 2 ? 6 : 8,
    explosion: bursts ? WARHEAD : null,
    homing: g.seek ? { acquireRange: 380, turnDegPerSec: 130 } : null,
    intervalMs: 250 - 20 * i,
    jitterDeg: g.barrels > 2 ? 2 : 1,
    length: big ? 22 : WEAPON_DEFAULT.length,
    mirror: g.tail,
    name: NAMES[i] ?? NAMES[0],
    pellets: g.barrels,
    power: barrelPower(g.barrels) * (big?.power ?? 1),
    ricochet: g.bounce ? { bounces: 2, retargetRange: 340 } : null,
    ripens: g.long ? RIPENS : null,
    sfx: "pulse",
    speed: WEAPON_DEFAULT.speed * quick,
    spreadDeg: g.barrels > 2 ? 2 : 0,
    through: g.pierce && !bursts,
    tint: big?.tint ?? TINTS[i] ?? TINTS[0],
    width: big ? 4 : Math.ceil(g.barrels / 2),
  } satisfies Weapon;
};

/** How long HAILSTORM takes to reach full speed. */
export const SPIN_MS = 2000;

const SPIN_RATE = 0.7;

/** Share of a gun's usual gap between shots, after the trigger has been down
 *  this long. */
export const spinGap = (skills: Skills, heldMs: number) =>
  skills.has("hail") ? 1 / (1 + SPIN_RATE * Math.min(1, heldMs / SPIN_MS)) : 1;

const PICKUP_MULT = [1, 1.4, 1.6, 1.8, 2, 2.2, 2.4] as const;

/** A picked-up gun, harder and a bit faster with every GUNNER step: about what
 *  the bought gun gains, so a pickup stays worth taking all the way up. Same
 *  name, so the HUD and pickup stacking still match. */
export const scalePickup = (w: Weapon, g: Guns) => {
  if (g.depth === 0) {
    return w;
  }

  return {
    ...w,
    intervalMs: Math.max(40, Math.round(w.intervalMs / (1 + g.depth * 0.035))),
    power: w.power * (PICKUP_MULT[g.depth] ?? 1),
  } satisfies Weapon;
};
