import { ENEMY_SPECS, SHIP_RADIUS, UFO_RADIUS } from "../shared/constants.ts";
import type { SharedState } from "../shared/constants.ts";
import type { Contact, Diagnostics, Target } from "../shared/diag.ts";
import type { Terrain } from "../shared/terrain.ts";
import { ORE_SPECS } from "../shared/ore.ts";
import { PATHS, offer } from "../shared/upgrades.ts";
import type { Pilot } from "../state/pilot.ts";

const ENEMY_PRIORITY_RANGE = 520;
const THREAT_RANGE = 480;
const MAX_THREATS = 4;
const MAX_PICKUPS = 2;
const SHOT_RADIUS = 3;
const ORE_SENSE = 400;
const ROCK_SENSE = 500;

interface Body {
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface SenseInput {
  world: SharedState;
  pilot: Pilot;
  terrain: Terrain;
  now: number;
}

const contact = (kind: string, dx: number, dy: number) => ({
  dist: Math.round(Math.hypot(dx, dy)),
  dx: Math.round(dx),
  dy: Math.round(dy),
  kind,
});

const nearest = <T extends Contact>(list: T[], count: number, key: (c: T) => number) =>
  list.toSorted((a, b) => key(a) - key(b)).slice(0, count);

const shootables = (world: SharedState, now: number) => {
  const out: Body[] = [];

  for (const e of world.enemies) {
    if (e.graceUntil <= now) {
      out.push({ ...e, radius: ENEMY_SPECS[e.kind].hitRadius });
    }
  }

  if (world.ufo) {
    out.push({ ...world.ufo, kind: "ufo", radius: UFO_RADIUS, vx: 0, vy: 0 });
  }

  return out;
};

const toTarget = (b: Body, pilot: Pilot) => {
  const dx = b.x - pilot.shipX;
  const dy = b.y - pilot.shipY;
  const { speed } = pilot.weapon;
  const flight = speed > 0 ? Math.hypot(dx, dy) / speed : 0;

  return {
    ...contact(b.kind, dx, dy),
    aimDx: Math.round(dx + b.vx * flight),
    aimDy: Math.round(dy + b.vy * flight),
    radius: Math.round(b.radius),
  };
};

const toThreat = (b: Body, pilot: Pilot) => {
  const dx = b.x - pilot.shipX;
  const dy = b.y - pilot.shipY;
  const dist = Math.hypot(dx, dy) || 1;
  const rvx = b.vx - pilot.shipVX;
  const rvy = b.vy - pilot.shipVY;

  return {
    ...contact(b.kind, dx, dy),
    closing: Math.round(-(rvx * dx + rvy * dy) / dist),
    gap: Math.round(dist - b.radius - SHIP_RADIUS),
  };
};

const byDist = (t: Target) => t.dist;

const pickTarget = (enemies: Body[], rocks: Body[], pilot: Pilot) => {
  const [enemy] = nearest(
    enemies.map((b) => toTarget(b, pilot)),
    1,
    byDist,
  );

  if (enemy && enemy.dist <= ENEMY_PRIORITY_RANGE) {
    return enemy;
  }

  const [rock] = nearest(
    rocks.map((b) => toTarget(b, pilot)),
    1,
    byDist,
  );

  return rock ?? enemy ?? null;
};

const aimError = (target: Target | null, shipAngle: number) => {
  if (!target) {
    return 0;
  }

  const want = Math.atan2(target.aimDy, target.aimDx);
  const err = Math.atan2(Math.sin(want - shipAngle), Math.cos(want - shipAngle));

  return Math.round(Math.abs(err) * (180 / Math.PI));
};

export const senseSurroundings = (
  diag: Diagnostics,
  { world, pilot, now, terrain }: SenseInput,
) => {
  const enemies = shootables(world, now);
  const rocks: Body[] = world.asteroids.map((a) => ({ ...a, kind: "asteroid" }));
  const shots: Body[] = world.enemyShots.map((s) => ({ ...s, kind: "shot", radius: SHOT_RADIUS }));

  const me = { x: pilot.shipX, y: pilot.shipY };
  diag.target = pickTarget(
    enemies.filter((e) => terrain.clear(me, e)),
    rocks.filter((r) => terrain.clear(me, r)),
    pilot,
  );
  diag.aimErrorDeg = aimError(diag.target, pilot.shipAngle);
  diag.threats = nearest(
    [...enemies, ...rocks, ...shots].flatMap((b) => {
      const t = toThreat(b, pilot);

      return t.gap <= THREAT_RANGE ? [t] : [];
    }),
    MAX_THREATS,
    (t) => t.gap,
  );
  diag.pickups = nearest(
    [
      ...world.shards.map((s) =>
        contact(ORE_SPECS.get(s.kind)?.name ?? "ore", s.x - pilot.shipX, s.y - pilot.shipY),
      ),
      ...world.items.map((i) => contact(i.kind, i.x - pilot.shipX, i.y - pilot.shipY)),
      ...terrain
        .looseNear(me.x, me.y, ORE_SENSE)
        .map((o) => contact(ORE_SPECS.get(o.kind)?.name ?? "ore", o.x - me.x, o.y - me.y)),
    ],
    MAX_PICKUPS,
    (c) => c.dist,
  );
  const face = terrain.nearestRock(me.x, me.y, ROCK_SENSE);
  diag.rock = face ? contact("rock", face.x - me.x, face.y - me.y) : null;

  const shop = nearest(
    terrain.shops.map((s) => contact("shop", s.x - me.x, s.y - me.y)),
    1,
    (c) => c.dist,
  );

  diag.shop = shop[0] ?? null;
  diag.docked = terrain.shopAt(me.x, me.y) !== null;
  diag.buyable = PATHS.filter((path) => offer(pilot.tiers, pilot.hold, path) === "ready");
  diag.walls.left = Math.round(pilot.shipX);
  diag.walls.right = Math.round(world.playW - pilot.shipX);
  diag.walls.up = Math.round(pilot.shipY);
  diag.walls.down = Math.round(world.playH - pilot.shipY);
};
