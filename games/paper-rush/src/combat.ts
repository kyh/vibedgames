import { blink, chest, direction, distance, eye, visible, wallDistance } from "./motion.ts";
import { heroes } from "./roster.ts";
import type { Actor, Blade, Point, World } from "./roster.ts";

const damage = (
  world: World,
  source: Actor,
  target: Actor,
  amount: number,
  point: Point,
  head = false,
) => {
  if (target.hp <= 0 || target.invulnerable > 0) {
    return;
  }

  const power = source.id === 0 ? 1 : 0.49;

  const loss = Math.min(
    target.hp,
    Math.round(amount * power * (target.shield > 0 ? 0.22 : 1) * (head ? 1.45 : 1)),
  );

  target.hp -= loss;
  target.lastHit = world.elapsed;
  world.events.push({
    actor: source.id,
    amount: loss,
    head,
    point,
    target: target.id,
    type: "hit",
  });

  if (target.hp === 0) {
    target.respawn = 4;
    target.deaths += 1;
    source.kills += 1;
    world.events.push({ actor: source.id, target: target.id, type: "kill" });
  }
};

export const heal = (world: World, source: Actor, target: Actor, amount: number) => {
  const gain = Math.min(heroes[target.hero].hp - target.hp, amount);

  if (target.hp <= 0 || gain <= 0) {
    return;
  }

  target.hp += gain;
  world.events.push({ actor: source.id, amount: gain, target: target.id, type: "heal" });
};

const along = (origin: Point, ray: Point, t: number) => ({
  x: origin.x + ray.x * t,
  y: origin.y + ray.y * t,
  z: origin.z + ray.z * t,
});

const trace = (world: World, a: Actor, origin: Point, ray: Point) => {
  let t = wallDistance(origin, ray, 70, world.court.boxes);
  let victim: Actor | undefined;
  const horizontal = ray.x * ray.x + ray.z * ray.z;

  for (const b of world.actors) {
    if (b.team === a.team || b.hp <= 0) {
      continue;
    }

    const dot = (b.x - origin.x) * ray.x + (b.z - origin.z) * ray.z;
    const center = horizontal < 1e-6 ? b.y + 1 : origin.y + (ray.y * dot) / horizontal;
    const h = Math.max(b.y + 0.26, Math.min(b.y + 1.61, center));
    const depth = dot + (h - origin.y) * ray.y;

    if (depth < 0 || depth > t) {
      continue;
    }

    const assist = a.id === 0 ? 0.12 + Math.min(0.28, depth * 0.011) : 0;
    const p = along(origin, ray, depth);

    if (Math.hypot(p.x - b.x, p.z - b.z, p.y - h) > 0.39 + assist) {
      continue;
    }

    if (!visible(origin, { x: b.x, y: h, z: b.z }, world.court.boxes)) {
      continue;
    }

    victim = b;
    t = depth;
  }

  return { point: along(origin, ray, t), victim };
};

export const reload = (world: World, a: Actor) => {
  const role = heroes[a.hero];

  if (a.reload > 0 || a.ammo === role.ammo) {
    return;
  }

  a.burst = 0;
  a.reload = role.reload;
  world.events.push({ actor: a.id, type: "reload" });
};

export const fire = (world: World, a: Actor) => {
  if (a.fire > 0 || a.reload > 0 || a.ammo <= 0) {
    return;
  }

  const origin = eye(a);
  const role = heroes[a.hero];
  a.ammo -= 1;

  if (a.hero === 5) {
    a.burst = a.burst === 0 ? 2 : a.burst - 1;
  }

  const delay = a.hero === 5 && a.burst === 0 ? 0.25 : role.interval;
  a.fire = delay * (a.id === 0 ? 1 : 1.27);
  const hits = new Map<Actor, { point: Point; damage: number }>();
  const to: Point[] = [];

  for (let i = 0; i < role.pellets; i += 1) {
    const angle = i * 2.4 + world.elapsed * 10;
    const spread = Math.sqrt(i) * (a.hero === 8 ? 0.043 : 0.033);
    const aim = direction(a.yaw + Math.cos(angle) * spread, a.pitch + Math.sin(angle) * spread);
    const { victim, point } = trace(world, a, origin, aim);
    to.push(point);

    if (victim) {
      const result = hits.get(victim) ?? { damage: 0, point };
      result.damage += role.damage;
      hits.set(victim, result);
    }
  }

  world.events.push({ actor: a.id, from: origin, to, type: "shot" });

  for (const [b, result] of hits) {
    const head = role.pellets === 1 && result.point.y > b.y + 1.48;
    damage(world, a, b, result.damage * (a.boost > 0 ? 1.45 : 1), result.point, head);
  }

  if (a.ammo === 0) {
    reload(world, a);
  }
};

