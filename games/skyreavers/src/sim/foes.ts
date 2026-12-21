import * as THREE from "three";

import {
  TAU,
  UP,
  V,
  bearing,
  clamp,
  damp,
  forward,
  incline,
  leadPoint,
  mix,
  mod,
  nearest,
  segmentDistanceSq,
  smooth,
} from "../core/math.ts";
import { CLIFFS, closestCover, hullSpace, surfaceContact } from "./arena.ts";
import type { Hull } from "./arena.ts";
import { ACE, BOMBER, RAMMER, roleAt } from "./planes.ts";
import type { Level } from "./planes.ts";
import type { FoeKind, FoeView } from "./types.ts";

/** A plane the foes can hunt: a pilot as the host draws plan. */
export interface Prey {
  id: string;
  p: THREE.Vector3;
  v: THREE.Vector3;
  f: THREE.Vector3;
  r: THREE.Vector3;
  speed: number;
  alive: boolean;
}

export type Foe = FoeView & {
  index: number;
  cool: number;
  wind: number;
  aimAt: THREE.Vector3 | null;
  speed: number;
  side: number;
  escape: number;
  pass: number;
  grace: number;
  run: number;
  charge: number;
  circle: number;
  roll: number;
  peel: number;
  breakSide: number;
  climb: number;
  mode: string;
  order: string;
  lane: number;
  protect: string | null;
  flareAt: number;
  flare: number;
  vector: THREE.Vector3;
  impact: number;
  brokeOff: boolean;
  home: number;
  slot: number;
  tow: string | null;
  towLeft: number;
  prey: string | null;
  deadAt: number;
  killer: string;
  sought: number;
  prev: { p: THREE.Vector3; yaw: number; pitch: number; bank: number };
};

export interface FoeShot {
  p: THREE.Vector3;
  v: THREE.Vector3;
  damage: number;
  flak: boolean;
  cause: string;
}

export interface FoeWorld {
  foes: Foe[];
  prey: Prey[];
  clock: number;
  stageAge: number;
  level: Level;
  levelIndex: number;
  hull: Hull | null;
  fire: (e: Foe, shots: FoeShot[], at: THREE.Vector3) => void;
  quiet: boolean;
}

let uid = 0;

const blank = (kind: FoeKind, p: THREE.Vector3, hp: number, r: number, objective: boolean) => {
  uid += 1;

  const e: Foe = {
    aimAt: null,
    bank: 0,
    breakSide: 1,
    brokeOff: false,
    charge: 0,
    circle: 0,
    climb: 1,
    cool: 0.81 + (uid % 5) * 0.621,
    deadAt: 0,
    dist: 0,
    dot: 0,
    escape: 0,
    evade: 0,
    flare: 0,
    flareAt: 0,
    grace: 0,
    hidden: false,
    home: p.y,
    hp,
    hurt: 0,
    id: `${kind[0] ?? "f"}${uid.toString(36)}`,
    impact: 0,
    index: uid,
    killer: "",
    kind,
    lane: 1,
    leader: false,
    max: hp,
    mode: "join",
    objective,
    order: "attack",
    p: p.clone(),
    pass: 0,
    peel: 0,
    pitch: 0,
    prev: { bank: 0, p: p.clone(), pitch: 0, yaw: 0 },
    prey: null,
    protect: null,
    r,
    ram: false,
    role: 0,
    roll: 0,
    run: 0,
    side: 1,
    slot: 0,
    sought: 0,
    speed: 0,
    stun: 0,
    tow: null,
    towLeft: 0,
    v: V(),
    vector: V(),
    wind: 0,
    yaw: 0,
  };

  return e;
};

export const spawnMine = (p: THREE.Vector3) => blank("mine", p, 14, 5.724, false);

export const spawnTurret = (p: THREE.Vector3, hp: number) => blank("turret", p, hp, 14.581, true);

export const spawnEngine = (p: THREE.Vector3, hp: number, slot: number) => {
  const e = blank("engine", p, hp, 13.2, true);
  e.slot = slot;
  e.cool = 1.639 + slot * 0.731;

  return e;
};

export const spawnCore = (p: THREE.Vector3, hp: number) => {
  const e = blank("core", p, hp, 16.4, true);
  e.cool = 1.3;

  return e;
};

