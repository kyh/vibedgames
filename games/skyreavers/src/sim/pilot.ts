import * as THREE from "three";

import {
  PI,
  TAU,
  V,
  bearing,
  clamp,
  damp,
  forward,
  incline,
  mix,
  nearest,
  segmentDistanceSq,
  smooth,
} from "../core/math.ts";
import type { Frame } from "../input.ts";
import {
  ARENA_RADIUS,
  ARENA_SOFT,
  CEILING,
  FLOOR,
  closestCover,
  hullSpace,
  surfaceContact,
} from "./arena.ts";
import type { Hull } from "./arena.ts";
import { SPECIALS, kitAt } from "./planes.ts";
import type { Kit, Level } from "./planes.ts";
import { shot } from "./types.ts";
import type { FoeView, FxSink, HitKind, Shot, Sound } from "./types.ts";

const PROFILES = [
  { fine: 0.347, pitch: 0.852, yaw: 0.62 },
  { fine: 0.443, pitch: 1.024, yaw: 0.735 },
  { fine: 0.535, pitch: 1.247, yaw: 0.884 },
] as const;

export const ROLL_TIME = 0.673;
export const RECOVER_TIME = 1.898;
const ZERO = new THREE.Vector3();

const GUN_SOUND = ["guns", "gatling", "cannon"];

const turnRate = (guided: boolean, braking: boolean, assisted: number) => {
  if (guided) {
    return assisted;
  }

  return braking ? 24 : 14.1;
};

export interface Tether {
  target: string;
  age: number;
  live: boolean;
  flight: number;
}

export interface Pilot {
  kit: Kit;
  plane: number;
  special: number;
  p: THREE.Vector3;
  v: THREE.Vector3;
  f: THREE.Vector3;
  r: THREE.Vector3;
  up: THREE.Vector3;
  yaw: number;
  pitch: number;
  bank: number;
  spin: number;
  speed: number;
  hp: number;
  lives: number;
  life: number;
  heat: number;
  jam: number;
  delay: number;
  shotAge: number;
  n: number;
  safe: number;
  impact: number;
  recover: number;
  rollAge: number;
  rollCD: number;
  rollDir: number;
  boost: boolean;
  charge: number;
  empty: boolean;
  steer: number;
  yawRate: number;
  pitchRate: number;
  hTime: number;
  vTime: number;
  focus: boolean;
  lock: string | null;
  assistLeft: number;
  rest: number;
  needsRelease: boolean;
  extendUntil: number;
  passVector: THREE.Vector3;
  escapeUntil: number;
  escapeSign: number;
  offCourse: boolean;
  cooldowns: number[];
  arming: number;
  salvo: number;
  gap: number;
  locks: string[];
  tether: Tether | null;
  plasma: { ids: string[]; age: number } | null;
  flameTime: number;
  flameTick: number;
  flameDir: THREE.Vector3;
  kick: number;
  prompt: number;
  podSide: number;
  podTime: number;
  cause: string;
  out: boolean;
  aiming: FoeView | null;
  marker: FoeView | null;
  cover: boolean;
  burns: Map<string, { left: number; ember: number }>;
  kills: number;
  sensitivity: number;
  red: number;
  side: number;
}

export interface PilotHooks {
  fx: FxSink;
  sound: Sound;
  info: (text: string, time?: number) => void;
  hit: (foe: FoeView, damage: number, at: THREE.Vector3, kind: HitKind) => void;
  stun: (foe: FoeView, seconds: number) => void;
  tow: (foe: FoeView, seconds: number) => void;
  special: (kind: number, ids: string[]) => void;
  died: (cause: string) => void;
  quake: (amount: number) => void;
}

export interface PilotWorld {
  foes: FoeView[];
  byId: Map<string, FoeView>;
  hull: Hull | null;
  level: Level;
  clock: number;
  armed: boolean;
  shots: Shot[];
  hooks: PilotHooks;
}

export const orient = (p: Pilot) => {
  forward(p.yaw, p.pitch, p.f);
  p.r.set(Math.cos(p.yaw), 0, Math.sin(p.yaw));
  p.up.copy(p.r).cross(p.f);
};

export const resetWeapons = (p: Pilot) => {
  p.cooldowns = [0, 0, 0, 0];
  p.arming = 0;
  p.salvo = 0;
  p.gap = 0;
  p.locks = [];
  p.tether = null;
  p.plasma = null;
  p.flameTime = 0;
  p.flameTick = 0;
  p.kick = 0;
  p.prompt = 0;
  p.podTime = 0;
  p.burns.clear();
};

const resetStick = (p: Pilot) => {
  p.hTime = 0;
  p.vTime = 0;
  p.yawRate = 0;
  p.pitchRate = 0;
  p.steer = 0;
};

export const createPilot = (plane: number, special: number, lives: number) => {
  const kit = kitAt(plane);

  const p: Pilot = {
    aiming: null,
    arming: 0,
    assistLeft: 0,
    bank: 0,
    boost: false,
    burns: new Map(),
    cause: "",
    charge: 100,
    cooldowns: [0, 0, 0, 0],
    cover: false,
    delay: 0,
    empty: false,
    escapeSign: 0,
    escapeUntil: 0,
    extendUntil: 0,
    f: V(),
    flameDir: V(0, 0, -1),
    flameTick: 0,
    flameTime: 0,
    focus: false,
    gap: 0,
    hTime: 0,
    heat: 0,
    hp: kit.armor,
    impact: 0,
    jam: 0,
    kick: 0,
    kills: 0,
    kit,
    life: 0,
    lives,
    lock: null,
    locks: [],
    marker: null,
    n: 0,
    needsRelease: false,
    offCourse: false,
    out: false,
    p: V(0, 48, 422),
    passVector: V(),
    pitch: 0,
    pitchRate: 0,
    plane,
    plasma: null,
    podSide: 1,
    podTime: 0,
    prompt: 0,
    r: V(),
    recover: 0,
    red: 0,
    rest: 0,
    rollAge: 0,
    rollCD: 0,
    rollDir: 0,
    safe: 0,
    salvo: 0,
    sensitivity: 1,
    shotAge: 10,
    side: 0,
    special,
    speed: kit.speed,
    spin: 0,
    steer: 0,
    tether: null,
    up: V(),
    v: V(0, 0, -kit.speed),
    vTime: 0,
    yaw: 0,
    yawRate: 0,
  };

  orient(p);

  return p;
};

