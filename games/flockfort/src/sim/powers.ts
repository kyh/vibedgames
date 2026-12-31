import { ABILITY_SPECS, kitOf } from "../shared/breeds.ts";
import type { Ability } from "../shared/breeds.ts";
import { CHARGE_WIND, CRACK_TIME, GRID, ROOTED } from "../shared/constants.ts";
import { TILE, at } from "./map.ts";
import { eyesOf, sees } from "./sight.ts";
import { halfOf, isPup } from "./world.ts";
import type { Unit, World } from "./world.ts";

interface Aim {
  x: number;
  y: number;
}

const SLAM_WIDE = 3.4;
const CHARGE_PACE = 19;
const RALLY_REACH = 10;
const QUAKE_FAR = 13;
const LITTER = 3;

/** How long a howl shows every sheep, by rank. */
export const HOWLS = [2.5, 3.2, 4] as const;

/** How long a called night lasts, by rank. */
export const NIGHTS = [10, 14] as const;

const by = (list: readonly number[], rank: number) => list[rank - 1] ?? 0;

const flock = (world: World) =>
  [...world.units.values()].filter((u) => u.team === "sheep" && !u.puff);

export const pupsOf = (world: World, unit: Unit) =>
  [...world.units.values()].filter((u) => u.owner === unit.id);

const slam = (world: World, unit: Unit, rank: number, now: number) => {
  world.after(now + 0.26, (then) => {
    for (const p of world.piecesNear(unit.x, unit.y, SLAM_WIDE)) {
      world.damage(p, by([45, 75, 110], rank), unit, then);
      p.crackedUntil = then + CRACK_TIME;
    }

    for (const u of flock(world)) {
      if (Math.hypot(u.x - unit.x, u.y - unit.y) < SLAM_WIDE + 0.8) {
        u.slowUntil = Math.max(u.slowUntil, then + by([1.1, 1.5, 1.9], rank));
      }
    }
  });
};

const inTheWay = (world: World, unit: Unit, x: number, y: number) => {
  const h = halfOf(unit);
  const pieces = new Set<number>();
  const trees: number[] = [];

  for (let cy = Math.floor(y - h); cy <= Math.floor(y + h); cy += 1) {
    for (let cx = Math.floor(x - h); cx <= Math.floor(x + h); cx += 1) {
      const piece = world.pieceAt(cx, cy);

      if (piece) {
        pieces.add(piece.id);
      }

      const ground = world.groundAt(cx, cy);

      if (ground === TILE.tree) {
        trees.push(at(cx, cy));
      } else if (ground !== TILE.grass) {
        return null;
      }
    }
  }

  return { pieces, trees };
};

const charge = (world: World, unit: Unit, rank: number, now: number, aim: Aim) => {
  const a = Math.atan2(aim.y - unit.y, aim.x - unit.x);
  const force = by([126, 190, 280], rank);
  const broken = new Set<number>();
  const felled = new Set<number>();
  const start = { x: unit.x, y: unit.y };
  const go = now + CHARGE_WIND;
  let end = 0;
  unit.face = a;
  unit.dazedUntil = Math.max(unit.dazedUntil, go);

  for (let d = 0.25; d <= by([6, 7.5, 9], rank); d += 0.25) {
    const [x, y] = [start.x + Math.cos(a) * d, start.y + Math.sin(a) * d];
    const met = inTheWay(world, unit, x, y);
    const h = halfOf(unit);
    const { relief } = world.field;

    if (
      !met ||
      world.ringBars(unit, x, y) ||
      x < 1 ||
      y < 1 ||
      x > GRID - 1 ||
      y > GRID - 1 ||
      relief.broken(Math.floor(x - h), Math.floor(y - h), Math.floor(x + h), Math.floor(y + h))
    ) {
      break;
    }

    const due = go + d / CHARGE_PACE;
    let stopped = false;

    for (const id of met.pieces) {
      const piece = world.pieces.get(id);

      if (!piece || broken.has(id)) {
        continue;
      }

      broken.add(id);
      stopped ||= piece.hp > world.forceOn(piece, force, now);
      world.after(due, (then) => {
        if (world.pieces.has(id)) {
          world.damage(piece, force, unit, then);
        }
      });
    }

    if (stopped) {
      break;
    }

    for (const tile of met.trees.filter((t) => !felled.has(t))) {
      felled.add(tile);
      world.after(due, (then) => {
        world.chop(tile, 999, unit.id, then);
      });
    }

    end = d;
  }

  world.after(go, (then) => {
    world.carry(
      unit,
      start.x + Math.cos(a) * end,
      start.y + Math.sin(a) * end,
      then,
      Math.max(0.12, end / CHARGE_PACE),
      false,
    );
  });
};

