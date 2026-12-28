import { SHIP_RADIUS } from "../shared/constants.ts";
import type { Vec } from "../shared/constants.ts";
import { rand } from "../shared/rng.ts";
import { SHOP_R } from "../shared/terrain.ts";
import { targetKey } from "../sys/beam.ts";
import type { TargetRef } from "../sys/beam.ts";
import { DEG, rotateToward, wrapAngle } from "../sys/geometry.ts";
import type { Steer } from "../sys/flight.ts";
import type { Arena, Foe } from "./rival-arena.ts";
import { isRival } from "./rival-id.ts";
import { foeOf } from "./rival-mind.ts";
import type { Rival } from "./rival.ts";

const TURN = 7.5;
const DIG_REACH = 165;
const DIG_CLOSE = 70;
const BLOCKED_AHEAD = 46;
const PLAN_MS = 2600;
const PLAN_MOVED = 260;
const WAY_NEAR = 110;
const LOOK_AHEAD = 5;
const STUCK_MS = 900;
const STUCK_PX = 26;
const TOO_CLOSE = 95;
const PASS_GAP_MS = 1500;
const KEEP_MIN = 150;
const KEEP_MAX = 290;
const FIRE_RANGE = 440;
const FIRE_RANGE_PERSON = 290;
const WEAVE = 0.5;
const WEAVE_MS = 210;
const FIRE_CONE = 11 * DEG;
const WOBBLE = 10 * DEG;
const SETTLING = 30 * DEG;
const SETTLE_MS = 1800;
const DODGE_R = 95;

/** What a rival does with its controls this frame. */
export interface Orders {
  steer: Steer;
  fire: boolean;
  lock: TargetRef | null;
}

const me = (r: Rival) => ({ x: r.pilot.shipX, y: r.pilot.shipY }) satisfies Vec;

const bearing = (a: Vec, b: Vec) => Math.atan2(b.y - a.y, b.x - a.x);

const far = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

const rockAhead = (r: Rival, arena: Arena, angle: number, reach: number) => {
  const { x, y } = me(r);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);

  return arena.terrain.trace(
    x + dx * SHIP_RADIUS,
    y + dy * SHIP_RADIUS,
    x + dx * reach,
    y + dy * reach,
  );
};

const plan = (r: Rival, arena: Arena, to: Vec) => {
  const { mind } = r;
  const { now } = arena;
  const moved = mind.wayTo === null || far(mind.wayTo, to) > PLAN_MOVED;
  const stale = moved || now - mind.wayAt > PLAN_MS || mind.way.length === 0;

  if (stale && !arena.routed) {
    arena.routed = true;
    mind.way = arena.ways.route(me(r), to, now);
    mind.wayTo = { ...to };
    mind.wayAt = now;
  }
};

const waypoint = (r: Rival, arena: Arena, to: Vec) => {
  const here = me(r);

  if (far(here, to) < 900 && arena.terrain.clear(here, to)) {
    r.mind.way = [];

    return to;
  }

  plan(r, arena, to);
  const { way } = r.mind;

  while (way.length > 1 && far(way[0] ?? to, here) < WAY_NEAR) {
    way.shift();
  }

  for (let i = Math.min(LOOK_AHEAD, way.length - 1); i > 0; i -= 1) {
    const p = way[i];

    if (p && arena.terrain.clear(here, p)) {
      way.splice(0, i);
      break;
    }
  }

  return way[0] ?? to;
};

const stuck = (r: Rival, now: number) => {
  const { mind } = r;
  const here = me(r);

  if (far(here, mind.stuckFrom) > STUCK_PX) {
    mind.stuckFrom = here;
    mind.stuckAt = now;
  }

  return now - mind.stuckAt > STUCK_MS;
};

const clearOf = (r: Rival, arena: Arena, angle: number) => {
  const here = me(r);
  let dx = Math.cos(angle);
  let dy = Math.sin(angle);
  const rams = r.pilot.skills.has("ram");

  const lean = (o: Vec, size: number) => {
    const dist = far(o, here);
    const room = size + DODGE_R;

    if (dist < room && dist > 1) {
      const push = ((room - dist) / DODGE_R) * 1.4;
      dx += ((here.x - o.x) / dist) * push;
      dy += ((here.y - o.y) / dist) * push;
    }
  };

  for (const a of arena.world.asteroids) {
    lean(a, a.radius);
  }

  if (!rams) {
    for (const e of arena.world.enemies) {
      lean(e, e.kind === "dreadnought" ? 110 : 10);
    }
  }

  return Math.atan2(dy, dx);
};