export const spawnFighter = (
  i: number,
  at: THREE.Vector3,
  role: number,
  objective: boolean,
  heading: number,
  level: Level,
  hpScale: number,
) => {
  const ai = roleAt(role);

  const e = blank(
    "fighter",
    at,
    Math.round(ai.hp * (objective ? 1 : 0.84) * level.armor * hpScale),
    ai.r,
    objective,
  );

  e.role = role;
  e.yaw = heading;
  e.speed = ai.speed * 0.78;
  e.side = i % 2 ? -1 : 1;
  e.escape = objective && i < 2 ? 0.774 + 0.26 * i : 0.42;
  e.grace = 1.24 + i * 0.28;
  e.cool = (1.57 + i * 0.22) * level.reload;
  e.v.copy(forward(heading, 0)).multiplyScalar(e.speed);
  e.prev.yaw = heading;

  return e;
};

const clearRun = (e: Foe, delay: number) => {
  e.charge = 0;
  e.run = 0;
  e.wind = 0;
  e.aimAt = null;
  e.escape = delay;
  e.side *= -1;
  e.cool = Math.max(e.cool, 1.03);
};

const preyOf = (e: Foe, w: FoeWorld) => {
  const alive = w.prey.filter((q) => q.alive);
  const current = alive.find((q) => q.id === e.prey);
  let best: Prey | null = current ?? null;
  let bestD = current ? current.p.distanceTo(e.p) * 0.7 : Number.POSITIVE_INFINITY;

  for (const q of alive) {
    const d = q.p.distanceTo(e.p);

    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }

  e.prey = best?.id ?? null;

  return best;
};

const breakLock = (e: Foe, w: FoeWorld, ace: boolean) => {
  if (e.sought <= w.clock) {
    return false;
  }

  if ((ace || e.leader) && w.levelIndex > 0 && w.clock >= e.flareAt) {
    e.flareAt = w.clock + (w.levelIndex === 2 ? 6.5 : 9);
    e.flare = w.clock;
  }

  return true;
};

const wingGoal = (e: Foe, goal: THREE.Vector3, p: Prey, w: FoeWorld, side: number) => {
  const q = e.protect === null ? undefined : w.foes.find((f) => f.id === e.protect && f.hp > 0);

  if (e.order === "cover" && q) {
    goal
      .copy(p.p)
      .lerp(q.p, 0.28)
      .addScaledVector(p.v, 0.66)
      .addScaledVector(p.r, side * 41);
    goal.y = clamp(p.p.y + side * 32, 28, 196);

    return "screen";
  }

  if (e.order === "pincer") {
    goal.addScaledVector(p.r, e.lane * 143).addScaledVector(p.f, -73);
    goal.y = clamp(p.p.y + e.lane * 48, 25, 190);

    return "pincer";
  }

  goal.addScaledVector(p.f, -105).addScaledVector(p.r, side * 53);

  return "flank";
};

const deflect = (e: Foe, n: THREE.Vector3, push: number) => {
  e.p.addScaledVector(n, push + 1.2);
  const away = e.v.clone().normalize();
  away.addScaledVector(n, Math.max(0.42, 0.54 - 1.41 * away.dot(n))).normalize();
  e.yaw = bearing(away);
  e.pitch = clamp(incline(away), -0.97, 0.97);
  e.speed *= 0.71;
  clearRun(e, 1.37);
  e.v.copy(forward(e.yaw, e.pitch)).multiplyScalar(e.speed);
};

/** Wound a foe on the host. Returns true on the killing blow. */
export const damageFoe = (e: Foe, hit: number, by: string, clock: number) => {
  if (e.hp <= 0) {
    return false;
  }

  e.hp = Math.max(0, e.hp - hit);
  e.hurt = 0.135;

  if (e.hp > 0) {
    return false;
  }

  e.killer = by;
  e.deadAt = clock;

  return true;
};

interface Sense {
  ace: boolean;
  big: boolean;
  ram: boolean;
  dif: THREE.Vector3;
  dist: number;
  ahead: number;
  sideways: number;
  f: THREE.Vector3;
  to: THREE.Vector3;
  nose: number;
  caught: boolean;
}

interface Intent {
  goal: THREE.Vector3;
  speed: number;
  turnCap: number;
  mode: string;
}

const tickTimers = (e: Foe, dt: number) => {
  e.escape = Math.max(0, e.escape - dt);
  e.pass = Math.max(0, e.pass - dt);
  e.evade = Math.max(0, e.evade - dt);
  e.grace = Math.max(0, e.grace - dt);
  e.run = Math.max(0, e.run - dt);
  e.stun = Math.max(0, e.stun - dt);
  e.towLeft = Math.max(0, e.towLeft - dt);

  if (!e.towLeft) {
    e.tow = null;
  }
};