/** Put the plane at a spawn point facing `look`, whole and armed. */
export const place = (p: Pilot, at: THREE.Vector3, look: THREE.Vector3, safe: number) => {
  p.p.copy(at);
  const d = look.clone().sub(at);
  p.yaw = bearing(d);
  p.pitch = clamp(incline(d), -0.2, 0.2);
  p.bank = 0;
  p.spin = 0;
  p.heat = 0;
  p.jam = 0;
  p.rollAge = 0;
  p.rollCD = 0;
  p.recover = 0;
  p.hp = p.kit.armor;
  p.safe = safe;
  p.impact = 1.18;
  p.charge = 100;
  p.empty = false;
  p.boost = false;
  p.offCourse = false;
  p.speed = p.kit.speed;
  p.life += 1;
  p.out = false;
  resetWeapons(p);
  resetStick(p);
  orient(p);
  p.v.copy(p.f).multiplyScalar(p.speed);
};

const advanceAxis = (time: number, key: number, dt: number) =>
  key ? key * Math.min(0.8, (time * key > 0 ? Math.abs(time) : 0) + dt) : 0;

const easeKey = (key: number, time: number, gain: number) =>
  key * mix(gain, 1, smooth(0.103, 0.594, Math.abs(time)));

const blendRate = (
  p: Pilot,
  field: "yawRate" | "pitchRate",
  demand: number,
  response: number,
  dt: number,
) => {
  const initial = p[field];
  const factor = damp(response, dt);
  p[field] = mix(initial, demand, factor);

  return demand * dt + ((initial - demand) * factor) / response;
};

const releaseLock = (p: Pilot, level: Level, pursue: boolean) => {
  const used = level.lock - p.assistLeft;
  p.rest = level.rest ? Math.max(0.72, level.rest * clamp(used / level.lock)) : 0;
  p.lock = null;
  p.focus = false;
  p.needsRelease = pursue;
};

export const resetPursuit = (p: Pilot, pursue = false) => {
  p.focus = false;
  p.lock = null;
  p.assistLeft = 0;
  p.rest = 0;
  p.needsRelease = pursue;
  p.extendUntil = 0;
};

const trackAssist = (p: Pilot, w: PilotWorld, pursue: boolean, manual: boolean, dt: number) => {
  p.rest = Math.max(0, p.rest - dt);

  if (!pursue) {
    p.needsRelease = false;
  }

  const requested = pursue && !p.needsRelease && !manual && !p.offCourse;

  if (!w.level.lock) {
    return requested && !!p.marker;
  }

  if (p.lock !== null) {
    p.assistLeft = Math.max(0, p.assistLeft - dt);
    const held = w.byId.get(p.lock);

    if (!requested || !held || held.hp <= 0 || !p.assistLeft) {
      if (requested && held && held.hp > 0) {
        w.hooks.info("TAKE CONTROL", 0.76);
      }

      releaseLock(p, w.level, pursue);

      return false;
    }
  } else if (requested && p.marker && p.rest <= 0) {
    p.lock = p.marker.id;
    p.assistLeft = w.level.lock;
  }

  return p.lock !== null;
};

const avoidCover = (p: Pilot, w: PilotWorld) => {
  const distance = clamp(p.speed * 1.13 + 14, 59, 138);
  const end = p.p.clone().addScaledVector(p.f, distance);
  const cover = closestCover(p.p, end, 4.6);
  let sign = 0;
  const m = p.marker;

  if (p.focus && m && m.dot > 0.08) {
    if (m.kind === "turret" && m.dist < 69) {
      sign = 1;
    }

    if ((m.kind === "engine" || m.kind === "core") && m.dist < 56) {
      sign = -1;
    }
  }

  if (
    w.hull?.visible === true &&
    segmentDistanceSq(hullSpace(w.hull, p.p), hullSpace(w.hull, end), ZERO) < 1.284
  ) {
    sign = p.p.y > w.hull.pos.y + 11 ? 1 : -1;
  }

  if (cover) {
    sign = cover.c.bottom > p.p.y - 19 && p.p.y > -45 ? -1 : 1;
  }

  if (sign) {
    p.escapeUntil = w.clock + 0.42;
    p.escapeSign = sign;
  }

  return w.clock < p.escapeUntil ? p.escapeSign : 0;
};

const guideDirection = (p: Pilot, clock: number, target: FoeView | null) => {
  if (p.offCourse) {
    return V(-p.p.x, 61 - p.p.y, -p.p.z);
  }

  if (clock < p.extendUntil) {
    return p.passVector.clone().sub(p.p);
  }

  return target
    ? target.p
        .clone()
        .addScaledVector(target.v, Math.min(0.7, target.dist / 482))
        .sub(p.p)
    : p.f.clone();
};

interface Stick {
  kx: number;
  ky: number;
  sx: number;
  sy: number;
  steering: number;
  vertical: number;
  useMouse: boolean;
}

interface Aim {
  yaw: number;
  angle: number;
  pitchLimit: number;
}

const readStick = (p: Pilot, input: Frame, dt: number) => {
  const cfg = PROFILES[p.sensitivity] ?? PROFILES[1];
  const kx = input.keyX;
  const ky = input.keyY;
  p.hTime = advanceAxis(p.hTime, kx, dt);
  p.vTime = advanceAxis(p.vTime, ky, dt);

  const useMouse =
    input.mouse.active && !kx && !ky && !input.stickX && !input.stickY && !input.pursue;

  const sx = useMouse ? input.mouse.h : input.stickX;
  const sy = useMouse ? input.mouse.v : input.stickY;

  const stick: Stick = {
    kx,
    ky,
    steering: clamp(easeKey(kx, p.hTime, cfg.fine) + sx, -1, 1),
    sx,
    sy,
    useMouse,
    vertical: easeKey(ky, p.vTime, cfg.fine),
  };

  return stick;
};