const throwBlade = (world: World, a: Actor) => {
  const from = eye(a);
  const ray = direction(a.yaw, a.pitch);
  let target: number | null = null;
  let best = 0.67;

  for (const b of world.actors) {
    if (b.hp <= 0 || b.team === a.team) {
      continue;
    }

    const p = chest(b);
    const dx = p.x - from.x;
    const dy = p.y - from.y;
    const dz = p.z - from.z;
    const d = Math.hypot(dx, dy, dz);

    if (d > 24 || d === 0) {
      continue;
    }

    const affinity = (dx * ray.x + dy * ray.y + dz * ray.z) / d - d * 0.005;

    if (affinity > best && visible(from, p, world.court.boxes)) {
      target = b.id;
      best = affinity;
    }
  }

  world.blades.push({
    ...from,
    age: 0,
    hit: new Set(),
    owner: a.id,
    returning: false,
    target,
    vx: ray.x * 26,
    vy: ray.y * 26,
    vz: ray.z * 26,
  });
};

const follow = (blade: Blade, p: Point, speed: number) => {
  const dx = p.x - blade.x;
  const dy = p.y - blade.y;
  const dz = p.z - blade.z;
  const scale = speed / Math.max(0.01, Math.hypot(dx, dy, dz));
  blade.vx = dx * scale;
  blade.vy = dy * scale;
  blade.vz = dz * scale;
};

const strike = (world: World, blade: Blade, owner: Actor) => {
  for (const b of world.actors) {
    if (b.hp <= 0 || b.team === owner.team || blade.hit.has(b.id)) {
      continue;
    }

    if (distance(b, blade) > 0.87 || blade.y < b.y || blade.y > b.y + 2.1) {
      continue;
    }

    const p = chest(b);

    if (!visible(blade, p, world.court.boxes) || !visible(eye(owner), p, world.court.boxes)) {
      continue;
    }

    blade.hit.add(b.id);

    if (b.id === blade.target) {
      blade.target = null;
    }

    damage(world, owner, b, 48, p);
  }
};

const updateBlade = (world: World, blade: Blade, dt: number) => {
  const owner = world.actors[blade.owner];
  blade.age += dt;

  if (!owner || blade.age > 3) {
    return false;
  }

  const target = blade.target === null ? null : world.actors[blade.target];

  if (blade.returning) {
    const p = eye(owner);

    if (Math.hypot(blade.x - p.x, blade.y - p.y, blade.z - p.z) < 0.7) {
      return false;
    }

    follow(blade, p, 32);
  } else if (target && target.hp > 0) {
    follow(blade, chest(target), 26);
  }

  const next = {
    x: blade.x + blade.vx * dt,
    y: blade.y + blade.vy * dt,
    z: blade.z + blade.vz * dt,
  };

  if (!blade.returning && (blade.age >= 0.95 || !visible(blade, next, world.court.boxes))) {
    blade.returning = true;
    blade.hit.clear();

    return true;
  }

  Object.assign(blade, next);
  strike(world, blade, owner);

  return true;
};

export const moveBlades = (world: World, dt: number) => {
  for (let i = world.blades.length - 1; i >= 0; i -= 1) {
    const blade = world.blades[i];

    if (blade && !updateBlade(world, blade, dt)) {
      world.blades.splice(i, 1);
    }
  }
};

const link = (world: World, a: Actor, from: Point, to: Point) => {
  world.events.push({ actor: a.id, from: chest(from), to: chest(to), type: "link" });
};

const inRange = (world: World, a: Actor, b: Actor, range: number) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= range &&
  visible(chest(a), chest(b), world.court.boxes);

const foes = (world: World, a: Actor, range: number, from = a) =>
  world.actors.filter(
    (b) => a.team !== b.team && b.hp > 0 && b.invulnerable === 0 && inRange(world, from, b, range),
  );

const allies = (world: World, a: Actor, range: number) =>
  world.actors.filter((b) => a.team === b.team && b.hp > 0 && inRange(world, a, b, range));

const dash = (a: Actor, speed: number, duration: number) => {
  a.dash = duration;
  a.vx = -Math.sin(a.yaw) * speed;
  a.vz = -Math.cos(a.yaw) * speed;
};

const refill = (a: Actor) => {
  a.ammo = heroes[a.hero].ammo;
  a.reload = 0;
  a.burst = 0;
};

export const ram = (world: World, a: Actor) => {
  for (const b of foes(world, a, 1.7)) {
    if (a.rammed.has(b.id)) {
      continue;
    }

    a.rammed.add(b.id);
    damage(world, a, b, 75, chest(b));
    const speed = Math.max(1, Math.hypot(a.vx, a.vz));
    b.pushX = (a.vx * 24) / speed;
    b.pushZ = (a.vz * 24) / speed;
    b.vy = 4;
  }
};

