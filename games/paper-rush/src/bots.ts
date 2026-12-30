import type { Box, Court } from "./map.ts";
import { BASE_Z } from "./map.ts";
import { RADIUS, chest, clearPath, distance, eye, visible } from "./motion.ts";
import type { Spot } from "./motion.ts";
import { base, heroes } from "./roster.ts";
import type { Actor, Input, World } from "./roster.ts";

interface Corner extends Spot {
  costs: Map<Corner, number>;
}

const buildRoutes = (boxes: Box[]) => {
  const nodes: Corner[] = [];
  const margin = RADIUS + 0.35;

  for (const box of boxes) {
    for (const x of [box.minX - margin, box.maxX + margin]) {
      for (const z of [box.minZ - margin, box.maxZ + margin]) {
        const p = { x, z };

        if (clearPath(p, p, boxes)) {
          nodes.push({ ...p, costs: new Map() });
        }
      }
    }
  }

  for (const a of nodes) {
    for (const b of nodes) {
      if (clearPath(a, b, boxes)) {
        a.costs.set(b, distance(a, b));
      }
    }
  }

  for (const via of nodes) {
    for (const a of nodes) {
      const first = a.costs.get(via);

      if (first === undefined) {
        continue;
      }

      for (const [b, second] of via.costs) {
        const sum = first + second;

        if (sum < (a.costs.get(b) ?? Infinity)) {
          a.costs.set(b, sum);
        }
      }
    }
  }

  return nodes;
};

const routes = new WeakMap<Court, Corner[]>();

const nearest = (a: Spot, corners: Corner[]) => {
  let best: Spot = a;
  let min = Infinity;

  for (const p of corners) {
    const d = distance(a, p);

    if (d < min) {
      min = d;
      best = p;
    }
  }

  return best;
};

const waypoint = (court: Court, start: Spot, goal: Spot) => {
  const { boxes } = court;
  const margin = RADIUS - 1e-5;

  if (clearPath(start, goal, boxes, margin)) {
    return { x: goal.x, z: goal.z };
  }

  let corners = routes.get(court);

  if (!corners) {
    corners = buildRoutes(boxes);
    routes.set(court, corners);
  }

  const end = clearPath(goal, goal, boxes, margin) ? goal : nearest(goal, corners);
  const exits = corners.filter((n) => clearPath(end, n, boxes, margin));
  let best: Spot | undefined;
  let cost = Infinity;

  for (const entry of corners) {
    if (!clearPath(start, entry, boxes, margin)) {
      continue;
    }

    const approach = distance(entry, start);

    for (const exit of exits) {
      const candidate = approach + (entry.costs.get(exit) ?? Infinity) + distance(exit, end);

      if (
        candidate < cost - 0.01 ||
        (best && candidate < cost + 0.01 && approach > distance(start, best))
      ) {
        best = entry;
        cost = candidate;
      }
    }
  }

  return best ?? nearest(start, corners);
};

const enemy = (world: World, a: Actor) => {
  let best: Actor | undefined;
  let cost = Infinity;

  for (const b of world.actors) {
    if (a.team === b.team || b.hp <= 0) {
      continue;
    }

    const d = distance(a, b);

    if (d > (a.hero === 6 ? 34 : 23)) {
      continue;
    }

    const value = d + (b.invulnerable > 0 ? 8 : 0) - (world.flags[a.team].carrier === b.id ? 9 : 0);

    if (value < cost && visible(eye(a), chest(b), world.court.boxes)) {
      best = b;
      cost = value;
    }
  }

  return best;
};

const defending = (world: World, a: Actor, home: Spot, sign: number) => {
  const [player] = world.actors;

  const covered =
    a.id === 1 &&
    player !== undefined &&
    player.hp > 0 &&
    distance(home, player) < 11 &&
    world.elapsed > 6;

  const assigned = a.id === 1 || a.id === 4;

  return assigned && world.remaining > 0 && !covered && a.z * sign > 0;
};

const goalFor = (world: World, a: Actor, side: number) => {
  const friendly = world.flags[a.team];
  const hostile = world.flags[a.team === 0 ? 1 : 0];
  const home = base(a.team);
  const sign = a.team === 0 ? 1 : -1;

  if (hostile.carrier === a.id) {
    return home;
  }

  const guard = defending(world, a, home, sign);

  if (
    !friendly.home &&
    (guard || hostile.carrier !== null || a.id === 5 || distance(a, friendly) < 11)
  ) {
    return friendly;
  }

  if (a.hp < heroes[a.hero].hp * 0.45) {
    const pack = world.packs.find((p) => p.cooldown <= 0 && distance(a, p) < 7);

    if (pack) {
      return pack;
    }
  }

  if (guard) {
    const threat = world.actors.find(
      (b) => b.hp > 0 && b.team !== a.team && distance(b, home) < 15,
    );

    if (threat) {
      if (distance(threat, a) < 3.5 && visible(eye(a), chest(threat), world.court.boxes)) {
        return { x: a.x, z: a.z };
      }

      return threat;
    }

    return { x: Math.sin(world.elapsed * 0.59) * 4, z: sign * (BASE_Z - 6) };
  }

  if (hostile.carrier !== null) {
    return { x: hostile.x + side * 2, z: hostile.z + sign * 2.5 };
  }

  if (!hostile.home) {
    return hostile;
  }

  if (a.z * sign > 4 && side !== 0) {
    return { x: side * world.court.flank, z: 0 };
  }

  return hostile;
};