const checkBounds = (p: Pilot, w: PilotWorld) => {
  const rho = Math.hypot(p.p.x, p.p.z);

  if (rho > ARENA_RADIUS && !p.offCourse) {
    p.offCourse = true;
    w.hooks.info("RETURNING TO THE BATTLE", 1.5);
  }

  if (rho < ARENA_SOFT) {
    p.offCourse = false;
  }
};

const planPass = (p: Pilot, w: PilotWorld, target: FoeView | null) => {
  const big = p.focus && target !== null && (target.kind === "engine" || target.kind === "core");

  if (!big) {
    p.extendUntil = 0;

    return;
  }

  const close = target.dist < 48 || (target.dist < 84 && target.dot < 0.45);

  if (w.clock < p.extendUntil || !close) {
    return;
  }

  p.extendUntil = w.clock + 138 / p.kit.speed;
  p.passVector = forward(p.yaw, 0).multiplyScalar(184);

  if (p.p.clone().add(p.passVector).setY(0).length() > 634) {
    p.passVector.addScaledVector(V(-p.p.x, 0, -p.p.z).normalize(), 171);
  }

  p.passVector.add(p.p);
  p.passVector.y = (w.hull?.pos.y ?? 176) - 109;
};

const manualAim = (p: Pilot, s: Stick) => {
  const cfg = PROFILES[p.sensitivity] ?? PROFILES[1];
  const boostFactor = p.boost ? 0.826 : 1;
  const stickPitch = s.sy ? cfg.pitch : 0.901;

  const aim: Aim = {
    angle: (s.ky || s.sy) * 0.794,
    pitchLimit: s.ky ? Math.abs(s.vertical) * cfg.pitch : stickPitch,
    yaw: p.kit.turn * cfg.yaw * boostFactor * s.steering,
  };

  return aim;
};

const guidedAim = (p: Pilot, w: PilotWorld, target: FoeView | null) => {
  const dir = guideDirection(p, w.clock, target);
  const maxRate = p.offCourse ? 1.565 : p.kit.turn * 0.864 * (p.boost ? 0.826 : 1);
  let err = nearest(bearing(dir) - p.yaw, TAU);

  if (Math.abs(err) > 3.014 && Math.abs(p.yawRate) > 0.074) {
    err = Math.sign(p.yawRate) * Math.abs(err);
  }

  const aim: Aim = {
    angle: p.focus && target?.hidden === true ? -0.812 : clamp(incline(dir), -0.988, 0.988),
    pitchLimit: 1.145,
    yaw: clamp(err * 3.89, -maxRate, maxRate),
  };

  const escape = avoidCover(p, w);

  if (escape) {
    aim.angle = escape > 0 ? Math.max(0.884, aim.angle) : Math.min(-0.857, aim.angle);
    aim.pitchLimit = 1.23;
  }

  return aim;
};

const keepAltitude = (p: Pilot, aim: Aim) => {
  const ceiling = smooth(182, 235, p.p.y);
  const floor = smooth(-52, -97, p.p.y);

  if (!ceiling && !floor) {
    return;
  }

  aim.angle = clamp(aim.angle, mix(-1, 0.673, floor), mix(1, -0.673, ceiling));

  if ((ceiling && p.pitch > aim.angle) || (floor && p.pitch < aim.angle)) {
    aim.pitchLimit = Math.max(0.946, aim.pitchLimit);
  }
};

const turn = (p: Pilot, s: Stick, aim: Aim, guided: boolean, dt: number) => {
  const desiredPitch = clamp(
    (aim.angle - p.pitch) * (guided ? 4.55 : 4.68),
    -aim.pitchLimit,
    aim.pitchLimit,
  );

  const brakeYaw = !s.steering || p.yawRate * s.steering < 0;
  const brakePitch = (!s.ky && !s.sy) || p.pitchRate * desiredPitch < 0;
  const yawStep = blendRate(p, "yawRate", aim.yaw, turnRate(guided, brakeYaw, 8.321), dt);

  const pitchStep = blendRate(
    p,
    "pitchRate",
    desiredPitch,
    turnRate(guided, brakePitch, 10.72),
    dt,
  );

  p.yaw = nearest(p.yaw + yawStep, TAU);
  p.pitch = clamp(p.pitch + pitchStep, -1.01, 1.01);
  p.steer = clamp(p.yawRate / (p.kit.turn * 0.747), -1, 1);
  p.bank = mix(p.bank, -0.619 * p.steer, damp(Math.abs(p.steer) < 0.15 ? 8.3 : 5.8, dt));
};

const guide = (p: Pilot, input: Frame, w: PilotWorld, dt: number) => {
  const s = readStick(p, input, dt);
  checkBounds(p, w);
  const manual = s.kx !== 0 || s.ky !== 0 || (!s.useMouse && (s.sx !== 0 || s.sy !== 0));
  p.focus = trackAssist(p, w, input.pursue, manual, dt);
  const target = p.focus ? (w.byId.get(p.lock ?? "") ?? p.marker) : p.marker;
  const guided = p.offCourse || (p.focus && target !== null);
  planPass(p, w, target);

  if (!guided) {
    p.escapeUntil = 0;
  }

  const aim = guided ? guidedAim(p, w, target) : manualAim(p, s);
  keepAltitude(p, aim);
  turn(p, s, aim, guided, dt);

  return target;
};

const measure = (p: Pilot, w: PilotWorld, e: FoeView) => {
  const d = e.p.clone().sub(p.p);
  e.dist = d.length();
  e.dot = d.dot(p.f) / (e.dist || 1);
  const mount = e.kind === "engine" || e.kind === "core";
  e.hidden =
    mount &&
    w.hull?.visible === true &&
    segmentDistanceSq(hullSpace(w.hull, p.p), hullSpace(w.hull, e.p), ZERO) < 1;
};