const sense = (e: Foe, p: Prey) => {
  const dif = e.p.clone().sub(p.p);
  const dist = dif.length();
  const f = forward(e.yaw, e.pitch);
  const to = dif.clone().negate().normalize();

  const s: Sense = {
    ace: e.role === ACE,
    ahead: dif.dot(p.f) / (dist || 1),
    big: e.role === BOMBER,
    caught: e.tow !== null,
    dif,
    dist,
    f,
    nose: f.dot(to),
    ram: e.role === RAMMER,
    sideways: dif.dot(p.r),
    to,
  };

  return s;
};

const pace = (e: Foe, s: Sense, dt: number) => {
  if (!s.caught && s.dist < 168 && s.ahead < 0.7 && !e.escape && !e.run && !e.charge && !e.stun) {
    e.circle += dt;
  } else {
    e.circle = Math.max(0, e.circle - dt * 2);
  }

  if (e.circle > 3.62 + (e.index % 3) * 0.57) {
    clearRun(e, 2.54);
    e.circle = 0;
  }

  if (s.dist < 53 && e.pass <= 0) {
    e.pass = 2.75;

    if (!s.ram && !s.caught && !e.escape) {
      clearRun(e, s.big ? 2.55 : 1.57);
    }
  }
};

const startEvade = (e: Foe, w: FoeWorld, s: Sense) => {
  if (s.big || s.ram || e.stun || s.caught || e.grace || e.escape || s.dist <= 68) {
    return;
  }

  const seeking = (s.ace || w.levelIndex > 0) && breakLock(e, w, s.ace);

  if (seeking || (e.hurt > 0 && s.ahead > 0.81)) {
    e.evade = s.ace ? 0.78 : 0.56;
    e.grace = (s.ace ? 3.15 : 5.08) * w.level.reload;
    e.side = s.sideways > 0 ? 1 : -1;
    e.wind = 0;
    e.aimAt = null;
  }
};

const ramIntent = (e: Foe, w: FoeWorld, p: Prey, s: Sense, dt: number, plan: Intent) => {
  if (e.charge > 0) {
    plan.goal.copy(e.vector);
    plan.speed = 45;
    plan.mode = "arming";
    e.charge -= dt;

    if (e.charge <= 0) {
      e.charge = 0;
      e.run = 1.85;
    }

    return;
  }

  if (e.run > 0) {
    plan.goal.copy(e.vector);
    plan.speed = 154;
    plan.turnCap = 0.57;
    plan.mode = "ram";

    if (s.to.dot(s.f) < -0.1 || plan.goal.distanceTo(e.p) < 13 || e.run < dt * 1.1) {
      clearRun(e, 2.09);
    }

    return;
  }

  plan.goal.addScaledVector(p.v, clamp(s.dist / 171, 0, 1.29));
  plan.speed = s.dist < 190 ? 57 : 81;
  const busy = w.foes.some((x) => x !== e && x.hp > 0 && (x.charge > 0 || x.run > 0));

  if (s.dist < 246 && s.dist > 91 && s.nose > 0.77 && w.stageAge > 0.96 && !busy) {
    e.charge = 0.89;
    e.vector = leadPoint(e.p, p.p, p.v, 151, 0.53);
  } else if (s.dist < 66) {
    clearRun(e, 1.851);
  }
};

const disabledIntent = (e: Foe, s: Sense, plan: Intent) => {
  plan.speed *= s.caught ? 0.24 : 0.52;
  plan.turnCap = 0.37;
  plan.goal.copy(e.p).addScaledVector(s.f, 100);
  plan.mode = "disabled";
  e.wind = 0;
  e.charge = 0;
  e.run = 0;
  e.evade = 0;
  e.aimAt = null;
};

const evasiveIntent = (e: Foe, p: Prey, s: Sense, plan: Intent) => {
  const { side } = e;

  if (e.escape) {
    plan.goal
      .copy(e.p)
      .addScaledVector(s.f, 117)
      .addScaledVector(V(Math.cos(e.yaw), 0, Math.sin(e.yaw)), side * 34);
    plan.goal.y = mix(e.p.y, 88 + side * 31, 0.44);
    plan.mode = "extend";
    plan.speed *= 1.13;

    return;
  }

  plan.goal
    .copy(e.p)
    .addScaledVector(p.r, side * 109)
    .addScaledVector(s.f, 40);
  plan.goal.y += side * 62;
  plan.speed *= 1.18;
  plan.turnCap = s.ace ? 2.24 : 1.76;
  plan.mode = "break";
};

