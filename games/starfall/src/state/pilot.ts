import type { BoosterKind, Vec, Weapon } from "../shared/constants.ts";
import { BARE_GUNS, ownGun } from "../shared/guns.ts";
import { newNoise } from "../shared/noise.ts";
import type { Noise } from "../shared/noise.ts";
import type { Hold } from "../shared/ore.ts";
import type { Skill } from "../shared/upgrades.ts";
import { WeaponMastery } from "../shared/weapon-mastery.ts";

/** My ship: pose, life cycle and loadout. One mutable record the scene owns
 *  and hands to every collaborator that flies, arms or draws the local pilot;
 *  they mutate it in place. */
export interface Pilot {
  shipX: number;
  shipY: number;
  shipVX: number;
  shipVY: number;
  shipAngle: number;
  /** 0–1 throttle this frame (drives the thruster trail). */
  thrust: number;
  /** Directional camera recoil (omni shake comes from TraumaCamera). */
  kickX: number;
  kickY: number;
  alive: boolean;
  /** False until the first spawn and while docked out as a paused spectator. */
  spawned: boolean;
  /** 0 = no respawn pending. */
  respawnAt: number;
  invulnUntil: number;
  /** When I last fired or was hit (0 = not yet): a shop takes a while to
   *  shelter a ship fresh from a fight, and leaving one costs the hold. */
  foughtAt: number;
  /** A cloak closed at once (PHANTOM, LAST GASP), and holds until then unless I
   *  fire. */
  hiddenUntil: number;
  /** Where a pause picked the ship up, to set it down again; else null. */
  returnTo: Vec | null;
  weapon: Weapon;
  /** 0 on the base weapon; a held special reverts when this passes. */
  weaponUntil: number;
  /** Unscaled base of the held special (null on base weapon) — re-scaled per
   *  gun level so specials grow with you without compounding. */
  specialBase: Weapon | null;
  /** Upgrades bought this round. */
  readonly skills: Set<Skill>;
  /** Ore aboard, by kind: what shops take, and what a death drops. */
  hold: Hold;
  /** Timed boosters by kind → expiry; stack across kinds, mirrored on the wire. */
  boosts: Map<BoosterKind, number>;
  mastery: WeaponMastery;
  /** How loud my digging is. */
  readonly noise: Noise;
}

export const newPilot: () => Pilot = () => ({
  alive: true,
  boosts: new Map(),
  foughtAt: 0,
  hiddenUntil: 0,
  hold: new Map(),
  invulnUntil: 0,
  kickX: 0,
  kickY: 0,
  mastery: new WeaponMastery(),
  noise: newNoise(),
  respawnAt: 0,
  returnTo: null,
  shipAngle: 0,
  shipVX: 0,
  shipVY: 0,
  shipX: 0,
  shipY: 0,
  spawned: false,
  specialBase: null,
  thrust: 0,
  skills: new Set(),
  weapon: ownGun(BARE_GUNS),
  weaponUntil: 0,
});