const flyTo = (r: Rival, arena: Arena, to: Vec, stopWithin = 0) => {
  const here = me(r);
  const next = waypoint(r, arena, to);
  const angle = clearOf(r, arena, bearing(here, next));
  const dist = far(here, to);
  const brake = dist < stopWithin;
  const jammed = stuck(r, arena.now);
  const rock = rockAhead(r, arena, angle, DIG_REACH);
  const wall = rock !== null && (jammed || far(rock, here) < BLOCKED_AHEAD * 2);

  const drift = arena.world.asteroids.some(
    (a) => far(a, here) < 260 && Math.abs(wrapAngle(bearing(here, a) - angle)) < 0.35,
  );

  return {
    fire: !brake && (wall || drift),
    lock: null,
    steer: { aim: true, angle, brake, thrust: brake ? 0 : 1 },
  } satisfies Orders;
};

const HUSH = 0.6;
const HUSH_MS = 5000;

const atWork = (r: Rival, now: number) => {
  const { mind } = r;

  if (now >= mind.shiftUntil) {
    const wary = r.pilot.noise.level > HUSH + (1 - HUSH) * r.nature.nerve;
    const rest = (wary ? HUSH_MS : 600) + rand() * 1900 * (1.3 - r.nature.aim);
    mind.workFrom = now + rest;
    mind.shiftUntil = now + rest + 600 + rand() * 1100;
  }

  return now >= mind.workFrom;
};

const digAt = (r: Rival, arena: Arena, node: Vec) => {
  const here = me(r);
  const dist = far(here, node);
  const angle = bearing(here, node);
  const rock = rockAhead(r, arena, angle, Math.min(dist + 20, DIG_REACH));

  if (dist > DIG_REACH + 60 && !(rock && dist < DIG_REACH * 2)) {
    return flyTo(r, arena, node);
  }

  const gap = rock ? far(rock, here) : dist;
  const close = gap < DIG_CLOSE;

  return {
    fire: rock !== null && atWork(r, arena.now),
    lock: null,
    steer: { aim: true, angle, brake: close, thrust: close ? 0 : Math.min(1, gap / DIG_REACH) },
  } satisfies Orders;
};

const wobbleOf = (r: Rival, now: number, dt: number) => {
  const { mind } = r;

  if (now >= mind.wobbleAt) {
    mind.wobbleAt = now + 180 + rand() * 420;
    const settling = SETTLING * Math.exp((mind.metAt - now) / SETTLE_MS);
    mind.wobbleTo = (rand() * 2 - 1) * (WOBBLE + settling) * (1.15 - r.nature.aim);
  }

  mind.wobble += (mind.wobbleTo - mind.wobble) * (1 - Math.exp(-5 * dt));

  return mind.wobble;
};

const aimAt = (r: Rival, foe: Foe) => {
  const here = me(r);
  const speed = Math.max(300, r.pilot.weapon.speed);
  const flight = Math.min(0.9, far(here, foe) / speed) * (0.5 + r.nature.aim * 0.5);
  const { bendX, bendY } = r.mind;
  const bend = 0.5 * flight * flight * r.nature.aim;

  return bearing(here, {
    x: foe.x + foe.vx * flight + bendX * bend,
    y: foe.y + foe.vy * flight + bendY * bend,
  });
};

const watch = (r: Rival, foe: Foe, dt: number) => {
  const { mind } = r;
  const fresh = mind.seen === null || targetKey(mind.seen.ref) !== targetKey(foe.ref) || dt <= 0;
  const pull = 1 - Math.exp(-6 * dt);

  const towards = (now: number, from: number, was: number) =>
    was + ((now - from) / dt - was) * pull;

  mind.bendX = fresh || !mind.seen ? 0 : towards(foe.vx, mind.seen.vx, mind.bendX);
  mind.bendY = fresh || !mind.seen ? 0 : towards(foe.vy, mind.seen.vy, mind.bendY);
  mind.seen = { ref: foe.ref, vx: foe.vx, vy: foe.vy };
};

