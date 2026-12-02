import { enemyOf } from "../data/config.ts";
import type { StructTier, Team } from "../data/config.ts";
import type { AbilityKey } from "../data/heroes.ts";
import { ITEMS, MAX_ITEMS } from "../data/items.ts";
import { BASES } from "../data/map.ts";
import type { LaneId } from "../data/map.ts";
import type { FxEvent, Unit, World } from "../sim/types.ts";
import { abilityUpgrade } from "./hud-presentation.ts";

export interface ObjectiveGuidance {
  targetId: string;
  lane: LaneId | "base";
  text: string;
  respawnTip: string | null;
}

export interface StructureAnnouncement {
  text: string;
  tone: "good" | "bad" | "neutral";
  priority: "objective" | "major" | "ending";
}

const TIER_DEPTH = { ancient: 3, base: 2, t1: 0, t2: 1 } satisfies Record<StructTier, number>;
const ABILITY_KEYS: AbilityKey[] = ["Q", "W", "E", "R"];

const exposed = (world: World, team: Team, tier: StructTier, lane?: LaneId) => {
  for (const unit of world.units.values()) {
    const { structure } = unit;

    if (
      unit.kind === "structure" &&
      unit.team === team &&
      unit.alive &&
      structure?.attackable === true &&
      structure.tier === tier &&
      (lane === undefined || structure.lane === lane)
    ) {
      return true;
    }
  }

  return false;
};

const respawnTip = (world: World, player: Unit) => {
  const { hero } = player;

  if (player.alive || !hero || hero.respawnAt <= 0) {
    return null;
  }

  if (exposed(world, player.team, "ancient")) {
    return "Your Ancient is exposed. Regroup at base on return.";
  }

  const upgrade = ABILITY_KEYS.find((key) => abilityUpgrade(hero, key).kind === "available");

  if (upgrade) {
    return `Unspent skill point: upgrade ${upgrade} before returning to lane.`;
  }

  if (
    hero.items.length < MAX_ITEMS &&
    ITEMS.some((item) => item.cost <= hero.gold && !hero.items.includes(item.id))
  ) {
    return "You can afford an item. Visit the base shop after respawning.";
  }

  return "Return with your creeps. Tower damage ramps on the same target.";
};

const isAttackableStructureOf = (unit: Unit, team: Team) =>
  unit.kind === "structure" &&
  unit.team === team &&
  unit.neutral !== true &&
  unit.alive &&
  Boolean(unit.structure?.attackable);

const findObjectiveTarget = (world: World, enemy: Team, origin: { x: number; y: number }) => {
  let target: Unit | undefined;
  let depth = -1;
  let distance = Infinity;
  let baseTowers = 0;

  for (const unit of world.units.values()) {
    const { structure } = unit;

    if (!structure || !isAttackableStructureOf(unit, enemy)) {
      continue;
    }

    if (structure.tier === "base") {
      baseTowers += 1;
    }

    const candidateDepth = TIER_DEPTH[structure.tier];
    const candidateDistance = (unit.x - origin.x) ** 2 + (unit.y - origin.y) ** 2;

    if (
      candidateDepth > depth ||
      (candidateDepth === depth &&
        (candidateDistance < distance ||
          (candidateDistance === distance && (!target || unit.id < target.id))))
    ) {
      target = unit;
      depth = candidateDepth;
      distance = candidateDistance;
    }
  }

  return target ? { baseTowers, target } : null;
};

const objectiveText = (
  tier: StructTier,
  lane: LaneId | "base",
  baseTowers: number,
  siege: boolean,
) => {
  if (tier === "ancient") {
    return siege ? "BREAK THE ENEMY GUARDIAN" : "FINISH THE ENEMY ANCIENT";
  }

  if (tier === "base") {
    return baseTowers === 1 ? "BREAK THE LAST ENEMY BASE TOWER" : "PUSH THE ENEMY BASE TOWERS";
  }

  return `PUSH ${lane.toUpperCase()} · ${tier === "t1" ? "OUTER" : "INNER"} TOWER`;
};

/** Follow the sim's attackable flags; a lane breach can expose both base towers. */
export const objectiveGuidance = (world: World, player: Unit | undefined) => {
  if (world.phase !== "playing" || !player?.hero || player.neutral === true) {
    return null;
  }

  const enemy = enemyOf(player.team);
  const origin = player.alive ? player : BASES[player.team].heroSpawn;
  const found = findObjectiveTarget(world, enemy, origin);

  if (!found) {
    return null;
  }

  const { target, baseTowers } = found;
  const { structure } = target;

  if (!structure) {
    return null;
  }

  const { tier, lane } = structure;
  const text = objectiveText(tier, lane, baseTowers, world.mode === "siege");

  return { lane, respawnTip: respawnTip(world, player), targetId: target.id, text };
};

const FALLEN_NOUN = {
  ancient: "ANCIENT",
  base: "BASE TOWER",
  t1: "TOWER",
  t2: "TOWER",
} satisfies Record<StructTier, string>;

const PRIORITY = {
  ancient: "ending",
  base: "major",
  t1: "objective",
  t2: "major",
} satisfies Record<StructTier, StructureAnnouncement["priority"]>;

const ownerLabel = (team: Team, localTeam: Team | null) => {
  if (!localTeam) {
    return team.toUpperCase();
  }

  return team === localTeam ? "YOUR" : "ENEMY";
};

const announcementTone: (team: Team, localTeam: Team | null) => StructureAnnouncement["tone"] = (
  team,
  localTeam,
) => {
  if (!localTeam) {
    return "neutral";
  }

  return team === localTeam ? "bad" : "good";
};

/** Structure events carry coordinates, while retained rubble supplies the lane. */
export const structureAnnouncement: (
  world: World,
  event: Extract<FxEvent, { t: "structureDown" }>,
  localTeam: Team | null,
) => StructureAnnouncement = (world, event, localTeam) => {
  const owner = ownerLabel(event.team, localTeam);

  const fallen = [...world.units.values()].find(
    (unit) =>
      unit.kind === "structure" &&
      unit.team === event.team &&
      unit.structure?.tier === event.tier &&
      unit.x === event.x &&
      unit.y === event.y,
  );

  const lane = fallen?.structure?.lane;
  let text = `${owner} ${FALLEN_NOUN[event.tier]} HAS FALLEN`;

  if (event.tier !== "ancient" && lane && lane !== "base") {
    const position = `${owner} ${lane.toUpperCase()}`;

    if (event.tier === "t1") {
      text = `${position} OUTER TOWER DOWN`;

      if (exposed(world, event.team, "t2", lane)) {
        text += " · INNER TOWER EXPOSED";
      }
    } else if (event.tier === "t2") {
      text = `${position} LANE OPEN`;

      if (exposed(world, event.team, "base")) {
        text += " · BASE TOWERS EXPOSED";
      }
    }
  } else if (event.tier === "base" && exposed(world, event.team, "ancient")) {
    text += " · ANCIENT EXPOSED";
  }

  return { priority: PRIORITY[event.tier], text, tone: announcementTone(event.team, localTeam) };
};