const markerRank = (p: Pilot, e: FoeView) =>
  (e.hidden ? 3 : 0) + e.dist * 0.0028 + (1 - e.dot) * 2.14 - (e === p.marker ? 0.31 : 0);

const aimRank = (p: Pilot, w: PilotWorld, e: FoeView) => {
  const outside =
    e.hidden || e.dist > 558 || e.dot < w.level.cone - Math.min(0.23, (e.r / (e.dist + 5)) * 0.46);

  if (outside || (e.kind === "mine" && e.dist > 212)) {
    return Number.POSITIVE_INFINITY;
  }

  const bias = e.kind === "mine" ? 0.43 : 0.363;

  return (
    (1 - e.dot) * 9 + e.dist * 0.00167 + (e.objective ? 0 : bias) - (e === p.aiming ? 0.223 : 0)
  );
};

/** Rank every foe for the gun's auto-aim and the objective marker, as seen from `p`. */
export const chooseTarget = (p: Pilot, w: PilotWorld) => {
  let candidate: FoeView | null = null;
  let score = Number.POSITIVE_INFINITY;
  let close: FoeView | null = null;
  let best = Number.POSITIVE_INFINITY;

  for (const e of w.foes) {
    measure(p, w, e);

    if (e.hp <= 0) {
      continue;
    }

    const mark = e.objective ? markerRank(p, e) : Number.POSITIVE_INFINITY;
    const rank = aimRank(p, w, e);

    if (mark < best) {
      best = mark;
      close = e;
    }

    if (rank < score) {
      score = rank;
      candidate = e;
    }
  }

  p.aiming = candidate;
  p.marker = close;
  const locked = p.lock === null ? undefined : w.byId.get(p.lock);

  if (locked && locked.hp > 0 && p.focus) {
    p.marker = locked;
  }

  p.cover = false;

  if (!p.focus && !p.recover) {
    const range = 428;
    const wall = closestCover(p.p, p.p.clone().addScaledVector(p.f, range));

    if (wall && (!p.aiming || p.aiming.dist > range * wall.t)) {
      p.cover = true;
      p.aiming = null;
    }
  }
};

const muzzle = (p: Pilot, j: number) => {
  const x = (j ? 1 : -1) * ([1.6, 2.2, 3.1][p.plane] ?? 1.6);
  const y = p.plane === 2 ? -0.2 : 0.1;
  const a = p.bank + p.spin;
  const rx = x * Math.cos(a) - y * Math.sin(a);
  const ry = x * Math.sin(a) + y * Math.cos(a);

  return p.p.clone().addScaledVector(p.r, rx).addScaledVector(p.up, ry).addScaledVector(p.f, 3.2);
};

const fireGuns = (p: Pilot, w: PilotWorld) => {
  if (p.jam > 0 || p.delay > 0) {
    return;
  }

  const seek = p.aiming;
  p.delay += p.kit.shot;
  p.n += 1;

  if (p.plane === 1 && p.shotAge > 0.3) {
    w.hooks.sound("spinup", 0.48);
  }

  p.shotAge = 0;
  p.heat = Math.min(100, p.heat + p.kit.heat);

  if (p.heat >= 100) {
    p.jam = 1.262;
    w.hooks.sound("jam");
    w.hooks.info("COOLING GUNS", 1.205);
  }

  w.hooks.sound(GUN_SOUND[p.plane] ?? "guns", 0.9, p.n % 2 ? 0.25 : -0.25);

  for (let j = 0; j < 2; j += 1) {
    if (p.plane !== 2 && j !== p.n % 2) {
      continue;
    }

    const start = muzzle(p, j);
    const speed = 433 + p.speed;

    const aim = seek
      ? seek.p.clone().addScaledVector(seek.v, seek.dist / speed)
      : p.p.clone().addScaledVector(p.f, 315);

    const v = aim.sub(start).normalize().multiplyScalar(speed);
    w.shots.push(
      shot({
        aim: seek?.id ?? null,
        damage: p.kit.damage,
        p: start,
        size: p.plane === 2 ? 1.5 : 1,
        speed,
        v,
      }),
    );
    w.hooks.fx.spark(
      start.clone().addScaledVector(p.f, -3),
      p.v
        .clone()
        .multiplyScalar(0.917)
        .addScaledVector(p.r, j ? 8 : -8)
        .addScaledVector(p.up, 5),
      0xe9_95_26,
    );
  }
};

const inFront = (p: Pilot, w: PilotWorld, id: number, ignoreMines = false) => {
  const spec = SPECIALS[id] ?? SPECIALS[0];

  if (!spec) {
    return [];
  }

  const rank = (e: FoeView) =>
    (e === p.aiming ? -0.62 : 0) + (e.kind === "mine" ? 1 : 0) + 1 - e.dot + e.dist * 0.00028;

  return w.foes
    .filter(
      (e) =>
        e.hp > 0 &&
        !e.hidden &&
        (!ignoreMines || e.kind !== "mine") &&
        e.dist < spec.range &&
        e.dot > spec.cos,
    )
    .toSorted((a, b) => rank(a) - rank(b));
};

const hardpoint = (p: Pilot, side: number) => {
  const a = p.bank + p.spin;
  const r = 4.41 * side;
  const h = -0.4;

  return p.p
    .clone()
    .addScaledVector(p.r, r * Math.cos(a) - h * Math.sin(a))
    .addScaledVector(p.up, r * Math.sin(a) + h * Math.cos(a))
    .addScaledVector(p.f, p.plane === 1 ? 0.3 : 1.75);
};