const inBurst = (r: Rival, now: number) => {
  const { mind } = r;

  if (now >= mind.burstUntil) {
    const saves = r.pilot.skills.has("charge") && r.pilot.specialBase === null;
    const rest = saves ? 1000 + rand() * 250 : 420 + rand() * 700 * (1.3 - r.nature.nerve);
    mind.burstUntil = now + rest + (saves ? 60 : 600 + rand() * 900);
    mind.reactAt = Math.max(mind.reactAt, now + rest);
  }

  return now >= mind.reactAt;
};

const fight = (r: Rival, arena: Arena, foe: Foe) => {
  const { mind, pilot } = r;
  const { now } = arena;
  const here = me(r);
  const dist = far(here, foe) - foe.r;
  watch(r, foe, arena.dt);

  if (!arena.terrain.clear(here, foe)) {
    return flyTo(r, arena, foe);
  }

  if (now < mind.passUntil) {
    const angle = clearOf(r, arena, mind.passAngle);

    return {
      fire: pilot.skills.has("tail"),
      lock: null,
      steer: { aim: true, angle, brake: false, thrust: 1 },
    } satisfies Orders;
  }

  const rams = pilot.skills.has("ram") && foe.ref.kind === "player";

  if (dist < TOO_CLOSE * (foe.r > 40 ? 2.6 : 1) && !rams && now > mind.passUntil + PASS_GAP_MS) {
    const side = rand() < 0.5 ? -1 : 1;
    mind.passUntil = now + 320 + rand() * 420;
    mind.passAngle = bearing(here, foe) + side * (1.5 + rand() * 0.9);
  }

  const aim = aimAt(r, foe) + wobbleOf(r, now, arena.dt);
  const lined = Math.abs(wrapAngle(aim - pilot.shipAngle)) < FIRE_CONE;
  const thrust = rams || dist > KEEP_MAX ? 1 : Math.max(0, (dist - KEEP_MIN) / KEEP_MAX);

  return {
    fire: lined && dist < reachOf(foe) && inBurst(r, now),
    lock: foe.ref,
    steer: { aim: true, angle: aim, brake: false, thrust },
  } satisfies Orders;
};

const reachOf = (foe: Foe) =>
  foe.ref.kind === "player" && !isRival(foe.ref.id) ? FIRE_RANGE_PERSON : FIRE_RANGE;

const flee = (r: Rival, arena: Arena, to: Vec) => {
  const out = flyTo(r, arena, to, SHOP_R * 0.55);
  const { now } = arena;
  const angle = out.steer.angle + Math.sin(now / WEAVE_MS) * WEAVE;
  const chased = now - r.hull.hurtAt < 2500 && !out.steer.brake;

  return chased && !rockAhead(r, arena, angle, 140)
    ? ({ ...out, steer: { ...out.steer, angle } } satisfies Orders)
    : out;
};

const orders: (r: Rival, arena: Arena) => Orders = (r, arena) => {
  const { goal } = r.mind;

  switch (goal.kind) {
    case "fight": {
      const foe = foeOf(r, arena);

      return foe ? fight(r, arena, foe) : flyTo(r, arena, me(r), 1);
    }

    case "dig": {
      return goal.node ? digAt(r, arena, goal.node) : flyTo(r, arena, goal.field);
    }

    case "grab": {
      return flyTo(r, arena, goal.at);
    }

    case "shop": {
      return flyTo(r, arena, goal.at, SHOP_R * 0.55);
    }

    case "flee": {
      return flee(r, arena, goal.to);
    }

    case "stalk": {
      const st = arena.ships.get(goal.id);

      return flyTo(r, arena, st ?? me(r));
    }

    case "roam": {
      return flyTo(r, arena, goal.to);
    }

    default: {
      return goal satisfies never;
    }
  }
};

/** Work the controls for one frame. It turns no faster than a hand on a
 *  mouse would. */
export const handle = (r: Rival, arena: Arena) => {
  const out = orders(r, arena);
  const turn = TURN * (0.75 + r.nature.aim * 0.5) * arena.dt;
  const angle = rotateToward(r.pilot.shipAngle, out.steer.angle, turn);
  const off = Math.abs(wrapAngle(out.steer.angle - angle));

  return {
    ...out,
    steer: { ...out.steer, angle, thrust: out.steer.thrust * Math.max(0.15, Math.cos(off)) },
  } satisfies Orders;
};