const huntIntent = (e: Foe, w: FoeWorld, p: Prey, s: Sense, plan: Intent) => {
  const { side } = e;

  if (s.big) {
    const tangent = V(-s.dif.z, 0, s.dif.x).normalize();
    plan.goal
      .addScaledVector(tangent, side * 188)
      .addScaledVector(s.dif, clamp(1.35 - s.dist / 405, 0.06, 1.2));
    plan.goal.y = clamp(p.p.y + 58 + Math.sin(w.clock * 0.755 + e.index) * 22, 34, 190);
    plan.mode = "orbit";
  } else if (s.ahead < -0.5) {
    plan.goal
      .addScaledVector(p.v, clamp((s.dist - 135) / 138, -0.3, 0.98))
      .addScaledVector(p.r, side * 12);
    plan.speed = clamp(p.speed + (s.dist - 125) * 0.28, 40, s.ace ? 106 : 88);
    plan.mode = "tail";
  } else if (s.dist > 152 && (s.ahead < 0.65 || e.order === "pincer" || e.order === "cover")) {
    plan.mode = wingGoal(e, plan.goal, p, w, side);
    plan.speed *= plan.mode === "screen" ? 1.28 : 1.16;
  } else {
    plan.goal.addScaledVector(p.v, clamp(s.dist / 238, 0, 1.13));
    plan.goal.y += side * 9 * Math.sin(w.clock * 1.65 + e.index);

    if (s.ace && s.dist > 125) {
      plan.goal.addScaledVector(p.r, side * 39);
    }
  }
};

const intentFor = (e: Foe, w: FoeWorld, p: Prey, s: Sense, dt: number) => {
  const ai = roleAt(e.role);
  const plan: Intent = { goal: p.p.clone(), mode: "intercept", speed: ai.speed, turnCap: ai.turn };

  if (Math.hypot(e.p.x, e.p.z) > 546) {
    plan.goal.set(e.p.x * 0.25, 91, e.p.z * 0.25);
    plan.turnCap = 1.71;
    plan.mode = "rejoin";

    if (e.charge || e.run) {
      clearRun(e, 0.7);
    }
  } else if (s.caught || e.stun > 0) {
    disabledIntent(e, s, plan);
  } else if (e.escape || e.evade) {
    evasiveIntent(e, p, s, plan);
  } else if (s.ram) {
    ramIntent(e, w, p, s, dt, plan);
  } else {
    huntIntent(e, w, p, s, plan);
  }

  return plan;
};

const sharpen = (e: Foe, w: FoeWorld, s: Sense, plan: Intent) => {
  if (e.run || s.caught || e.stun) {
    return;
  }

  plan.speed *= [0.92, 1.025, 1.12][w.levelIndex] ?? 1;
  plan.turnCap *= [0.9, 1.04, 1.15][w.levelIndex] ?? 1;

  if (e.leader) {
    plan.speed *= 1.08;
    plan.turnCap *= 1.08;
  }
};

const peelOff = (e: Foe, p: Prey, s: Sense, dt: number, plan: Intent) => {
  if (s.ram || s.caught || e.stun) {
    return;
  }

  e.peel = Math.max(0, e.peel - dt);

  if (s.dist < 147 && !e.peel) {
    const rel = e.v.clone().sub(p.v);
    const t = -s.dif.dot(rel) / Math.max(rel.lengthSq(), 1);

    if (t > 0 && t < 0.96 && s.dif.clone().addScaledVector(rel, t).lengthSq() < 23 ** 2) {
      e.peel = 0.82;
      e.breakSide = s.sideways > 0 ? 1 : -1;
      e.climb = e.p.y > 173 || e.p.y < p.p.y - 6 ? -1 : 1;
    }
  }

  if (e.peel > 0) {
    plan.goal
      .copy(e.p)
      .addScaledVector(s.f, 55)
      .addScaledVector(p.r, e.breakSide * 96);
    plan.goal.y += e.climb * 105;
    plan.turnCap = Math.max(plan.turnCap, 1.63);
    plan.mode = "peel";
    e.wind = 0;
    e.aimAt = null;
  }
};

