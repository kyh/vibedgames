import { enemyOf } from "../data/config.ts";
import type { Team } from "../data/config.ts";
import { HERO_BY_ID, SLOT_LABEL, valAt } from "../data/heroes.ts";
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

const TARGET_COPY = {
  none: "No target needed",
  passive: "Passive",
  point: "Aim at the ground",
  unit: "Target a unit",
} satisfies Record<Targeting, string>;

export const abilityExplanation = (hero: HeroState, key: AbilityKey) => {
  const def = HERO_BY_ID[hero.defId]?.abilities[key];

  if (!def) {
    return null;
  }

  const { rank } = hero.abilities[key];
  const previewRank = Math.max(1, rank);
  const unlock = rank >= def.maxRank ? "Maximum rank" : "Arcana in the Armory raises its rank";
  const range = def.castRange > 0 ? ` · ${def.castRange} range` : "";

  const costs =
    def.targeting === "passive"
      ? "Always on"
      : `${valAt(def.cooldown, previewRank)}s cooldown${range}`;

  return {
    costs,
    description: def.desc,
    name: `${SLOT_LABEL[key]} · ${def.name}`,
    rank: `${TARGET_COPY[def.targeting]} · ${rank > 0 ? `Rank ${rank}/${def.maxRank}` : "Rank 1 preview"}`,
    unlock,
  };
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