const launchRocket = (p: Pilot, w: PilotWorld) => {
  const j = 6 - p.salvo;
  const side = j % 2 ? -1 : 1;

  const locks = p.locks
    .map((id) => w.byId.get(id))
    .filter((t): t is FoeView => !!t && t.hp > 0 && !t.hidden);

  const foe = locks[j % Math.max(1, locks.length)] ?? inFront(p, w, 0)[0];
  const pt = hardpoint(p, side);

  const dir = p.f
    .clone()
    .addScaledVector(p.r, side * (0.34 + 0.08 * (j % 3)))
    .addScaledVector(p.up, [-0.11, 0.23, 0.38][Math.floor(j / 2)] ?? 0);

  w.shots.push(
    shot({
      aim: foe?.id ?? null,
      color: 0xff_d1_5a,
      damage: 24,
      life: 3.45,
      p: pt,
      rocket: true,
      side,
      speed: 128,
      v: dir.normalize().multiplyScalar(128),
    }),
  );
  p.podSide = side;
  p.podTime = 0.094;
  p.kick = 0.08;
  p.salvo -= 1;
  p.gap += 0.097;
  w.hooks.sound("salvo", j ? 0.679 : 1, side * 0.53);
};

const fireArc = (p: Pilot, w: PilotWorld, first: FoeView) => {
  const hits = [first];

  while (hits.length < 4) {
    const last = hits.at(-1);
    let d = 193;
    let chosen: FoeView | null = null;

    for (const e of w.foes) {
      if (!last || e.hp <= 0 || e.hidden || hits.includes(e)) {
        continue;
      }

      const len = last.p.distanceTo(e.p);

      if (len < d) {
        d = len;
        chosen = e;
      }
    }

    if (!chosen) {
      break;
    }

    hits.push(chosen);
  }

  p.plasma = { age: 0, ids: hits.map((e) => e.id) };
  p.kick = 0.22;
  w.hooks.sound("storm", 1);
  w.hooks.sound("zap", 0.76);
  let from = p.p.clone().addScaledVector(p.f, 4);

  for (const [n, e] of hits.entries()) {
    w.hooks.fx.arc(from, e.p);
    from = e.p.clone();
    w.hooks.fx.ring(e.p, 12.25, 0x64_fa_ff);
    w.hooks.stun(e, e.kind === "fighter" ? 1.32 : 1.36);
    w.hooks.hit(e, [87, 62, 46, 34][n] ?? 34, e.p, "zap");
  }

  if (hits.length > 1) {
    w.hooks.info(`CHAIN HIT   ×${hits.length}`, 1.01);
  }
};

const flameWave = (p: Pilot, w: PilotWorld) => {
  const dir = p.f.clone();

  if (p.aiming && p.aiming.hp > 0 && p.aiming.dist < 161) {
    dir.lerp(p.aiming.p.clone().sub(p.p).normalize(), 0.55).normalize();
  }

  p.flameDir.copy(dir);

  for (const e of w.foes) {
    if (e.hp <= 0 || e.hidden || e.dist > 130 + e.r) {
      continue;
    }

    const to = e.p.clone().sub(p.p);
    const ahead = to.dot(dir);

    if (ahead < 0 || to.addScaledVector(dir, -ahead).length() > e.r + 3 + ahead * 0.237) {
      continue;
    }

    p.burns.set(e.id, { ember: p.burns.get(e.id)?.ember ?? 0, left: 1.58 });
    w.hooks.hit(e, 12.5, e.p, "fire");
  }
};

const magneticTow = (p: Pilot, w: PilotWorld, dt: number) => {
  const cable = p.tether;

  if (!cable) {
    return;
  }

  const t = w.byId.get(cable.target);
  cable.age += dt;

  if (!t || t.hp <= 0 || t.hidden || t.dist > 434 || t.dot < -0.33) {
    p.tether = null;

    return;
  }

  if (!cable.live && cable.age >= cable.flight) {
    cable.live = true;
    w.hooks.sound("latch", 1);
    w.hooks.fx.ring(t.p, 14, 0x72_ff_bd);
    w.hooks.hit(t, 28, t.p, "hook");
    w.hooks.tow(t, 1.1);
    w.hooks.info(t.kind === "fighter" ? "REELED IN  /  FIRE!" : "MAGNETIC OVERLOAD", 0.86);
  }

  if (cable.live && (t.dist < 59 || cable.age > cable.flight + 1.09)) {
    p.tether = null;
    w.hooks.sound("snap", 1);
    w.hooks.fx.blast(t.p, 1.17);
    w.hooks.fx.ring(t.p, 18, 0x66_ff_c7);
    w.hooks.hit(t, t.kind === "fighter" ? 71 : 148, t.p, "hook");
    w.hooks.tow(t, 0);
    p.kick = 0.17;
  }
};

const coolWeapons = (p: Pilot, dt: number) => {
  for (let i = 0; i < 4; i += 1) {
    p.cooldowns[i] = Math.max(0, (p.cooldowns[i] ?? 0) - dt);
  }

  p.arming = Math.max(0, p.arming - dt);
  p.kick = Math.max(0, p.kick - dt);
  p.podTime = Math.max(0, p.podTime - dt);
  p.prompt = Math.max(0, p.prompt - dt);

  if (p.plasma) {
    p.plasma.age += dt;

    if (p.plasma.age > 0.322) {
      p.plasma = null;
    }
  }
};

const tickBurns = (p: Pilot, w: PilotWorld, dt: number) => {
  for (const [id, burn] of p.burns) {
    const e = w.byId.get(id);
    burn.left -= dt;
    burn.ember -= dt;

    if (!e || e.hp <= 0 || burn.left <= 0) {
      p.burns.delete(id);
      continue;
    }

    if (burn.ember <= 0) {
      burn.ember = 0.247;
      w.hooks.fx.smoke(e.p, 2.61, true);
      w.hooks.hit(e, 5, e.p, "burn");
    }
  }
};

const tickFlame = (p: Pilot, w: PilotWorld, dt: number) => {
  if (p.flameTime <= 0) {
    return;
  }

  p.flameTime = Math.max(0, p.flameTime - dt);
  p.flameTick -= dt;

  if (p.flameTick <= 0) {
    p.flameTick += 0.101;
    flameWave(p, w);
  }

  const mouth = p.p.clone().addScaledVector(p.f, 5);
  w.hooks.fx.flame(
    mouth,
    p.flameDir
      .clone()
      .multiplyScalar(150 + p.speed)
      .addScaledVector(p.v, 0.5),
  );
};