export const shift = (world: World, a: Actor) => {
  if (a.shift > 0) {
    return;
  }

  a.shift = heroes[a.hero].shift;
  world.events.push({ actor: a.id, slot: "shift", type: "cast" });

  switch (a.hero) {
    case 0: {
      dash(a, 30, 0.2);
      break;
    }

    case 1: {
      a.shield = 3;
      break;
    }

    case 2: {
      a.vy = 12.6;
      break;
    }

    case 3: {
      const from = { x: a.x, y: a.y, z: a.z };
      blink(a, 7, world.court.boxes);
      link(world, a, from, a);
      break;
    }

    case 4: {
      a.rammed.clear();
      dash(a, 24, 0.3);
      break;
    }

    case 5: {
      for (const b of allies(world, a, 12)) {
        b.haste = 4;
      }

      break;
    }

    case 6: {
      a.vy = 10.5;
      dash(a, -17, 0.3);
      break;
    }

    case 7: {
      a.haste = Math.max(3, a.haste);
      refill(a);
      break;
    }

    case 8: {
      for (const b of foes(world, a, 10)) {
        b.pushX = (a.x - b.x) * 4.2;
        b.pushZ = (a.z - b.z) * 4.2;
        b.vy = 2;
        link(world, a, b, a);
      }

      break;
    }

    case 9: {
      for (const b of allies(world, a, 10)) {
        b.shield = Math.max(2, b.shield);
      }

      break;
    }

    default: {
      break;
    }
  }
};

const slam = (world: World, a: Actor) => {
  for (const b of foes(world, a, 7)) {
    damage(world, a, b, 78, chest(b));
    const scale = 20 / Math.max(0.1, distance(a, b));
    b.pushX = (b.x - a.x) * scale;
    b.pushZ = (b.z - a.z) * scale;
    b.vy = 5;
  }
};

const drain = (world: World, a: Actor) => {
  let sum = 0;

  for (const b of foes(world, a, 8)) {
    const before = b.hp;
    damage(world, a, b, 50, chest(b));
    sum += before - b.hp;
    link(world, a, b, a);
  }

  heal(world, a, a, sum);
};

const refresh = (world: World, a: Actor) => {
  for (const b of world.actors) {
    if (b.hp <= 0 || b.team !== a.team) {
      continue;
    }

    refill(b);
    b.shift = Math.max(0, b.shift - 3);

    if (b !== a) {
      b.ability = Math.max(0, b.ability - 3);
      link(world, a, a, b);
    }
  }
};

const lightning = (world: World, a: Actor) => {
  const struck = new Set<number>();
  let from = a;

  for (const power of [66, 53, 40]) {
    const origin = from;
    const targets = foes(world, a, origin === a ? 14 : 9, origin);

    const next = targets
      .filter((b) => !struck.has(b.id))
      .toSorted((b, c) => distance(origin, b) - distance(origin, c))
      .at(0);

    if (!next) {
      return;
    }

    struck.add(next.id);
    link(world, a, from, next);
    damage(world, a, next, power, chest(next));
    from = next;
  }
};

const missing = (b: Actor) => heroes[b.hero].hp - b.hp;

const restore = (world: World, a: Actor) => {
  const [target] = allies(world, a, 28).toSorted((b, c) => missing(c) - missing(b));

  if (target && missing(target) > 0) {
    heal(world, a, target, 135);

    if (target !== a) {
      link(world, a, a, target);
    }
  }
};

export const ability = (world: World, a: Actor) => {
  if (a.ability > 0) {
    return;
  }

  a.ability = heroes[a.hero].ability;
  world.events.push({ actor: a.id, slot: "ability", type: "cast" });

  switch (a.hero) {
    case 0: {
      throwBlade(world, a);
      break;
    }

    case 1: {
      slam(world, a);
      break;
    }

    case 2: {
      for (const b of allies(world, a, 9)) {
        heal(world, a, b, 105);
      }

      break;
    }

    case 3: {
      drain(world, a);
      break;
    }

    case 4: {
      heal(world, a, a, 120);
      break;
    }

    case 5: {
      refresh(world, a);
      break;
    }

    case 6: {
      a.boost = 4;
      break;
    }

    case 7: {
      lightning(world, a);
      break;
    }

    case 8: {
      for (const b of foes(world, a, 8)) {
        b.slow = 3;
        damage(world, a, b, 65, chest(b));
      }

      break;
    }

    case 9: {
      restore(world, a);
      break;
    }

    default: {
      break;
    }
  }
};
