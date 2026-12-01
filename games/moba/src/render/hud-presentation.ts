import { MAX_LEVEL, XP_CURVE, abilityRankCap, enemyOf } from "../data/config.ts";
import type { Team } from "../data/config.ts";
import { HERO_BY_ID, valAt } from "../data/heroes.ts";
import type { AbilityKey, Targeting } from "../data/heroes.ts";
import type { HeroState } from "../sim/types.ts";

const PORTRAIT_CROPS = {
  archer: { height: 160, width: 140, x: 64, y: 29 },
  barrel: { height: 70, width: 50, x: 39, y: 29 },
  pawn: { height: 129, width: 149, x: 52, y: 58 },
  tnt: { height: 68, width: 86, x: 58, y: 67 },
  torch: { height: 155, width: 166, x: 40, y: 63 },
  warrior: { height: 182, width: 197, x: 22, y: 31 },
};

/** Original avatar art; TNT and barrel retain their own tightly fitted sprites. */
export const heroPortrait = (defId: string, team: Team) => {
  const sheet = HERO_BY_ID[defId]?.sheet ?? "warrior";
  const color = team === "radiant" ? "blue" : "red";
  let texture = `portrait-${sheet}-${color}`;

  if (sheet === "tnt" || sheet === "barrel") {
    texture = `u-${sheet}-${color}`;
  } else if (sheet === "torch") {
    texture = "portrait-torch";
  }

  return { crop: PORTRAIT_CROPS[sheet], texture };
};

type Upgrade =
  | { kind: "available" }
  | { kind: "points" }
  | { kind: "level"; level: number }
  | { kind: "max" }
  | { kind: "unavailable" };

/** Reads the same cap as levelAbility; never spends an ability point. */
export const abilityUpgrade: (hero: HeroState, key: AbilityKey) => Upgrade = (hero, key) => {
  const def = HERO_BY_ID[hero.defId]?.abilities[key];

  if (!def) {
    return { kind: "unavailable" };
  }

  const { rank } = hero.abilities[key];

  if (rank >= def.maxRank) {
    return { kind: "max" };
  }

  if (rank >= abilityRankCap(key, hero.level)) {
    for (let level = hero.level + 1; level <= MAX_LEVEL; level += 1) {
      if (abilityRankCap(key, level) > rank) {
        return { kind: "level", level };
      }
    }

    return { kind: "max" };
  }

  return hero.abilityPoints > 0 ? { kind: "available" } : { kind: "points" };
};

const TARGET_COPY = {
  none: "No target needed",
  passive: "Passive",
  point: "Aim at the ground",
  unit: "Target a unit",
} satisfies Record<Targeting, string>;

const unlockText = (rank: number, upgrade: Upgrade) => {
  switch (upgrade.kind) {
    case "level": {
      return `${rank ? "Next rank" : "Unlocks"} at level ${upgrade.level}`;
    }

    case "available": {
      return "Upgrade available · use + on the ability";
    }

    case "max": {
      return "Maximum rank";
    }

    case "points":
    case "unavailable": {
      return "Earn an ability point to upgrade";
    }

    default: {
      const unhandled: never = upgrade;
      throw new Error("unhandled upgrade", { cause: unhandled });
    }
  }
};

export const abilityExplanation = (hero: HeroState, key: AbilityKey) => {
  const def = HERO_BY_ID[hero.defId]?.abilities[key];

  if (!def) {
    return null;
  }

  const { rank } = hero.abilities[key];
  const previewRank = Math.max(1, rank);
  const upgrade = abilityUpgrade(hero, key);
  const unlock = unlockText(rank, upgrade);

  const costs =
    def.targeting === "passive"
      ? "No cast or mana cost"
      : `${valAt(def.manaCost, previewRank)} mana · ${valAt(def.cooldown, previewRank)}s cooldown${
          def.castRange > 0 ? ` · ${def.castRange} range` : ""
        }`;

  return {
    costs,
    description: def.desc,
    name: `${key} · ${def.name}`,
    rank: `${TARGET_COPY[def.targeting]} · ${rank > 0 ? `Rank ${rank}/${def.maxRank}` : "Rank 1 preview"}`,
    unlock,
  };
};

/** XP is cumulative in the sim; the strip shows progress within this level. */
export const experienceProgress = (hero: HeroState) => {
  if (hero.level >= MAX_LEVEL) {
    return { fraction: 1, text: "MAX LEVEL" };
  }

  const start = XP_CURVE[Math.max(0, hero.level - 1)] ?? 0;
  const end = XP_CURVE[hero.level] ?? start;
  const total = Math.max(1, end - start);
  const earned = Math.max(0, Math.min(total, hero.xp - start));

  return { fraction: earned / total, text: `${Math.floor(earned)} / ${total} XP` };
};

/** Kill.team is the credited team, including environmental deaths. */
export const killFeedText = (
  event: { killer: string; victim: string; team: Team },
  localTeam: Team | null,
) => {
  const side = (team: Team) => {
    if (localTeam) {
      return team === localTeam ? "Ally" : "Enemy";
    }

    return team === "radiant" ? "Radiant" : "Dire";
  };

  const victim = `${side(enemyOf(event.team))} ${event.victim}`;

  return event.killer ? `${side(event.team)} ${event.killer} → ${victim}` : `${victim} has fallen`;
};
