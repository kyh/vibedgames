import { WEAPON_DEFAULT } from "./constants.ts";
import type { Weapon } from "./constants.ts";
import { pathDepth } from "./upgrades.ts";
import type { Skills } from "./upgrades.ts";

/** What a ship's GUNNER skills do to its shots: enough to rebuild any of them
 *  on another client. */
export interface Guns {
  /** Steps down the GUNNER tree, 0 to 4: what a picked-up gun is scaled by. */
  depth: number;
  barrels: number;
  pierce: boolean;
  tail: boolean;
  bounce: boolean;
  seek: boolean;
  /** This volley was saved up (OVERCHARGE). */
  charged: boolean;
}

/** Hold fire this long to charge a volley. */
export const CHARGE_MS = 1000;

const CHARGE_POWER = 4;

export const BARE_GUNS: Guns = {
  barrels: 1,
  bounce: false,
  charged: false,
  depth: 0,
  pierce: false,
  seek: false,
  tail: false,
};

const barrelsOf = (skills: Skills) => {
  if (skills.has("seek") || skills.has("shrapnel")) {
    return 3;
  }

  return skills.has("twin") ? 2 : 1;
};

export const gunsOf = (skills: Skills, charged = false) =>
  ({
    barrels: barrelsOf(skills),
    bounce: skills.has("bounce"),
    charged,
    depth: pathDepth(skills, "gunner"),
    pierce: skills.has("pierce"),
    seek: skills.has("seek"),
    tail: skills.has("tail"),
  }) satisfies Guns;

const DEPTHS = 5;
const BARRELS = 4;

/** As one small number, for a fire event. */
export const packGuns = (g: Guns) => {
  const flags = [g.pierce, g.tail, g.bounce, g.seek, g.charged];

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
    barrels: Math.max(1, barrels),
    bounce: flag(2),
    charged: flag(4),
    depth: n % DEPTHS,
    pierce: flag(0),
    seek: flag(3),
    tail: flag(1),
  } satisfies Guns;
};

const NAMES = ["BEAM", "TWIN BEAM", "TRI BEAM"] as const;
const TINTS = [0xff_ff_ff, 0xea_f6_ff, 0xff_f1_a8] as const;
const CHARGED_TINT = 0xff_d0_8a;
const BARREL_POWER = [0.25, 0.22, 0.24] as const;

/** The gun a ship has without a pickup. */
export const ownGun = (g: Guns) => {
  const i = g.barrels - 1;

  return {
    ...WEAPON_DEFAULT,
    homing: g.seek ? { acquireRange: 440, turnDegPerSec: 150 } : null,
    intervalMs: 250 - 20 * i,
    jitterDeg: g.barrels > 2 ? 2 : 1,
    length: g.charged ? 22 : WEAPON_DEFAULT.length,
    mirror: g.tail,
    name: NAMES[i] ?? NAMES[0],
    pellets: g.barrels,
    power: (BARREL_POWER[i] ?? BARREL_POWER[0]) * (g.charged ? CHARGE_POWER : 1),
    ricochet: g.bounce ? { bounces: 2, retargetRange: 340 } : null,
    sfx: "pulse",
    spreadDeg: i * 7,
    through: g.pierce,
    tint: g.charged ? CHARGED_TINT : (TINTS[i] ?? TINTS[0]),
    width: g.charged ? 4 : Math.ceil(g.barrels / 2),
  } satisfies Weapon;
};

const PICKUP_MULT = [1, 1.5, 1.8, 2.1, 2.4] as const;

/** A picked-up gun, harder and a bit faster with every GUNNER step: about what
 *  the bought gun gains, so a pickup stays worth taking all the way down. Same
 *  name, so the HUD and pickup stacking still match. */
export const scalePickup = (w: Weapon, g: Guns) => {
  if (g.depth === 0) {
    return w;
  }

  return {
    ...w,
    intervalMs: Math.max(40, Math.round(w.intervalMs / (1 + g.depth * 0.05))),
    power: w.power * (PICKUP_MULT[g.depth] ?? 1),
  } satisfies Weapon;
};