const keepClear = (e: Foe, w: FoeWorld, s: Sense, goal: THREE.Vector3) => {
  if (e.charge || e.run) {
    return;
  }

  for (const other of w.foes) {
    if (e === other || other.hp <= 0 || other.kind !== "fighter") {
      continue;
    }

    const sep = e.p.clone().sub(other.p);
    const d = sep.length();

    if (d < 58) {
      goal.addScaledVector(sep, ((58 - d) * 1.92) / (d || 1));
    }
  }

  const next = e.p.clone().addScaledVector(s.f, Math.min(79, e.speed));
  const wallHit = closestCover(e.p, next, 8);

  if (wallHit) {
    const wall = wallHit.c;
    goal.y = clamp(e.p.y > wall.bottom - 19 ? wall.top + 85 : wall.bottom - 64, -58, 216);
  }

  for (const cliff of CLIFFS) {
    if (Math.hypot(next.x - cliff.x, next.z - cliff.z) < 84 && next.y < cliff.y + 21) {
      goal.y = cliff.y + 86;
    }
  }

  if (w.hull?.visible === true && hullSpace(w.hull, next).lengthSq() < 1.93) {
    goal.y = Math.min(goal.y, w.hull.pos.y - 86);
  }
};

const fly = (e: Foe, s: Sense, plan: Intent, dt: number) => {
  const steer = plan.goal.sub(e.p);
  const yaw = clamp(nearest(bearing(steer) - e.yaw, TAU) * 2.42, -plan.turnCap, plan.turnCap);
  e.bank = mix(e.bank, -yaw * 0.68, damp(4.9, dt));
  e.yaw = nearest(e.yaw + yaw * dt, TAU);
  e.pitch = mix(e.pitch, clamp(incline(steer), -0.84, 0.84), damp(e.run ? 5.7 : 3.27, dt));
  e.speed = mix(e.speed, plan.speed, damp(e.run ? 6.94 : 2.89, dt));
  e.v.copy(forward(e.yaw, e.pitch)).multiplyScalar(e.speed);

  if (s.caught && s.dist > 52) {
    e.v.addScaledVector(s.to, Math.min(138, s.dist * 0.69));
  }

  e.p.addScaledVector(e.v, dt);
  e.p.y = clamp(e.p.y, -61, 222);
  e.mode = plan.mode;
  e.ram = plan.mode === "ram";
};

const scrape = (e: Foe, w: FoeWorld, dt: number) => {
  e.impact = Math.max(0, e.impact - dt);
  const contact = surfaceContact(e.p, 2.2, w.hull);

  if (!contact || e.impact) {
    return true;
  }

  e.impact = 0.59;
  const closing = Math.max(0, -e.v.dot(contact.n));
  e.hp = Math.max(0, e.hp - Math.round(11 + 0.49 * closing));

  if (e.hp <= 0) {
    e.deadAt = w.clock;
    e.killer = "";

    return false;
  }

  deflect(e, contact.n, contact.depth + 0.79);

  return true;
};

const mayShoot = (e: Foe, w: FoeWorld, p: Prey, s: Sense) => {
  if (s.ram || e.evade || e.escape || e.stun || e.peel || s.caught || s.dist < 27) {
    return false;
  }

  const reach = s.ace ? 376 : 334;

  if ((!s.big && s.nose < (s.ace ? 0.83 : 0.787)) || s.dist > (s.big ? 392 : reach)) {
    return false;
  }

  if (closestCover(e.p, p.p, 1)) {
    return false;
  }

  const winding = w.foes.filter(
    (x) => x !== e && x.hp > 0 && x.kind === "fighter" && x.wind > 0.03,
  ).length;

  return winding < (w.levelIndex === 2 ? 2 : 1) + Math.max(0, w.prey.length - 1);
};

const pilotStep = (e: Foe, w: FoeWorld, p: Prey, dt: number) => {
  tickTimers(e, dt);
  e.roll = e.evade && e.role === ACE ? TAU * smooth(0.78, 0, e.evade) * e.side : 0;
  const s = sense(e, p);
  pace(e, s, dt);
  startEvade(e, w, s);
  const plan = intentFor(e, w, p, s, dt);
  sharpen(e, w, s, plan);
  peelOff(e, p, s, dt, plan);
  keepClear(e, w, s, plan.goal);
  fly(e, s, plan, dt);

  return scrape(e, w, dt) && mayShoot(e, w, p, s);
};