const fireSwarm = (p: Pilot, w: PilotWorld, locks: FoeView[]) => {
  const main = locks.filter((e) => e.kind !== "mine");
  p.locks = (main.length ? main : locks).map((e) => e.id);
  p.salvo = 6;
  p.gap = 0;
  launchRocket(p, w);
  w.hooks.sound("rocket", 0.6);

  if (p.locks.length > 1) {
    w.hooks.info(`SWARM  /  ${p.locks.length} LOCKS`, 0.87);
  }

  w.hooks.special(0, p.locks.slice(0, 6));
};

const fireSpecial = (p: Pilot, w: PilotWorld, locks: FoeView[]) => {
  const [first] = locks;

  if (p.special === 0) {
    fireSwarm(p, w, locks);
  } else if (p.special === 2) {
    p.flameTime = 1.379;
    p.flameTick = 0;
    p.flameDir.copy(p.f);
    w.hooks.sound("inferno", 0.98);
    w.hooks.special(2, []);
  } else if (first && p.special === 1) {
    fireArc(p, w, first);
    w.hooks.special(1, p.plasma?.ids ?? []);
  } else if (first) {
    p.tether = { age: 0, flight: 0.07 + first.dist / 959, live: false, target: first.id };
    w.hooks.sound("harpoon", 0.97);
    w.hooks.special(3, [first.id]);
  }
};

const weapons = (p: Pilot, input: Frame, w: PilotWorld, dt: number) => {
  coolWeapons(p, dt);
  magneticTow(p, w, dt);
  tickBurns(p, w, dt);

  if (p.salvo) {
    p.gap -= dt;

    if (p.gap <= 0) {
      launchRocket(p, w);
    }
  }

  tickFlame(p, w, dt);
  const wait = p.cooldowns[p.special] ?? 0;
  const def = SPECIALS[p.special] ?? SPECIALS[0];

  if (!w.armed || p.arming || wait || !input.special || !def) {
    return;
  }

  const locks = inFront(p, w, p.special, p.special === 3);

  if ((p.special === 1 || p.special === 3) && !locks.length) {
    if (!p.prompt) {
      p.prompt = 1.52;
      w.hooks.info(`AIM WITHIN ${Math.round(def.range / 10) * 10} M`, 0.69);
    }

    return;
  }

  p.cooldowns[p.special] = def.wait;
  p.arming = 0.78;
  p.kick = 0.11;
  fireSpecial(p, w, locks);
};

/** Damage this page's own plane. Returns true when it was shot down. */
export const hurtPilot = (
  p: Pilot,
  w: PilotWorld,
  hit: number,
  from: THREE.Vector3 | null,
  impact: boolean,
  cause: string,
) => {
  if (p.recover || p.out || (impact ? p.impact > 0 : p.safe > 0 || p.rollAge > 0.081)) {
    return false;
  }

  if (impact) {
    p.impact = 0.67;
  }

  p.hp = Math.max(0, p.hp - (impact ? hit : Math.max(1, Math.round(hit * w.level.damage))));
  p.red = 0.425;
  p.safe = 0.51;
  p.side = from ? Math.sign(from.clone().sub(p.p).dot(p.r)) : 0;
  w.hooks.quake(0.234);
  w.hooks.sound("hit", 1.038);

  if (p.hp > 0) {
    return false;
  }

  p.cause = cause;
  resetPursuit(p);
  w.hooks.fx.blast(p.p, 2.13);
  w.hooks.sound("boom");
  p.boost = false;
  p.recover = RECOVER_TIME;
  p.lives -= 1;
  resetWeapons(p);
  w.hooks.died(cause);

  return true;
};

const deflect = (p: Pilot, n: THREE.Vector3, push: number) => {
  p.p.addScaledVector(n, push + 1.2);
  const away = p.v.clone().normalize();
  away.addScaledVector(n, Math.max(0.42, 0.54 - 1.41 * away.dot(n))).normalize();
  p.yaw = bearing(away);
  p.pitch = clamp(incline(away), -0.97, 0.97);
  p.speed *= 0.71;
  resetStick(p);
  orient(p);
  p.v.copy(p.f).multiplyScalar(p.speed);
};

const hitScenery = (p: Pilot, w: PilotWorld) => {
  const nose = p.p.clone().addScaledVector(p.f, 2.72);
  let contact = surfaceContact(nose, 1.68, w.hull) ?? surfaceContact(p.p, 1.83, w.hull);
  const frontal = !!contact;

  if (!contact) {
    const wing = p.r.clone().applyAxisAngle(p.f, -p.bank - p.spin);

    for (const sign of [-1, 1]) {
      contact = surfaceContact(p.p.clone().addScaledVector(wing, sign * 5.2), 0.91, w.hull);

      if (contact) {
        break;
      }
    }
  }

  if (!contact) {
    return;
  }

  const { n, depth } = contact;
  const closing = Math.max(0, -p.v.dot(n));

  if (closing < 1.6 && depth < 0.83) {
    return;
  }

  const hard = frontal && closing > 47 && closing > p.v.length() * 0.72;
  const point = p.p.clone().addScaledVector(n, -1.5);
  const amount = hard ? 999 : Math.round((frontal ? 19 : 11) + 0.49 * closing);
  hurtPilot(
    p,
    w,
    amount,
    point,
    true,
    w.hull?.visible === true && hullSpace(w.hull, p.p).length() < 1.4
      ? "Dreadnought hull collision"
      : "Impact with a fortress",
  );

  if (p.recover) {
    return;
  }

  deflect(p, n, depth + 0.79);

  if (frontal || closing > 10) {
    w.hooks.fx.blast(point, 0.62, true);
  }
};

const touchMine = (p: Pilot, w: PilotWorld, e: FoeView, l: number) => {
  if (l >= 12.8) {
    return;
  }

  w.hooks.hit(e, 999, e.p, "mine");
  w.hooks.fx.blast(e.p, 2.26);
  w.hooks.sound("boom", 0.75);
  hurtPilot(p, w, 23, e.p, false, "Mine blast");
};

