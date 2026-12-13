import { enemyOf } from "../data/config.ts";
import type { StructTier, Team } from "../data/config.ts";
import { UPGRADES } from "../data/siege.ts";
import { BASES } from "../data/map.ts";
import type { LaneId } from "../data/map.ts";
import type { FxEvent, Unit, World } from "../sim/types.ts";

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
    return "Your Guardian is exposed. Regroup at base on return.";
  }

  const affordable = UPGRADES.some(
    (up) => (up.costs[hero.upgrades[up.id]] ?? Infinity) <= hero.gold,
  );

  if (affordable) {
    return "You can afford an Armory upgrade. Press V at base after respawning.";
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

  for (const unit of world.units.values()) {
    const { structure } = unit;

    if (!structure || !isAttackableStructureOf(unit, enemy)) {
      continue;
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

  return target ?? null;
};

const objectiveText = (tier: StructTier, lane: LaneId | "base") => {
  if (tier === "ancient") {
    return "BREAK THE ENEMY GUARDIAN";
  }

  if (tier === "base") {
    return "BREAK EITHER ENEMY BASE TOWER";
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
  const target = findObjectiveTarget(world, enemy, origin);

  if (!target) {
    return null;
  }

  const { structure } = target;

  if (!structure) {
    return null;
  }

  const { tier, lane } = structure;
  const text = objectiveText(tier, lane);

  return { lane, respawnTip: respawnTip(world, player), targetId: target.id, text };
};

const FALLEN_NOUN = {
  ancient: "GUARDIAN",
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
    text += " · GUARDIAN EXPOSED";
  }

  return { priority: PRIORITY[event.tier], text, tone: announcementTone(event.team, localTeam) };
};