const fighterVolley = (e: Foe, target: THREE.Vector3) => {
  const heavy = e.role === BOMBER;
  const gun = FIGHTER_GUN[e.role] ?? HUNTER_GUN;
  const n = e.leader ? 5 : gun.count;
  const { speed } = gun;
  const d = target.clone().sub(e.p).normalize();
  const side = V(-d.z, 0, d.x).normalize();
  const shots: FoeShot[] = [];
  const cause = `Shot down by a ${roleAt(e.role).tag.toLowerCase()}`;

  for (let j = 0; j < n; j += 1) {
    const offset = j - (n - 1) / 2;

    const pos = e.p
      .clone()
      .addScaledVector(side, offset * (heavy ? 3.4 : 2.12))
      .addScaledVector(d, 5);

    const vel = target
      .clone()
      .addScaledVector(side, offset * (heavy ? 18 : 5.4))
      .sub(pos)
      .setLength(speed * (1 - 0.052 * j));

    shots.push({ cause, damage: gun.damage, flak: heavy, p: pos, v: vel });
  }

  return shots;
};

const flakVolley = (e: Foe, target: THREE.Vector3, right: THREE.Vector3, clock: number) => {
  const boss = e.kind === "core";
  const fan = boss ? 2 : 1;
  const shots: FoeShot[] = [];

  for (let i = -fan; i <= fan; i += 1) {
    const dest = target.clone().addScaledVector(right, i * 16.454);

    if (boss) {
      dest.y += Math.sin(clock * 1.564 + i) * 8;
    }

    const v = dest.sub(e.p).normalize().multiplyScalar(136);
    shots.push({
      cause: boss ? "Caught by the Dreadnought's guns" : "Caught in a flak burst",
      damage: 16,
      flak: true,
      p: e.p.clone(),
      v,
    });
  }

  return shots;
};

const nearestPrey = (e: Foe, w: FoeWorld) => {
  let best: Prey | null = null;
  let d = Number.POSITIVE_INFINITY;

  for (const q of w.prey) {
    if (!q.alive) {
      continue;
    }

    const l = q.p.distanceTo(e.p);

    if (l < d) {
      d = l;
      best = q;
    }
  }

  return best;
};

/** Give each escort an order against the pilot it hunts: tail, pincer, or cover a hurt wingman. */
export const planSquadron = (w: FoeWorld) => {
  const wing = w.foes.filter((e) => e.hp > 0 && e.kind === "fighter");

  for (const e of wing) {
    e.order = "attack";
    e.protect = null;
  }

  if (w.levelIndex === 0) {
    return;
  }

  for (const q of w.prey) {
    const mine = wing.filter((e) => e.prey === q.id);
    const escorts = mine.filter((e) => (e.role === 0 || e.role === ACE) && !e.stun);

    const rank = (e: Foe) =>
      e.p.distanceTo(q.p) + e.v.clone().normalize().dot(q.f) * 168 + (e.leader ? -35 : 0);

    escorts.sort((a, b) => rank(a) - rank(b));

    const watched =
      mine.find((e) => e.leader) ?? mine.find((e) => e.hurt > 0 || e.hp < e.max * 0.53);

    for (const [i, e] of escorts.entries()) {
      if (e.hp < e.max * 0.27 && !e.brokeOff && wing.length > 1) {
        e.brokeOff = true;
        clearRun(e, 1.62);
        e.grace = 2.2;
      }

      if (
        watched &&
        watched !== e &&
        (i === 1 || escorts.length === 1) &&
        watched.p.distanceTo(q.p) < 335
      ) {
        e.order = "cover";
        e.protect = watched.id;
      } else if (i) {
        e.order = "pincer";
        e.lane = i % 2 ? 1 : -1;
      } else {
        e.order = "tail";
      }
    }
  }
};

const HUNTER_GUN = { count: 2, damage: 9, reload: 0, speed: 193, wind: 0.375 };

const FIGHTER_GUN = [
  HUNTER_GUN,
  { count: 3, damage: 15, reload: 2.39, speed: 145, wind: 0.69 },
  HUNTER_GUN,
  { count: 3, damage: 12, reload: 1.34, speed: 220, wind: 0.375 },
];

const MOUNT_WIND = {
  core: 0.576,
  engine: 0.728,
  fighter: 0.375,
  mine: 0.728,
  turret: 0.728,
} satisfies Record<FoeKind, number>;

