import { GRID } from "../shared/constants.ts";
import { TILE, at, inPen } from "./map.ts";
import type { Field } from "./map.ts";
import type { Team, Unit, World } from "./world.ts";

/** Whether trees and rocks leave a clear line between two points. */
export const clearLine = (field: Field, x0: number, y0: number, x1: number, y1: number) => {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 3);

  for (let i = 1; i < steps; i += 1) {
    const x = Math.floor(x0 + ((x1 - x0) * i) / steps);
    const y = Math.floor(y0 + ((y1 - y0) * i) / steps);
    const tile = x < 0 || y < 0 || x >= GRID || y >= GRID ? TILE.grass : field.tiles[at(x, y)];

    if (tile === TILE.tree || tile === TILE.rock) {
      return false;
    }
  }

  return true;
};

export const sightOf = (world: World, unit: Unit, now: number) => {
  if (unit.puff) {
    return 9;
  }

  if (unit.team === "sheep" && world.isNight(now)) {
    return 9;
  }

  return unit.owner === "" ? 14 : 9;
};

/** Everything that sees for a team: its bodies, its lanterns, its stones. */
export const eyesOf = (world: World, team: Team, now: number) => {
  const eyes: { x: number; y: number; r: number; keen: boolean }[] = [];

  for (const u of world.units.values()) {
    if (u.team === team) {
      eyes.push({ keen: false, r: sightOf(world, u, now), x: u.x, y: u.y });
    }
  }

  if (team === "sheep") {
    for (const p of world.pieces.values()) {
      if (p.kind === "lantern") {
        eyes.push({ keen: true, r: 13, x: p.x + 0.5, y: p.y + 0.5 });
      }
    }
  } else {
    for (const s of world.stones.values()) {
      eyes.push({ keen: true, r: 11, x: s.x, y: s.y });
    }
  }

  return eyes;
};

/** Whether a team can see a unit now. Puffs and anyone in the pen always show. */
export const sees = (
  world: World,
  eyes: ReturnType<typeof eyesOf>,
  team: Team,
  unit: Unit,
  now: number,
) => {
  if (unit.team === team || unit.puff || inPen(unit.x, unit.y)) {
    return true;
  }

  if (unit.team === "sheep" && world.howlUntil > now) {
    return true;
  }

  const cloaked = unit.cloakUntil > now;

  return eyes.some(
    (e) =>
      (e.keen || !cloaked) &&
      Math.hypot(e.x - unit.x, e.y - unit.y) < e.r &&
      clearLine(world.field, e.x, e.y, unit.x, unit.y),
  );
};
