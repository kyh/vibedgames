import { HERO_MAGIC_RESIST } from "../data/config.ts";
import { HERO_BY_ID } from "../data/heroes.ts";
import { UPGRADE_FX } from "../data/siege.ts";
import type { Unit } from "./types.ts";

/** Recompute the unit's combat fields from its hero def and Armory tiers.
 *  Returns how much max HP changed. */
export const recomputeHeroStats = (u: Unit) => {
  const h = u.hero;
  const def = h ? HERO_BY_ID[h.defId] : undefined;

  if (!h || !def) {
    return 0;
  }

  const { base } = def;
  const up = h.upgrades;
  const oldMaxHp = u.maxHp || base.hp;

  u.maxHp = base.hp + up.vitality * UPGRADE_FX.hpPerTier;
  u.baseDamage = base.damage;
  u.armor = base.armor + up.bulwark * UPGRADE_FX.armorPerTier;
  u.attackRange = base.attackRange;
  u.attackSpeedBase = base.attackSpeed;
  u.moveSpeedBase = base.moveSpeed * (1 + (up.boots * UPGRADE_FX.movePctPerTier) / 100);
  u.projectileSpeed = base.projectileSpeed;
  u.hpRegen = base.hpRegen;
  u.magicResist = HERO_MAGIC_RESIST + up.bulwark * UPGRADE_FX.magicResistPerTier;
  u.radius = 30;

  return u.maxHp - oldMaxHp;
};

/** Recompute stats after an Armory buy and grant the HP the new max adds. */
export const applyUpgrade = (u: Unit) => {
  const hpDelta = recomputeHeroStats(u);
  u.hp = Math.min(u.maxHp, u.hp + Math.max(0, hpDelta));
};