const MOUNT_RELOAD = {
  core: 0.914,
  engine: 2.612,
  fighter: 0,
  mine: 0,
  turret: 2.36,
} satisfies Record<FoeKind, number>;

const fighterReload = (e: Foe) => {
  const fixed = (FIGHTER_GUN[e.role] ?? HUNTER_GUN).reload;

  return fixed > 0 ? fixed : 1.879 + mod(e.index * 0.736, 0.73);
};

const reloadFor = (e: Foe, level: Level) =>
  (e.kind === "fighter" ? fighterReload(e) : MOUNT_RELOAD[e.kind]) *
  level.reload *
  (e.leader ? 0.67 : 1);

const remember = (e: Foe) => {
  e.prev.p.copy(e.p);
  e.prev.yaw = e.yaw;
  e.prev.pitch = e.pitch;
  e.prev.bank = e.bank;
};

const moveFoe = (e: Foe, w: FoeWorld, target: Prey | null, dt: number, armed: boolean) => {
  if (e.kind === "mine") {
    e.p.y = e.home + Math.sin(w.clock * 1.412 + e.index) * 3.122;

    return false;
  }

  if (e.kind === "fighter") {
    if (target) {
      return pilotStep(e, w, target, dt);
    }

    e.yaw += dt * 0.3;
    e.v.copy(forward(e.yaw, 0)).multiplyScalar(e.speed);
    e.p.addScaledVector(e.v, dt);

    return false;
  }

  if (!target) {
    return false;
  }

  const distance = target.p.distanceTo(e.p);
  e.stun = Math.max(0, e.stun - dt);
  const inRange = e.kind === "turret" ? armed && distance < 459 : distance < 569;

  return inRange && !e.stun;
};

const loose = (e: Foe, w: FoeWorld, target: Prey | null) => {
  const aim = e.aimAt;

  if (!aim) {
    return;
  }

  const right = target ? target.r : UP.clone().cross(aim.clone().sub(e.p)).normalize();
  const shots = e.kind === "fighter" ? fighterVolley(e, aim) : flakVolley(e, aim, right, w.clock);
  w.fire(e, shots, aim);
  e.aimAt = null;
  e.cool = reloadFor(e, w.level);
};

const windUp = (e: Foe, w: FoeWorld, target: Prey) => {
  const distance = target.p.distanceTo(e.p);
  const fighter = e.kind === "fighter";
  const gun = FIGHTER_GUN[e.role] ?? HUNTER_GUN;
  e.wind = fighter ? gun.wind : MOUNT_WIND[e.kind];

  if (fighter) {
    e.aimAt = leadPoint(
      e.p,
      target.p,
      target.v,
      gun.speed,
      e.wind * ([0.61, 0.9, 1.04][w.levelIndex] ?? 1),
    );

    return;
  }

  const lead = distance / (136 + target.speed * 0.671);
  e.aimAt = target.p.clone().addScaledVector(target.v, lead + e.wind * 0.817);
};

const shoot = (e: Foe, w: FoeWorld, target: Prey | null, canFire: boolean, dt: number) => {
  e.cool -= dt;

  if (e.wind > 0) {
    e.wind -= dt;

    if (e.wind <= 0) {
      loose(e, w, target);
    }

    return;
  }

  if (target && canFire && e.cool <= 0 && target.p.distanceTo(e.p) > 27 && w.stageAge > 1.272) {
    windUp(e, w, target);
  }
};

export const stepFoes = (w: FoeWorld, dt: number, armedStage: number, stage: number) => {
  for (const e of w.foes) {
    remember(e);

    if (e.hp <= 0) {
      continue;
    }

    e.hurt = Math.max(0, e.hurt - dt);
    const target = e.kind === "fighter" ? preyOf(e, w) : nearestPrey(e, w);
    const canFire = moveFoe(e, w, target, dt, stage === armedStage);

    if (e.hp > 0 && !w.quiet && e.kind !== "mine") {
      shoot(e, w, target, canFire, dt);
    }
  }
};

/** Whether `a` crosses the hull between two points: engines and core hide behind the gasbag. */
export const behindHull = (hull: Hull | null, from: THREE.Vector3, at: THREE.Vector3) =>
  hull?.visible === true &&
  segmentDistanceSq(hullSpace(hull, from), hullSpace(hull, at), new THREE.Vector3()) < 1;