const reachOf = (e: FoeView) => {
  if (e.kind === "fighter") {
    return 3.6 + e.r * 0.646;
  }

  return e.kind === "turret" ? 17.68 : e.r + 3.65;
};

const collide = (p: Pilot, w: PilotWorld, e: FoeView, normal: THREE.Vector3, l: number) => {
  const closing = Math.max(0, -p.v.clone().sub(e.v).dot(normal));
  const counter = p.rollAge > 0.081 || p.boost;

  if (e.kind === "fighter") {
    const fatal = closing > 98 || l < 2.1;
    const glancing = counter ? 12 : Math.min(69, 16 + Math.round(closing * 0.36));
    const mine = fatal && !counter ? 999 : glancing;
    const theirs = fatal || e.ram || counter ? 999 : 29 + Math.round(closing * 0.36);
    hurtPilot(p, w, mine, e.p, true, e.ram ? "Rammed by an enemy" : "Midair collision");
    w.hooks.hit(e, theirs, e.p, "ram");

    return;
  }

  const scrape = counter ? 17 : 34;
  const cause = `Collision with ${e.kind === "turret" ? "flak battery" : e.kind}`;
  hurtPilot(p, w, closing > 49 && !counter ? 999 : scrape, e.p, true, cause);
  w.hooks.hit(e, Math.max(33, closing * (counter ? 1.9 : 1.34)), p.p, "ram");
};

const collideFoes = (p: Pilot, w: PilotWorld) => {
  for (const e of w.foes) {
    if (e.hp <= 0 || p.recover) {
      continue;
    }

    const d = p.p.clone().sub(e.p);
    const l = d.length();

    if (e.kind === "mine") {
      touchMine(p, w, e, l);
      continue;
    }

    if (l >= reachOf(e) || p.impact > 0) {
      continue;
    }

    const normal = l > 0.001 ? d.multiplyScalar(1 / l) : V(1, 0, 0);
    collide(p, w, e, normal, l);

    if (!p.recover) {
      deflect(p, normal, 1.58);
    }
  }
};

const tickPilot = (p: Pilot, dt: number) => {
  p.delay = p.delay > 0 ? p.delay - dt : 0;
  p.safe = Math.max(0, p.safe - dt);
  p.rollAge = Math.max(0, p.rollAge - dt);
  p.rollCD = Math.max(0, p.rollCD - dt);
  p.jam = Math.max(0, p.jam - dt);
  p.red = Math.max(0, p.red - dt);
};

const fallWreck = (p: Pilot, dt: number) => {
  p.recover = Math.max(0, p.recover - dt);
  p.v.multiplyScalar(0.97);
  p.p.addScaledVector(p.v, dt);
  p.p.y -= dt * 20 * (RECOVER_TIME - p.recover);
};

const pickSpecial = (p: Pilot, w: PilotWorld, next: number) => {
  p.special = next;
  w.hooks.info(SPECIALS[p.special]?.tip ?? "", 1.32);
  w.hooks.sound("rack", 0.77);
};

const readMoves = (p: Pilot, input: Frame, w: PilotWorld) => {
  if (input.roll && !p.rollCD && w.armed) {
    p.rollAge = ROLL_TIME;
    p.rollCD = 2.185 * (p.plane === 2 ? 0.75 : 1);
    p.rollDir = input.roll;
    w.hooks.sound("roll", 0.8);
  }

  if (input.swap) {
    pickSpecial(p, w, (p.special + input.swap + 4) % 4);
  }

  if (input.pick >= 0 && input.pick !== p.special) {
    pickSpecial(p, w, input.pick);
  }

  p.spin = p.rollAge ? -TAU * p.rollDir * smooth(ROLL_TIME, 0, p.rollAge) : 0;
};

const throttle = (p: Pilot, input: Frame, w: PilotWorld, dt: number) => {
  const acc = input.boost && !p.empty;

  if (acc && !p.boost) {
    w.hooks.sound("boost", 0.742);
  }

  p.boost = acc;
  const refill = p.plane === 1 ? 23.8 : 17;
  p.charge = clamp(p.charge + dt * (acc ? -29 : refill), 0, 100);

  if (!p.charge) {
    p.empty = true;
  }

  if (p.charge > 21) {
    p.empty = false;
  }
};

const move = (p: Pilot, w: PilotWorld, target: FoeView | null, dt: number) => {
  const brake =
    p.focus && target !== null && w.clock >= p.extendUntil && target.dist < 158 && target.dist > 18;

  const speed = (p.kit.speed + (p.boost ? 48 : 0)) * (brake && !p.boost ? 0.623 : 1);
  p.speed = mix(p.speed, speed, damp(2.79, dt));
  orient(p);
  p.v.copy(p.f).multiplyScalar(p.speed);

  if (p.rollAge) {
    p.v.addScaledVector(p.r, p.rollDir * 55 * Math.sin((PI * p.rollAge) / ROLL_TIME));
  }

  p.p.addScaledVector(p.v, dt);
  p.p.y = clamp(p.p.y, FLOOR, CEILING);
};

/** One frame of the local plane: flight, guns, specials and what it ran into. */
export const stepPilot = (p: Pilot, input: Frame, w: PilotWorld, dt: number) => {
  tickPilot(p, dt);

  if (p.recover > 0 || p.out) {
    fallWreck(p, dt);

    return;
  }

  p.impact = Math.max(0, p.impact - dt);
  readMoves(p, input, w);
  throttle(p, input, w, dt);
  move(p, w, guide(p, input, w, dt), dt);
  hitScenery(p, w);

  if (!p.recover) {
    collideFoes(p, w);
  }

  if (p.recover) {
    return;
  }

  p.shotAge += dt;
  const cooling = p.shotAge > 0.149 ? 49 : 8;
  p.heat = Math.max(0, p.heat - dt * (p.jam ? 85 : cooling));

  if (input.fire && w.armed) {
    fireGuns(p, w);
  }

  weapons(p, input, w, dt);
};