const turn = (change: number, dt: number) =>
  Math.max(-6 * dt, Math.min(6 * dt, Math.atan2(Math.sin(change), Math.cos(change))));

const hurtAlly = (world: World, a: Actor, radius: number) =>
  world.actors.some(
    (b) =>
      b.team === a.team &&
      b.hp > 0 &&
      heroes[b.hero].hp - b.hp >= 75 &&
      distance(a, b) < radius &&
      visible(chest(a), chest(b), world.court.boxes),
  );

const needsRefill = (world: World, a: Actor) =>
  world.actors.some(
    (b) => b.team === a.team && b.hp > 0 && (b.ammo < heroes[b.hero].ammo * 0.3 || b.ability > 5),
  );

const utility = (world: World, a: Actor, engaged: boolean, range: number) => {
  if (a.ability > 0) {
    return false;
  }

  switch (a.hero) {
    case 0: {
      return engaged && range < 18;
    }

    case 1: {
      return engaged && range < 6.7;
    }

    case 2: {
      return hurtAlly(world, a, 9);
    }

    case 3:
    case 8: {
      return engaged && range < 7.9;
    }

    case 4: {
      return a.hp < 190;
    }

    case 5: {
      return needsRefill(world, a);
    }

    case 6: {
      return engaged && a.ammo >= 2;
    }

    case 7: {
      return engaged && range < 14;
    }

    case 9: {
      return hurtAlly(world, a, 28);
    }

    default: {
      return false;
    }
  }
};

const mobility = (a: Actor, open: boolean, engaged: boolean, range: number) => {
  if (a.shift > 0) {
    return false;
  }

  switch (a.hero) {
    case 0:
    case 3: {
      return open;
    }

    case 1: {
      return engaged && range < 13;
    }

    case 2: {
      return engaged && a.hp < 145 && a.grounded;
    }

    case 4: {
      return open || (engaged && range < 7);
    }

    case 5: {
      return true;
    }

    case 6: {
      return engaged && range < 6;
    }

    case 7: {
      return open || a.ammo < 6;
    }

    case 8: {
      return engaged && range < 10;
    }

    case 9: {
      return engaged;
    }

    default: {
      return false;
    }
  }
};

export class Brain {
  private nextPlan = 0;
  private nextAim = 0;
  private side = 0;
  private aimError = 0;
  private reactAt = 0;
  private lastTarget = -1;
  private goal: Spot = { x: 0, z: 0 };
  private next: Spot = { x: 0, z: 0 };
  private last: Spot = { x: 0, z: 0 };
  private stalled = 0;

  reset(world: World, a: Actor) {
    this.nextPlan = 0;
    this.lastTarget = -1;
    this.side = 0;

    if (a.id === 5 || world.random() < 0.45) {
      this.side = world.random() < 0.5 ? -1 : 1;
    }

    this.stalled = 0;
  }

  private plan(world: World, a: Actor) {
    if (world.elapsed < this.nextPlan && distance(a, this.next) > 0.45) {
      return;
    }

    if (world.elapsed < this.nextPlan && distance(a, this.goal) < 0.6) {
      return;
    }

    this.goal = goalFor(world, a, this.side);
    this.next = waypoint(world.court, a, this.goal);
    this.stalled =
      distance(a, this.last) < 0.18 && distance(a, this.goal) > 1 ? this.stalled + 1 : 0;
    this.last = { x: a.x, z: a.z };
    this.nextPlan = world.elapsed + 0.24;
  }

  input(world: World, a: Actor, dt: number) {
    this.plan(world, a);
    const foe = enemy(world, a);

    if ((foe?.id ?? -1) !== this.lastTarget) {
      this.reactAt = world.elapsed + 0.25 + world.random() * 0.25;
      this.lastTarget = foe?.id ?? -1;
    }

    if (world.elapsed >= this.nextAim) {
      this.nextAim = world.elapsed + 0.17;
      this.aimError = (world.random() - 0.5) * (a.hero === 6 ? 0.11 : 0.16);
    }

    const target = foe ?? this.next;
    const range = distance(a, target);
    const aim = Math.atan2(a.x - target.x, a.z - target.z) + (foe ? this.aimError : 0);
    const yaw = a.yaw + turn(aim - a.yaw, dt);
    const elevation = foe ? Math.atan2(foe.y - a.y - 0.42, range) : 0;
    const pitch = a.pitch + turn(elevation - a.pitch, dt);

    const engaged =
      foe !== undefined && world.elapsed >= this.reactAt && Math.cos(yaw - aim) > 0.99;

    const d = distance(a, this.next);
    const dx = (this.next.x - a.x) / Math.max(1, d);
    const dz = (this.next.z - a.z) / Math.max(1, d);
    const forward = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);

    return {
      ability: utility(world, a, engaged, range),
      fire: engaged,
      forward,
      jump: this.stalled >= 2 && a.grounded,
      pitch,
      reload: !foe && a.ammo < heroes[a.hero].ammo * 0.4,
      right,
      shift: mobility(a, d > 7 && forward > 0.997, engaged, range),
      yaw,
    } satisfies Input;
  }
}
