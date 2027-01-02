import { PIECES } from "../shared/constants.ts";
import { COVER, inPen } from "./map.ts";
import { isRaised, workOf } from "./piece.ts";
import type { Team, Unit, World } from "./world.ts";

/** Something that sees for a team. */
export interface Eye {
  x: number;
  y: number;
  r: number;
  /** Sees the cloaked. */
  keen: boolean;
  /** Can't see into an oak's shade or a pot's mist from afar. */
  blind: boolean;
  /** How far above the ground it looks from, in levels. */
  lift: number;
}

const SIGHT = { long: 10.5, short: 7.5 };

const PEEK = 3;

const EYE = 0.55;

const CANOPY = 0.9;

const hides = (world: World, x: number, y: number, eye: number) => {
  const ground = world.heightAt(x + 0.5, y + 0.5);

  return eye < ground + CANOPY && world.coverAt(x, y) === COVER.solid;
};

/** Whether a spot is inside a bush too far off to make out who is in it. The bush itself still shows. */
export const inBush = (world: World, { x, y }: Pick<Eye, "x" | "y">, x1: number, y1: number) =>
  Math.hypot(x1 - x, y1 - y) > PEEK && world.coverAt(Math.floor(x1), Math.floor(y1)) === COVER.leaf;

/**
 * Whether a spot can be seen from another: never up onto higher ground (but for a few steps up an open ramp), and not
 * through trees or rocks unless you look down on them from a hill. Bushes are low, so they are seen past.
 */
export const clearLine = (
  world: World,
  { blind, lift, x: x0, y: y0 }: Pick<Eye, "blind" | "lift" | "x" | "y">,
  x1: number,
  y1: number,
) => {
  const eye = world.heightAt(x0, y0) + lift;
  const [tx, ty] = [Math.floor(x1), Math.floor(y1)];
  const far = Math.hypot(x1 - x0, y1 - y0);

  if (far > PEEK && blind && world.shaded(tx, ty)) {
    return false;
  }

  const steps = Math.ceil(far * 3);
  const [fx, fy] = [Math.floor(x0), Math.floor(y0)];
  let high = world.heightAt(x1, y1);

  for (let i = 1; i < steps; i += 1) {
    const x = Math.floor(x0 + ((x1 - x0) * i) / steps);
    const y = Math.floor(y0 + ((y1 - y0) * i) / steps);
    const between = (x !== tx || y !== ty) && (x !== fx || y !== fy);

    if (between && hides(world, x, y, eye)) {
      return false;
    }

    high = Math.max(high, world.heightAt(x + 0.5, y + 0.5));
  }

  if (high <= eye + EYE) {
    return true;
  }

  return far <= PEEK && !world.field.relief.divides({ x: x0, y: y0 }, { x: x1, y: y1 });
};

export const sightOf = (world: World, unit: Unit, now: number) => {
  if (unit.puff || unit.owner !== "" || (unit.team === "sheep" && world.isNight(now))) {
    return SIGHT.short;
  }

  return SIGHT.long;
};

/** Everything that sees for a team: its bodies, its lanterns, its stones. */
export const eyesOf = (world: World, team: Team, now: number) => {
  const eyes: Eye[] = [];
  const blind = team === "wolf";

  for (const u of world.units.values()) {
    if (u.team === team) {
      eyes.push({ blind, keen: false, lift: 0, r: sightOf(world, u, now), x: u.x, y: u.y });
    }
  }

  if (team === "sheep") {
    for (const p of world.pieces.values()) {
      if (workOf(p) === "lantern") {
        const half = isRaised(p) ? PIECES[p.kind].size / 2 : 0.5;
        const lift = isRaised(p) ? 1.2 : 0;
        eyes.push({ blind, keen: true, lift, r: 13, x: p.x + half, y: p.y + half });
      }
    }
  } else {
    for (const s of world.stones.values()) {
      eyes.push({ blind, keen: true, lift: 0, r: 11, x: s.x, y: s.y });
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

  if (unit.team === "sheep" && (world.bared(now) || unit.markedUntil > now)) {
    return true;
  }

  const cloaked = unit.cloakUntil > now;

  return eyes.some(
    (e) =>
      (e.keen || !cloaked) &&
      Math.hypot(e.x - unit.x, e.y - unit.y) < e.r &&
      !inBush(world, e, unit.x, unit.y) &&
      clearLine(world, e, unit.x, unit.y),
  );
};