/** Where a respawned plane comes back: behind the objective, nose on it. */
export const respawnPoint = (marker: THREE.Vector3 | null) => {
  const destination = marker ? marker.clone() : V(0, 58, 0);
  const v = V(-destination.x, 0, -destination.z);

  if (v.lengthSq() < 12) {
    v.z = 1;
  }

  v.normalize();
  const at = destination.clone().addScaledVector(v, 243);
  at.y = clamp(destination.y + 21, 10, 200);

  return { at, look: destination };
};

const stopAtCover = (b: Shot, a: THREE.Vector3, w: PilotWorld) => {
  const cover = closestCover(a, b.p, b.rocket ? 0.68 : 0.06);

  if (!cover) {
    return false;
  }

  b.p.lerpVectors(a, b.p, cover.t);
  w.hooks.fx.blast(b.p, b.rocket ? 1.29 : 0.57, !b.rocket);

  return true;
};

const trackRocket = (b: Shot, w: PilotWorld, dt: number) => {
  b.speed = Math.min(291, b.speed + dt * 404);

  if (b.age > 0.094 && !b.foiled) {
    let aim = b.aim === null ? undefined : w.byId.get(b.aim);

    if (!aim || aim.hp <= 0) {
      let dist = 394;
      b.aim = null;

      for (const e of w.foes) {
        if (e.hp <= 0 || e.hidden || e.kind === "mine") {
          continue;
        }

        const d = e.p.clone().sub(b.p);
        const l = d.length();

        if (l < dist && d.dot(b.v) > l * b.speed * 0.68) {
          b.aim = e.id;
          aim = e;
          dist = l;
        }
      }
    }

    if (aim && aim.hp > 0) {
      const d = aim.p.clone().sub(b.p);
      const t = d.length() / b.speed;

      if (d.dot(b.v) > -10 * b.speed) {
        const seek = d.addScaledVector(aim.v, Math.min(0.65, t) * 0.906).setLength(b.speed);
        b.v.lerp(seek, damp(aim.evade > 0 && aim.role === 3 ? 3.4 : 11.35, dt));
      }
    }
  }

  b.v.setLength(b.speed);
};

const homeShot = (b: Shot, w: PilotWorld, dt: number) => {
  const aim = b.aim === null ? undefined : w.byId.get(b.aim);

  if (!aim || aim.hp <= 0) {
    return;
  }

  const d = aim.p.clone().sub(b.p);
  const len = d.length();

  if (d.dot(b.v) > 0) {
    const want = d
      .addScaledVector(aim.v, len / b.speed)
      .normalize()
      .multiplyScalar(b.speed);

    b.v.lerp(want, damp(3.55, dt)).setLength(b.speed);
  }
};

const shotSmoke = (b: Shot, old: THREE.Vector3, w: PilotWorld, dt: number) => {
  if (b.rocket && Math.floor(27 * b.age) !== Math.floor(27 * (b.age - dt))) {
    if (b.age > 0.24) {
      w.hooks.fx.smoke(old, 0.678);
    }

    if (b.tail) {
      w.hooks.fx.trail(b.tail, old, 0.628, 0xff_d1_5a, 0.251);
    }

    b.tail = old;
  }

  if (b.bad && b.flak && Math.floor(16 * b.age) !== Math.floor(16 * (b.age - dt))) {
    w.hooks.fx.smoke(old, 0.732, true);
  }
};

const enemyRound = (b: Shot, old: THREE.Vector3, p: Pilot | null, w: PilotWorld) => {
  if (!p) {
    return false;
  }

  if (!p.recover && !p.out && segmentDistanceSq(old, b.p, p.p) < (b.flak ? 10 : 6.74) ** 2) {
    if (!b.cosmetic) {
      hurtPilot(p, w, b.damage, b.p, false, b.cause || "Flak barrage");
    }

    w.hooks.fx.blast(b.p, b.flak ? 1.34 : 0.81, true);

    return true;
  }

  if (!b.passed && b.p.distanceToSquared(p.p) < 28 ** 2 && b.p.clone().sub(p.p).dot(b.v) > 0) {
    b.passed = true;
    w.hooks.sound("pass", b.flak ? 0.94 : 0.68, clamp(b.p.clone().sub(p.p).dot(p.r) / 14, -1, 1));
  }

  return false;
};

const friendlyRound = (b: Shot, old: THREE.Vector3, w: PilotWorld) => {
  if (w.hull?.visible === true && hullSpace(w.hull, b.p).lengthSq() < 1) {
    w.hooks.fx.blast(b.p, 0.722, true);

    return true;
  }

  const pad = b.rocket ? 1.47 : 0.821;

  const struck = w.foes.find(
    (e) => e.hp > 0 && segmentDistanceSq(old, b.p, e.p) <= (e.r + pad) ** 2,
  );

  if (!struck) {
    return false;
  }

  if (!b.cosmetic) {
    w.hooks.hit(struck, b.damage, b.p, b.rocket ? "rocket" : "gun");
  }

  w.hooks.fx.blast(b.p, b.rocket ? 0.748 : 0.42, !b.rocket);

  return true;
};

const stepShot = (b: Shot, p: Pilot | null, w: PilotWorld, dt: number) => {
  const old = b.p.clone();
  b.age += dt;

  if (b.rocket) {
    trackRocket(b, w, dt);
  } else {
    homeShot(b, w, dt);
  }

  b.p.addScaledVector(b.v, dt);
  shotSmoke(b, old, w, dt);

  if (stopAtCover(b, old, w) || b.age > b.life) {
    return true;
  }

  return b.bad ? enemyRound(b, old, p, w) : friendlyRound(b, old, w);
};

export const stepShots = (p: Pilot | null, w: PilotWorld, dt: number) => {
  const { shots } = w;

  for (let j = shots.length - 1; j >= 0; j -= 1) {
    const b = shots[j];

    if (b && stepShot(b, p, w, dt)) {
      shots.splice(j, 1);
    }
  }
};
