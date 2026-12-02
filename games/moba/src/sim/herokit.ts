import { HERO_MAGIC_RESIST } from "../data/config.ts";
import { HERO_BY_ID, heroStatAt } from "../data/heroes.ts";
import type { HeroStats } from "../data/heroes.ts";
import { ITEM_BY_ID } from "../data/items.ts";
import { UPGRADE_FX } from "../data/siege.ts";
import type { Unit } from "./types.ts";

const sumItems = (itemIds: string[]) => {
  const acc = {
    armor: 0,
    attackSpeed: 0,
    damage: 0,
    hp: 0,
    hpRegen: 0,
    lifesteal: 0,
    moveSpeed: 0,
    mp: 0,
    mpRegen: 0,
    spellAmp: 0,
  };

  for (const id of itemIds) {
    const it = ITEM_BY_ID[id];

    if (!it) {
      continue;
    }

    const s = it.stats;
    acc.damage += s.damage ?? 0;
    acc.hp += s.hp ?? 0;
    acc.mp += s.mp ?? 0;
    acc.armor += s.armor ?? 0;
    acc.moveSpeed += s.moveSpeed ?? 0;
    acc.hpRegen += s.hpRegen ?? 0;
    acc.mpRegen += s.mpRegen ?? 0;
    acc.attackSpeed += s.attackSpeed ?? 0;
    acc.spellAmp += s.spellAmpPct ?? 0;
    acc.lifesteal += s.lifestealPct ?? 0;
  }

  return acc;
};

/** Recompute the unit's combat fields from def+level+items. Returns max deltas. */
export const recomputeHeroStats = (u: Unit) => {
  const h = u.hero;

  if (!h) {
    return { hpDelta: 0, mpDelta: 0 };
  }

  const def = HERO_BY_ID[h.defId];

  if (!def) {
    return { hpDelta: 0, mpDelta: 0 };
  }

  const lvl = h.level;
  const st = (s: keyof HeroStats) => heroStatAt(def, s, lvl);
  const items = sumItems(h.items);

  const oldMaxHp = u.maxHp || st("hp");
  const oldMaxMp = u.maxMp || st("mp");

  const up = h.upgrades;

  u.maxHp = st("hp") + items.hp + up.vitality * UPGRADE_FX.hpPerTier;
  u.maxMp = st("mp") + items.mp;
  u.baseDamage = st("damage") + items.damage;
  u.armor = st("armor") + items.armor + up.bulwark * UPGRADE_FX.armorPerTier;
  u.attackRange = def.base.attackRange;
  u.attackSpeedBase = st("attackSpeed") * (1 + items.attackSpeed / 100);
  u.moveSpeedBase =
    (st("moveSpeed") + items.moveSpeed) * (1 + (up.boots * UPGRADE_FX.movePctPerTier) / 100);
  u.projectileSpeed = def.base.projectileSpeed;
  u.hpRegen = st("hpRegen") + items.hpRegen;
  u.mpRegen = st("mpRegen") + items.mpRegen;
  u.magicResist = HERO_MAGIC_RESIST;
  u.bonusSpellAmp = items.spellAmp / 100;
  u.bonusLifesteal = items.lifesteal / 100;
  u.radius = 30;

  const hpDelta = u.maxHp - oldMaxHp;
  const mpDelta = u.maxMp - oldMaxMp;

  return { hpDelta, mpDelta };
};

export const applyHeroLevel = (u: Unit) => {
  const { hpDelta, mpDelta } = recomputeHeroStats(u);

  if (u.alive) {
    u.hp = Math.min(u.maxHp, u.hp + Math.max(0, hpDelta));
    u.mp = Math.min(u.maxMp, u.mp + Math.max(0, mpDelta));
  }
};

/** Recompute stats after `h.items` changed and grant the HP/MP the new maxes add. */
export const applyItemPurchase = (u: Unit) => {
  if (!u.hero) {
    return;
  }

  const { hpDelta, mpDelta } = recomputeHeroStats(u);
  u.hp = Math.min(u.maxHp, u.hp + Math.max(0, hpDelta));
  u.mp = Math.min(u.maxMp, u.mp + Math.max(0, mpDelta));
};