const rally = (world: World, unit: Unit, rank: number, now: number) => {
  for (const u of world.units.values()) {
    if (u.team === "wolf" && Math.hypot(u.x - unit.x, u.y - unit.y) < RALLY_REACH) {
      u.rallyUntil = now + by([4, 5, 6], rank);
    }
  }
};

const within = (unit: Unit, aim: Aim, far: number) => {
  const d = Math.max(1, Math.hypot(aim.x - unit.x, aim.y - unit.y) / far);

  return { x: unit.x + (aim.x - unit.x) / d, y: unit.y + (aim.y - unit.y) / d };
};

const quake = (world: World, unit: Unit, rank: number, now: number, aim: Aim) => {
  const spot = within(unit, aim, QUAKE_FAR);
  const count = by([7, 10], rank);

  for (let i = 0; i < count; i += 1) {
    const a = i * 2.4;
    const r = Math.sqrt((i + 0.4) / count) * 7.4;
    world.drop(unit, spot.x + Math.cos(a) * r, spot.y + Math.sin(a) * r, now + 0.75 + i * 0.16, {
      hurt: 170,
      wide: 2.6,
    });
  }
};

/** The sheep a bola thrown now would fly at. */
export const bolaMark = (world: World, unit: Unit, rank: number, now: number, aim: Aim) => {
  const eyes = eyesOf(world, "wolf", now);
  const a = Math.atan2(aim.y - unit.y, aim.x - unit.x);
  let best: Unit | null = null;
  let least = by([9, 10.5, 12], rank);

  for (const u of flock(world)) {
    const d = Math.hypot(u.x - unit.x, u.y - unit.y);
    const turn = Math.cos(Math.atan2(u.y - unit.y, u.x - unit.x) - a);

    if (d < least && turn > 0.4 && sees(world, eyes, "wolf", u, now)) {
      best = u;
      least = d;
    }
  }

  return best;
};

const bola = (world: World, unit: Unit, rank: number, now: number, aim: Aim) => {
  const prey = bolaMark(world, unit, rank, now, aim);

  if (!prey) {
    return;
  }

  const from = { x: unit.x, y: unit.y };
  world.after(now + 0.2 + Math.hypot(prey.x - unit.x, prey.y - unit.y) / 22, (then) => {
    const lost = !sees(world, eyesOf(world, "wolf", then), "wolf", prey, then);

    if (!prey.puff && !lost && !world.barrier(from.x, from.y, prey.x, prey.y)) {
      prey.slowUntil = then + by([2, 2.6, 3.2], rank);
      prey.markedUntil = then + 5;
    }
  });
};

const scent = (world: World, unit: Unit, rank: number, now: number) => {
  for (const u of flock(world)) {
    if (Math.hypot(u.x - unit.x, u.y - unit.y) < by([13, 17, 21], rank)) {
      u.markedUntil = now + by([3.5, 4.5, 5.5], rank);
    }
  }
};

const pup = (world: World, unit: Unit, rank: number, now: number) => {
  const [oldest, ...rest] = pupsOf(world, unit);

  if (oldest && rest.length >= LITTER - 1) {
    world.units.delete(oldest.id);
  }

  world.whelp(unit, now + by([13, 15, 17], rank));
};

