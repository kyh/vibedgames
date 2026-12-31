import { COVER, inPen } from "./map.ts";
import type { Team, Unit, World } from "./world.ts";

const PEEK = 3;

const EYE = 0.55;

const CANOPY = 0.9;

const hides = (world: World, x: number, y: number, eye: number, far: number) => {
  const ground = world.heightAt(x + 0.5, y + 0.5);
  const cover = world.coverAt(x, y);

  return eye < ground + CANOPY && (cover === COVER.solid || (cover === COVER.leaf && far > PEEK));
};

/**
 * Whether a spot can be seen from another: not up a cliff (an open ramp hides nothing), not through trees or rocks unless you
 * look down on them from a hill, and into or out of the leaves only from close by.
 */
export const clearLine = (world: World, x0: number, y0: number, x1: number, y1: number) => {
  const eye = world.heightAt(x0, y0);
  const [tx, ty] = [Math.floor(x1), Math.floor(y1)];
  const far = Math.hypot(x1 - x0, y1 - y0);

  if (far > PEEK && world.coverAt(tx, ty) === COVER.leaf) {
    return false;
  }

  const steps = Math.ceil(far * 3);
  const [fx, fy] = [Math.floor(x0), Math.floor(y0)];
  let high = world.heightAt(x1, y1);

  for (let i = 1; i < steps; i += 1) {
    const x = Math.floor(x0 + ((x1 - x0) * i) / steps);
    const y = Math.floor(y0 + ((y1 - y0) * i) / steps);
    const between = (x !== tx || y !== ty) && (x !== fx || y !== fy);

    if (between && hides(world, x, y, eye, (far * i) / steps)) {
      return false;
    }

    high = Math.max(high, world.heightAt(x + 0.5, y + 0.5));
  }

  return high <= eye + EYE || !world.field.relief.divides({ x: x0, y: y0 }, { x: x1, y: y1 });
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
      clearLine(world, e.x, e.y, unit.x, unit.y),
  );
};