const howl = (world: World, unit: Unit, rank: number, now: number) => {
  world.howlUntil = now + by(HOWLS, rank);
  unit.dazedUntil = Math.max(unit.dazedUntil, now + ROOTED);

  for (const p of pupsOf(world, unit)) {
    p.rallyUntil = now + by([4, 5, 6], rank);
  }
};

const fetch = (world: World, unit: Unit, rank: number, now: number, aim: Aim) => {
  for (const [i, p] of pupsOf(world, unit).entries()) {
    const a = Math.atan2(aim.y - p.y, aim.x - p.x) + (i % 2 ? 0.18 : -0.18) * i;
    const far = Math.min(by([6.5, 8, 9.5], rank), Math.hypot(aim.x - p.x, aim.y - p.y));

    for (let d = far; d >= 1; d -= 0.25) {
      const [x, y] = [p.x + Math.cos(a) * d, p.y + Math.sin(a) * d];

      if (world.fits(p, x, y) && world.heightAt(x, y) <= world.heightAt(p.x, p.y) + 0.3) {
        p.face = a;
        world.carry(p, x, y, now, 0.18 + d * 0.035);
        break;
      }
    }

    p.rallyUntil = Math.max(p.rallyUntil, now + 2);
  }
};

const hunt = (world: World, unit: Unit, rank: number, now: number) => {
  for (let i = 0; i < by([3, 4], rank); i += 1) {
    world.whelp(unit, now + 11);
  }

  for (const u of world.units.values()) {
    if (u.team === "wolf") {
      u.hasteUntil = Math.max(u.hasteUntil, now + 2.5);
    }
  }
};

const POWERS: Record<
  Ability,
  (world: World, unit: Unit, rank: number, now: number, aim: Aim) => void
> = {
  bola,
  charge,
  cloak: (_, unit, rank, now) => {
    unit.cloakUntil = now + by([5, 7, 9], rank);
  },
  fetch,
  howl,
  hunt,
  nightfall: (world, _, rank, now) => {
    world.nightUntil = now + by(NIGHTS, rank);
  },
  pup,
  quake,
  rally,
  scent,
  slam,
};

/** Why an ability can't be used now, or "" when it can. */
export const unable = (world: World, unit: Unit, slot: number, now: number, aim: Aim) => {
  const ability = kitOf(unit.breed)[slot];
  const rank = unit.ranks[slot] ?? 0;

  if (unit.team !== "wolf" || isPup(unit) || !ability || now < world.huntAt) {
    return "not now";
  }

  if (rank === 0) {
    return "not learnt";
  }

  if (now < (unit.ready[slot] ?? 0)) {
    return "resting";
  }

  if (unit.dazedUntil > now || unit.hop) {
    return "dazed";
  }

  if (ability === "bola" && !bolaMark(world, unit, rank, now, aim)) {
    return "no prey";
  }

  return ability === "fetch" && pupsOf(world, unit).length === 0 ? "no pups" : "";
};

/** Use one of a wolf's four abilities, aimed at a point. */
export const cast = (world: World, unit: Unit, slot: number, now: number, aim: Aim) => {
  const ability = kitOf(unit.breed)[slot];

  if (!ability || unable(world, unit, slot, now, aim) !== "") {
    return false;
  }

  const rank = unit.ranks[slot] ?? 1;
  unit.ready[slot] = now + by(ABILITY_SPECS[ability].rest, rank);

  if (ability !== "cloak" && ability !== "scent") {
    unit.cloakUntil = 0;
  }

  const prey = ability === "bola" ? bolaMark(world, unit, rank, now, aim) : null;
  const { x, y } = prey ?? aim;
  world.events.push({ ability, id: unit.id, rank, type: "cast", x, y });
  POWERS[ability](world, unit, rank, now, { x, y });

  return true;
};
