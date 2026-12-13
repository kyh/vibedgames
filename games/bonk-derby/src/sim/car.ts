import {
  ATTACK_BUFFER,
  BOOST_MIN,
  BOOST_REFILL,
  BOOST_REST,
  BOOST_SECONDS,
  CAR_NOSE,
  CAR_RADIUS,
  CLASH_SPEED,
  COMBO_SECONDS,
  CREDIT_SECONDS,
  DAMAGE_GAIN,
  DAMAGE_MAX,
  BASE_MASS,
  DASH_SPEED,
  MAX_SPEED,
  DROP_HEIGHT,
  FALL_SECONDS,
  HIT_LOCK_ANY,
  HIT_LOCK_SAME,
  HOP,
  JUGGLE_FORGET,
  JUGGLE_LIFT,
  JUGGLE_MOST,
  JUGGLE_STUN,
  LANDING_KEEPS,
  LOB_AIR_MOST,
  LOB_KEEPS,
  LOB_LIFT,
  LOB_STEEP,
  PUNCH_LUNGE,
  REBOUND_READY,
  REBOUND_SECONDS,
  REBOUND_SLOWS,
  REEL_SECONDS,
  SAFE_SECONDS,
  SPECIAL_BUFFER,
  SPEED_THROW,
  STAGGER_EASE,
  STAGGER_MOST,
  THROW_SCALE,
} from "../shared/constants.ts";
import { edgeDistance, inward } from "./arena.ts";
import type { Arena, Spawn } from "./arena.ts";
import {
  CAR_KINDS,
  KINDS,
  PUNCH_HALF_WIDTH,
  PUNCH_REACH,
  SCOOP_HALF_WIDTH,
  SCOOP_LIFT,
  SCOOP_REACH,
  SLAM_RADIUS,
} from "./kinds.ts";
import type { AttackKind, CarKind, KindDef } from "./kinds.ts";
import {
  GIANT_POWER,
  GIANT_RADIUS,
  GIANT_SCALE,
  GIANT_WEIGHT,
  MAGNET_LOCK,
  MAGNET_STAGGER,
  MOD_SECONDS,
  SPRING_HEIGHT,
} from "./specials.ts";
import type { ModKind, SpecialKind } from "./specials.ts";
import { AIR_GRAVITY, IDLE, LOOSE_DRAG, headingQuat } from "./vehicle.ts";
import type { Controls, Jolt } from "./vehicle.ts";

export interface CarInput {
  /** The wheel: -1 full left … 1 full right. */
  steer: number;
  /** The pedal: -1 full reverse … 1 full ahead. */
  gas: number;
  /** The attack button went down this step. */
  attack: boolean;
  /** The special button went down this step. */
  special: boolean;
  boost: boolean;
}

export const NO_INPUT: CarInput = {
  attack: false,
  boost: false,
  gas: 0,
  special: false,
  steer: 0,
};

export type AttackPhase = "idle" | "windup" | "strike" | "hold" | "retract";

/** drive: on the board. fall: over the edge. out: gone, waiting. drop: coming back down. */
export type CarMode = "drive" | "fall" | "out" | "drop";

/** What threw a car: a car's own attack, a special, the board, or another car landing. */
export type HitHow =
  | AttackKind
  | "ram"
  | "bumper"
  | "sweeper"
  | "piston"
  | "land"
  | "rocket"
  | "seeker"
  | "mine"
  | "shock"
  | "magnet"
  | "zap"
  | "stomp"
  | "oil";

export interface Hit {
  /** Unique per blow, so one sent twice lands once. */
  id: string;
  /** The car that dealt it, or "" for the board's own toys. */
  by: string;
  how: HitHow;
  /** Unit direction of the throw. */
  dx: number;
  dz: number;
  /** How far it throws a fresh car of even weight. */
  reach: number;
  /** Points of damage it adds. */
  damage: number;
  /** Seconds the car is left with no wheel, if longer than the throw itself. */
  stun: number;
  /** How high it tosses the car, against an ordinary blow. */
  lift: number;
}

export interface Car {
  key: string;
  bot: boolean;
  kind: CarKind;
  x: number;
  y: number;
  z: number;
  /** Heading, radians: 0 is +x, a quarter turn is +z. */
  a: number;
  vx: number;
  vy: number;
  vz: number;
  /** The chassis as the world has it: rotation (x, y, z, w) and spin about the world's axes. */
  q: [number, number, number, number];
  wx: number;
  wy: number;
  wz: number;
  /** How upright it is: 1 on its wheels, 0 on its side, -1 on its roof. */
  up: number;
  /** Wheels on the floor (0–4), those of them on something that stands still, and seconds since the last one left it. */
  wheels: number;
  floor: number;
  air: number;
  /** Off the floor long enough that coming back down is a landing. */
  flying: boolean;
  /** 1 or -1 while it is in a handbrake slide that way. */
  sliding: number;
  /** Seconds its middle has hung over an edge without going. */
  edge: number;
  /** Velocity as the last step began: what a collision in that step met. */
  pvx: number;
  pvz: number;
  /** What the wheels are asked this step. */
  drive: Controls;
  /** Blows not yet handed to the body. */
  jolts: Jolt[];
  /** Speed the last step took off it against something solid standing on the board: 0 if nothing did. */
  knock: number;
  /** Its place was set by hand: the body is to be put there, not read. */
  warp: boolean;
  /** Seconds left without the wheel after a hit. */
  stagger: number;
  /** Seconds left sliding on oil. */
  slip: number;
  /** -1 … 1, how hard the nose is swinging: the body leans on it. */
  steer: number;
  meter: number;
  boosting: boolean;
  rest: number;
  phase: AttackPhase;
  phaseT: number;
  buffer: number;
  /** Seconds the special's button is still remembered. */
  wish: number;
  cooldown: number;
  /** The length of the cooldown now running, for the ring. */
  cooldownOf: number;
  /** Attacks in a row handed back by a rebound, whether the next one was, and seconds it has to be thrown in. */
  combo: number;
  refunded: boolean;
  comboT: number;
  landed: boolean;
  struck: Set<string>;
  /** Attacks thrown this round. */
  attacks: number;
  /** Damage taken since it last dropped in: the more, the further it flies. */
  damage: number;
  mode: CarMode;
  modeT: number;
  safe: number;
  /** Times this car has gone over the edge this round. */
  falls: number;
  /** Who gets the next fall, and seconds since they earned it. */
  lastBy: string;
  lastByT: number;
  /** Who got the last fall: "" if it fell on its own. Kept until the next one. */
  outBy: string;
  /** Kept off the board for now: a car that is out stays out while this is set. */
  held: boolean;
  /** Times this car has been thrown this round, and the last blow it took. */
  launches: number;
  hitId: string;
  hitHow: HitHow;
  /** Whether the last blow from a car has paid its rebound, and rebounds this round. */
  rebounded: boolean;
  rebounds: number;
  /** Whose attack the last rebound handed back: "" if it was nobody's. */
  reboundBy: string;
  /**
   * The car whose basic attack threw it last, seconds since that blow, and
   * seconds since it that it has had its wheels on the floor: "" once the
   * juggle is forgotten, or another kind of blow has taken it.
   */
  reelBy: string;
  reelT: number;
  landT: number;
  /** Blows it has taken in one juggle: each stuns and lifts it less than the one before. */
  chain: number;
  lockAny: number;
  locks: Map<string, number>;
  /** The special it carries, the number it has used this round and the last of them. */
  special: SpecialKind | "";
  uses: number;
  usedKind: SpecialKind | "";
  mod: ModKind;
  modT: number;
  /** In the air off a spring: it stomps where it lands. */
  hop: boolean;
}

/** What one step of one car did, for whoever draws and scores it. */
export interface CarEvents {
  /** The attack went off. */
  struck: boolean;
  /** The attack ended without touching anyone. */
  whiffed: boolean;
  /** Wheels back on the floor after a throw or a drop. */
  landed: boolean;
  /** Came down off a spring. */
  stomped: boolean;
  /** Went over the edge this step. */
  fell: boolean;
  /** Finished falling: one fall on the counter. */
  out: boolean;
  /** The special let go this step. */
  used: SpecialKind | "";
}

export const makeCar: (key: string, bot: boolean, kind?: CarKind) => Car = (
  key,
  bot,
  kind = "bumper",
) => ({
  a: 0,
  air: 0,
  attacks: 0,
  boosting: false,
  bot,
  buffer: 0,
  chain: 0,
  combo: 0,
  comboT: 0,
  cooldown: 0,
  cooldownOf: KINDS[kind].cooldown,
  damage: 0,
  drive: IDLE,
  edge: 0,
  falls: 0,
  floor: 4,
  flying: false,
  held: false,
  hitHow: "punch",
  hitId: "",
  hop: false,
  jolts: [],
  key,
  kind,
  knock: 0,
  landT: 0,
  landed: false,
  lastBy: "",
  lastByT: CREDIT_SECONDS,
  launches: 0,
  lockAny: 0,
  locks: new Map<string, number>(),
  meter: 1,
  mod: "",
  modT: 0,
  mode: "out",
  modeT: 0,
  outBy: "",
  phase: "idle",
  phaseT: 0,
  pvx: 0,
  pvz: 0,
  q: [...headingQuat(0)],
  reboundBy: "",
  rebounded: true,
  rebounds: 0,
  reelBy: "",
  reelT: 0,
  refunded: false,
  rest: 0,
  safe: 0,
  sliding: 0,
  slip: 0,
  special: "",
  stagger: 0,
  steer: 0,
  struck: new Set<string>(),
  up: 1,
  usedKind: "",
  uses: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  warp: true,
  wheels: 4,
  wish: 0,
  wx: 0,
  wy: 0,
  wz: 0,
  x: 0,
  y: 0,
  z: 0,
});

const clearMotion = (car: Car, spawn: Spawn) => {
  Object.assign(car, {
    a: spawn.a,
    air: 0,
    boosting: false,
    buffer: 0,
    chain: 0,
    combo: 0,
    comboT: 0,
    damage: 0,
    drive: IDLE,
    edge: 0,
    floor: 0,
    flying: false,
    hop: false,
    knock: 0,
    landT: 0,
    lastBy: "",
    lastByT: CREDIT_SECONDS,
    lockAny: 0,
    mod: "",
    modT: 0,
    modeT: 0,
    phase: "idle",
    phaseT: 0,
    pvx: 0,
    pvz: 0,
    q: [...headingQuat(spawn.a)],
    reboundBy: "",
    rebounded: true,
    reelBy: "",
    reelT: 0,
    refunded: false,
    sliding: 0,
    slip: 0,
    stagger: 0,
    steer: 0,
    up: 1,
    vx: 0,
    vy: 0,
    vz: 0,
    warp: true,
    wheels: 0,
    wish: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    x: spawn.x,
    z: spawn.z,
  } satisfies Partial<Car>);
  car.jolts.length = 0;
  car.locks.clear();
  car.struck.clear();
};

/** A new round: on the grid, wheels down, everything this round counts back at zero. */
export const gridCar = (car: Car, spawn: Spawn) => {
  clearMotion(car, spawn);
  Object.assign(car, {
    attacks: 0,
    cooldown: 0,
    falls: 0,
    held: false,
    hitId: "",
    launches: 0,
    meter: 1,
    mode: "drive",
    outBy: "",
    rebounds: 0,
    safe: 0,
    special: "",
    usedKind: "",
    uses: 0,
    wheels: 4,
    y: 0.05,
  } satisfies Partial<Car>);
};

/** Back from a fall: dropped in over `spawn`, untouchable until a moment after it lands. */
export const dropCar = (car: Car, spawn: Spawn) => {
  clearMotion(car, spawn);
  Object.assign(car, {
    cooldown: 0,
    flying: true,
    meter: Math.max(car.meter, 0.5),
    mode: "drop",
    safe: SAFE_SECONDS,
    y: DROP_HEIGHT,
  } satisfies Partial<Car>);
};

/** A car's mass and size against an ordinary one, by its kind and the special that has hold of it. */
export const bulkOf = (kind: CarKind, mod: ModKind) => ({
  mass: BASE_MASS * KINDS[kind].weight * (mod === "giant" ? GIANT_WEIGHT : 1),
  scale: mod === "giant" ? GIANT_SCALE : 1,
});

export const carScale = (car: Car) => (car.mod === "giant" ? GIANT_SCALE : 1);
export const carRadius = (car: Car) => CAR_RADIUS * (car.mod === "giant" ? GIANT_RADIUS : 1);

/** A blow throws this car 1/weight as far. */
export const carWeight = (car: Car) =>
  KINDS[car.kind].weight * (car.mod === "giant" ? GIANT_WEIGHT : 1);

const carPower = (car: Car) => KINDS[car.kind].power * (car.mod === "giant" ? GIANT_POWER : 1);

/** How far a blow of `reach` throws a car carrying `damage` and weighing `weight`. */
export const launchOf = (reach: number, damage: number, weight: number) =>
  (reach * (1 + damage * DAMAGE_GAIN)) / weight;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * A throw of `reach` as the body takes it: the speed along the floor and up
 * off it that carry a loose car about `reach * THROW_SCALE`, the seconds it is
 * in the air and sliding, and how hard it is sent tumbling. A blow with enough
 * `lift` is a lob: steep, and in the air the whole way, so it clears a roof.
 */
export const throwOf = (reach: number, lift = 1) => {
  const far = reach * THROW_SCALE;
  const tumble = clamp((far - 3.5) / 11, 0, 1);

  if (lift >= LOB_LIFT) {
    const steep = Math.sqrt((far * LOB_KEEPS * AIR_GRAVITY) / (2 * LOB_STEEP));
    const air = Math.min(LOB_AIR_MOST, (2 * steep * LOB_STEEP) / AIR_GRAVITY);

    return {
      air,
      seconds: air,
      speed: (far * LOB_KEEPS) / air,
      tumble,
      up: (air * AIR_GRAVITY) / 2,
    };
  }

  const slide = far / LANDING_KEEPS;
  const up = Math.sqrt(2 * AIR_GRAVITY * HOP * clamp(reach / 5, 0.3, 2.4) * lift);
  const air = (2 * up) / AIR_GRAVITY;
  const speed = LOOSE_DRAG * (-air + Math.sqrt(air * air + (2 * slide) / LOOSE_DRAG));

  return { air, seconds: air + speed / LOOSE_DRAG, speed, tumble, up };
};

/** Still under the blow that threw it: in the air, or sliding with no wheel. */
export const thrown = (car: Car) =>
  car.mode === "drive" && (car.flying || car.stagger > STAGGER_EASE);

/** Who landed the blow with this id: "" for the board's own toys. */
export const hitter = (hitId: string) =>
  hitId.startsWith("hz-") ? "" : (hitId.split(":")[0] ?? "");

/** Is this car on its wheels, for anything that needs the floor under it? */
export const grounded = (car: Car) => car.wheels >= 2 && car.up > 0.6;

const windupOf = (car: Car) => KINDS[car.kind].windup;

/** Seconds since this car's attack went off: negative while it winds up, large when idle. */
export const attackClock = (car: Car) => {
  const def = KINDS[car.kind];

  if (car.phase === "windup") {
    return car.phaseT - windupOf(car);
  }

  if (car.phase === "strike") {
    return car.phaseT;
  }

  if (car.phase === "hold") {
    return def.strike + car.phaseT;
  }

  return car.phase === "retract" ? def.strike + def.hold + car.phaseT : 99;
};

/**
 * How an attack looks `t` seconds after it went off (negative: winding up).
 * A punch or a scoop is how far the plate is out, in world units; the rest run
 * 0–1 (a whirl is how far round it has come).
 */
export const swingAt = (kind: CarKind, t: number) => {
  const def = KINDS[kind];
  const out = def.strike + def.hold;

  if (def.attack === "punch" || def.attack === "scoop") {
    const reach = def.attack === "punch" ? PUNCH_REACH : SCOOP_REACH;

    if (t < 0) {
      return -0.3;
    }

    return t < out
      ? reach * Math.min(1, t / (def.strike * 0.5))
      : reach * Math.max(0, 1 - (t - out) / def.retract);
  }

  if (t < 0) {
    return 0;
  }

  if (def.attack === "spin") {
    return t < def.strike ? t / def.strike : 0;
  }

  if (def.attack === "shot") {
    return Math.max(0, 1 - t / 0.2);
  }

  return t < out ? 1 : Math.max(0, 1 - (t - out) / def.retract);
};

/** 0 just fired … 1 ready again. */
export const attackReady = (car: Car) =>
  car.cooldown <= 0 ? 1 : 1 - Math.min(1, car.cooldown / car.cooldownOf);

export const wrapAngle = (a: number) => {
  const turn = Math.PI * 2;
  const r = ((a % turn) + turn) % turn;

  return r > Math.PI ? r - turn : r;
};

const STICK_BACK = 1.92;
const STICK_BLEND = 0.52;

/**
 * A stick as the driver sees it, the car's nose up the screen: `sx` right,
 * `sy` ahead. Ahead is the pedal, across is the wheel, and pulling back past
 * the side backs the car up, the wheel still turned the way the thumb leans.
 */
export const stickInput = (sx: number, sy: number) => {
  // WARNING: forward and reverse blend across STICK_BLEND; a hard switch makes a thumb held back-and-sideways flip the car between them.
  const size = Math.min(1, Math.hypot(sx, sy));

  if (size < 0.15) {
    return { gas: 0, steer: 0 };
  }

  const off = Math.atan2(sx, sy);
  const back = clamp((Math.abs(off) - STICK_BACK) / STICK_BLEND, 0, 1);
  const ahead = size * Math.min(1, 0.3 + Math.max(0, Math.cos(off)));
  const wheel = clamp(off / 0.7, -1, 1) * Math.min(1, size * 1.2);
  const reversed = Math.sign(off) * clamp((Math.PI - Math.abs(off)) / 0.6, 0, 1);

  return {
    gas: ahead + (-size - ahead) * back,
    steer: wheel + (reversed - wheel) * back,
  };
};

/** Is (x, z) inside the box in front of this car that its punch or scoop sweeps? */
export const inFront = (car: Car, x: number, z: number, radius: number) => {
  const scoop = KINDS[car.kind].attack === "scoop";
  const cos = Math.cos(car.a);
  const sin = Math.sin(car.a);
  const along = (x - car.x) * cos + (z - car.z) * sin;
  const across = Math.abs(-(x - car.x) * sin + (z - car.z) * cos);
  const scale = carScale(car);

  return (
    along > 0.2 &&
    along < CAR_NOSE * scale + (scoop ? SCOOP_REACH : PUNCH_REACH) * scale + radius * 0.6 &&
    across < (scoop ? SCOOP_HALF_WIDTH : PUNCH_HALF_WIDTH) * scale + radius * 0.7
  );
};

/** The blow this car's attack deals to something at (x, z). */
export const attackHit = (car: Car, x: number, z: number, id: string) => {
  const def = KINDS[car.kind];
  const cos = Math.cos(car.a);
  const sin = Math.sin(car.a);
  const gap = Math.hypot(x - car.x, z - car.z) || 1;
  const ox = (x - car.x) / gap;
  const oz = (z - car.z) / gap;
  const speed = Math.max(0, car.vx * cos + car.vz * sin);
  let dx = cos * 0.7 + ox * 0.3;
  let dz = sin * 0.7 + oz * 0.3;
  let reach = def.throw + speed * SPEED_THROW;

  if (def.attack === "slam") {
    dx = ox;
    dz = oz;
    reach = def.throw * (1 - 0.35 * Math.min(1, gap / SLAM_RADIUS));
  } else if (def.attack === "spin") {
    dx = ox * 0.75 - oz * 0.55;
    dz = oz * 0.75 + ox * 0.55;
    reach = def.throw;
  }

  const length = Math.hypot(dx, dz) || 1;

  return {
    by: car.key,
    damage: def.damage * (car.mod === "giant" ? 1.2 : 1),
    dx: dx / length,
    dz: dz / length,
    how: def.attack,
    id,
    lift: def.attack === "scoop" ? SCOOP_LIFT : 1,
    reach: reach * carPower(car),
    stun: 0,
  } satisfies Hit;
};

/** A shove with no stagger: recoil, a lunge, a dash. `speed` is what it adds along (dx, dz). */
export const nudge = (car: Car, dx: number, dz: number, speed: number, up = 0) => {
  car.jolts.push({ sx: 0, sy: 0, sz: 0, x: dx * speed, y: up, z: dz * speed });
};

/** Two bumpers met: this car bounces back off the other, nobody is thrown. */
export const clash = (car: Car, dx: number, dz: number) => {
  car.jolts.push({
    sx: 0,
    sy: 0,
    sz: 0,
    x: dx * CLASH_SPEED - car.vx,
    y: 3,
    z: dz * CLASH_SPEED - car.vz,
  });
  car.phase = "retract";
  car.phaseT = 0;
  car.landed = true;
};

/**
 * Would this car's bumper meet a punch coming along (dx, dz)? Only while its own
 * punch is out and pointed back at the blow.
 */
export const wouldClash = (car: Car, hit: Hit) =>
  hit.how === "punch" &&
  KINDS[car.kind].attack === "punch" &&
  (car.phase === "strike" || car.phase === "hold") &&
  Math.cos(car.a) * hit.dx + Math.sin(car.a) * hit.dz < -0.5;

const BASIC = new Set<HitHow>(CAR_KINDS.map((kind) => KINDS[kind].attack));

/** Is this blow a car's own attack, not a special, a ram or one of the board's toys? */
export const basic = (how: HitHow) => BASIC.has(how);

const lockOf = (hit: Hit) => (hit.how === "ram" ? `ram:${hit.by}` : hit.by || hit.how);

/** Can this blow land at all: on the board, not just back, not just hit by the same car. */
export const canHit = (car: Car, hit: Hit) => {
  if (car.mode !== "drive" || car.safe > 0 || car.hitId === hit.id) {
    return false;
  }

  if (hit.how === "land") {
    return true;
  }

  const shoved = car.hitHow === "ram" || car.hitHow === "land";
  const open = car.lockAny <= 0 || (hit.how !== "ram" && shoved);

  return open && (car.locks.get(lockOf(hit)) ?? 0) <= 0;
};

/** What `takeHit` answers when a blow does not throw the car. */
export const MISSED = -1;
export const BLOCKED = -2;

/** What a blow keeps of its stun and of its lift on a car `link` blows into a juggle. */
export const juggled = (link: number) => ({
  lift: JUGGLE_LIFT ** Math.min(link, JUGGLE_MOST),
  stun: JUGGLE_STUN ** Math.min(link, JUGGLE_MOST),
});

const ROLL_HEIGHT = 0.85;
const ROLL_TWICE = 1.1;
const ROCK_MOST = 0.65;

const turnsOf = (flight: ReturnType<typeof throwOf>) => {
  if (flight.up ** 2 / (2 * AIR_GRAVITY) < ROLL_HEIGHT) {
    return 0;
  }

  return flight.air > ROLL_TWICE ? 2 : 1;
};

const throwCar = (car: Car, hit: Hit, reach: number, link: number) => {
  const soft = hit.how === "ram" || hit.how === "land";
  const spun = !soft && hit.how !== "magnet";
  const worn = juggled(link);
  const flight = throwOf(reach, hit.lift * worn.lift);
  const keep = soft ? 0.5 : 0.2;
  const side = Math.sin(car.a) * hit.dx - Math.cos(car.a) * hit.dz >= 0 ? 1 : -1;
  const turns = spun ? turnsOf(flight) : 0;
  const rock = spun ? Math.min(1.5 + flight.tumble * 8, ROCK_MOST / flight.air) : 0;
  const roll = turns > 0 ? (turns * Math.PI * 2) / flight.air : rock;
  const going = car.vx * hit.dx + car.vz * hit.dz;
  const more = hit.how === "ram" ? Math.max(0, flight.speed - going) : flight.speed;
  const kept = hit.how === "ram" ? 1 : keep;
  car.jolts.push({
    sx: -hit.dz * roll,
    sy: spun ? side * (1 + flight.tumble * 3) : 0,
    sz: hit.dx * roll,
    x: hit.dx * more + car.vx * (kept - 1),
    y: Math.max(0, flight.up - Math.max(0, car.vy)),
    z: hit.dz * more + car.vz * (kept - 1),
  });

  const loose = Math.min(STAGGER_MOST, flight.seconds * (soft ? 0.5 : 0.85)) * worn.stun;

  return loose + STAGGER_EASE;
};

/**
 * Throw the car. Returns how far it will travel, `MISSED` if the blow did not
 * land, or `BLOCKED` if a shield took it.
 */
export const takeHit = (car: Car, hit: Hit) => {
  if (!canHit(car, hit)) {
    return MISSED;
  }

  if (car.mod === "shield" && hit.how !== "land") {
    Object.assign(car, { hitId: hit.id, lockAny: HIT_LOCK_SAME, mod: "", modT: 0 });

    return BLOCKED;
  }

  const fixed = hit.how === "land" || hit.how === "magnet" || hit.how === "zap";
  const reach = fixed ? hit.reach : launchOf(hit.reach, car.damage, carWeight(car));
  const flying = car.stagger > STAGGER_EASE;
  const along = car.vx * hit.dx + car.vz * hit.dz;

  if (hit.by !== "" && hit.how !== "land" && (!flying || along <= 4 || car.lastBy === "")) {
    Object.assign(car, {
      lastBy: hit.by,
      lastByT: 0,
      rebounded: false,
    } satisfies Partial<Car>);
  }

  const blow = hit.how !== "ram" && hit.how !== "land";
  const link = blow ? car.chain : 0;
  car.reelBy = hit.how === "ram" ? "" : car.reelBy;

  if (blow) {
    Object.assign(car, {
      chain: car.chain + 1,
      landT: 0,
      reelBy: basic(hit.how) ? hit.by : "",
      reelT: 0,
    } satisfies Partial<Car>);
  }

  const pulled = hit.how === "magnet";
  const flight = throwCar(car, hit, reach, link);
  Object.assign(car, {
    boosting: false,
    damage: Math.min(DAMAGE_MAX, car.damage + hit.damage),
    hitHow: hit.how,
    hitId: hit.id,
    hop: false,
    launches: car.launches + 1,
    lockAny: HIT_LOCK_ANY,
    phase: "idle",
    phaseT: 0,
    stagger: Math.max(hit.stun, pulled ? MAGNET_STAGGER : flight),
  } satisfies Partial<Car>);
  car.locks.set(lockOf(hit), pulled ? MAGNET_LOCK : HIT_LOCK_SAME);

  return reach;
};

/**
 * Has this thrown car just come off something solid? True once a blow, never
 * off the blow's own shove, and not once the blow is `REBOUND_SECONDS` old.
 */
export const rebounding = (car: Car, speed: number) =>
  !car.rebounded && car.lastBy !== "" && car.mode === "drive" && car.chain > 0 && speed > 0;

/**
 * Mark this throw's rebound as had. If `owed`'s attack threw the car, that car
 * may land on it again at once. Gives back who the rebound went to, or "".
 */
export const payRebound = (car: Car, owed: string) => {
  Object.assign(car, {
    reboundBy: owed,
    rebounded: true,
    rebounds: car.rebounds + 1,
  } satisfies Partial<Car>);
  car.locks.delete(owed);

  return owed;
};

/** Seconds before an attack handed back by a rebound is ready, the `link`th blow in a row on that car. */
export const reboundWait = (link: number) => REBOUND_READY * REBOUND_SLOWS ** Math.max(0, link - 1);

/**
 * A car its attack threw has come off something solid: the attack is back after
 * a beat, a longer one each blow the thrown car has taken without landing.
 */
export const refund = (car: Car, link: number) => {
  Object.assign(car, {
    combo: car.combo + 1,
    comboT: COMBO_SECONDS,
    cooldown: Math.min(car.cooldown, reboundWait(link)),
    refunded: true,
  } satisfies Partial<Car>);
};

const letGo = (car: Car) => {
  const kind = car.special;

  if (kind === "" || car.stagger > STAGGER_EASE || (kind === "spring" && !grounded(car))) {
    return "";
  }

  Object.assign(car, { safe: 0, special: "", usedKind: kind, uses: car.uses + 1 });

  if (kind === "giant" || kind === "turbo" || kind === "shield") {
    car.mod = kind;
    car.modT = MOD_SECONDS[kind];
  } else if (kind === "wrench") {
    car.damage = 0;
  } else if (kind === "spring") {
    car.jolts.push({
      sx: 0,
      sy: 0,
      sz: 0,
      x: 0,
      y: Math.sqrt(2 * AIR_GRAVITY * SPRING_HEIGHT) - car.vy,
      z: 0,
    });
    car.hop = true;
    car.flying = true;
  }

  return kind;
};

const stepTimers = (car: Car, dt: number) => {
  car.buffer = Math.max(0, car.buffer - dt);
  car.cooldown = Math.max(0, car.cooldown - dt);
  car.lockAny = Math.max(0, car.lockAny - dt);
  car.safe = Math.max(0, car.safe - dt);
  car.stagger = Math.max(0, car.stagger - dt);
  car.slip = Math.max(0, car.slip - dt);
  car.lastByT += dt;
  car.comboT = Math.max(0, car.comboT - dt);

  if (car.comboT <= 0 && car.phase === "idle") {
    car.refunded = false;
    car.combo = 0;
  }

  if (car.chain === 0 || car.reelT >= REBOUND_SECONDS) {
    car.rebounded = true;
  }

  if (car.chain > 0) {
    const down = car.mode === "drive" && !thrown(car) && grounded(car) && car.floor >= 2;
    car.reelT += dt;
    car.landT += down ? dt : 0;

    if (car.mode !== "drive" || car.landT >= JUGGLE_FORGET || car.reelT > REEL_SECONDS) {
      Object.assign(car, { chain: 0, reelBy: "" } satisfies Partial<Car>);
    }
  }

  if (car.lastByT >= CREDIT_SECONDS) {
    car.lastBy = "";
  }

  for (const [key, left] of car.locks) {
    if (left <= dt) {
      car.locks.delete(key);
    } else {
      car.locks.set(key, left - dt);
    }
  }

  if (car.mod !== "") {
    car.modT -= dt;

    if (car.modT <= 0) {
      car.mod = "";
    }
  }
};

const strike = (car: Car, def: KindDef, events: CarEvents) => {
  Object.assign(car, {
    attacks: car.attacks + 1,
    combo: car.refunded ? car.combo : 0,
    cooldown: def.cooldown,
    cooldownOf: def.cooldown,
    phase: "strike",
    phaseT: 0,
    refunded: false,
  } satisfies Partial<Car>);
  events.struck = true;
  const cos = Math.cos(car.a);
  const sin = Math.sin(car.a);

  if (def.attack === "dash") {
    const along = car.vx * cos + car.vz * sin;
    const most = MAX_SPEED * def.speed + DASH_SPEED;
    nudge(car, cos, sin, clamp(most - along, 0, DASH_SPEED));
  } else if (def.attack === "shot") {
    nudge(car, -cos, -sin, 2);
  } else if (def.attack === "punch" && car.boosting) {
    nudge(car, cos, sin, PUNCH_LUNGE);
  } else if (def.attack === "slam") {
    nudge(car, 0, 0, 0, Math.min(0, -14 - car.vy));
  }
};

const stepAttack = (car: Car, input: CarInput, dt: number, events: CarEvents) => {
  const def = KINDS[car.kind];

  if (input.attack) {
    car.buffer = ATTACK_BUFFER;
  }

  if (car.phase === "idle") {
    const free = car.cooldown <= 0 && car.stagger <= STAGGER_EASE && car.slip <= 0;

    if (car.buffer > 0 && free && grounded(car)) {
      Object.assign(car, { buffer: 0, landed: false, phase: "windup", phaseT: 0, safe: 0 });
      car.struck.clear();

      if (def.attack === "slam") {
        nudge(car, 0, 0, 0, (AIR_GRAVITY * windupOf(car)) / 2 + 1.5);
      }
    }

    return;
  }

  car.phaseT += dt;

  if (car.phase === "windup" && car.phaseT >= windupOf(car)) {
    strike(car, def, events);
  } else if (car.phase === "strike" && car.phaseT >= def.strike) {
    car.phase = "hold";
    car.phaseT = 0;

    if (!car.landed && def.whiff > def.cooldown) {
      car.cooldown += def.whiff - def.cooldown;
      car.cooldownOf = def.whiff;
      events.whiffed = true;
    }
  } else if (car.phase === "hold" && car.phaseT >= def.hold) {
    car.phase = "retract";
    car.phaseT = 0;
  } else if (car.phase === "retract" && car.phaseT >= def.retract) {
    car.phase = "idle";
    car.phaseT = 0;
  }
};

const stepBoost = (car: Car, want: boolean, dt: number) => {
  if (car.mod === "turbo") {
    car.boosting = want;
    car.meter = 1;

    return;
  }

  car.boosting = want && (car.boosting ? car.meter > 0 : car.meter >= BOOST_MIN);

  if (car.boosting) {
    car.meter = Math.max(0, car.meter - dt / BOOST_SECONDS);
    car.rest = BOOST_REST;
  } else {
    car.rest = Math.max(0, car.rest - dt);

    if (car.rest <= 0) {
      car.meter = Math.min(1, car.meter + dt / BOOST_REFILL);
    }
  }
};

const controlOf = (car: Car) => {
  if (car.stagger > STAGGER_EASE || car.slip > 0) {
    return 0;
  }

  return car.stagger > 0 ? 0.4 + 0.6 * (1 - car.stagger / STAGGER_EASE) : 1;
};

const commitOf = (car: Car, attack: AttackKind) => {
  const out = car.phase === "windup" || car.phase === "strike" || car.phase === "hold";

  if (!out || attack === "spin" || attack === "shot") {
    return 1;
  }

  return attack === "dash" && car.phase === "strike" ? 0.1 : 0.3;
};

const WHIRL_TURNS = 2;

const stepDrive = (car: Car, input: CarInput, dt: number) => {
  const def = KINDS[car.kind];
  const control = controlOf(car);
  const loose = car.stagger > STAGGER_EASE;
  const oiled = car.slip > 0;
  const gas = clamp(input.gas, -1, 1) * control;
  const wheel = clamp(input.steer, -1, 1) * control * commitOf(car, def.attack);
  const turbo = car.mod === "turbo" && gas > 0.15;
  stepBoost(car, (input.boost || turbo) && gas > 0.15 && car.stagger <= 0 && !oiled, dt);
  car.steer += (wheel - car.steer) * Math.min(1, dt * 12);
  const whirling = def.attack === "spin" && car.phase === "strike";
  let grip = car.stagger > 0 ? 0.5 + 0.5 * control : 1;

  if (oiled) {
    grip = 0.04;
  } else if (whirling) {
    grip = 0.08;
  }

  car.drive = {
    boost: car.boosting,
    brake: Math.max(0, -gas),
    grip,
    loose,
    steer: oiled ? clamp(input.steer, -1, 1) : wheel,
    throttle: Math.max(0, gas),
    whirl: whirling ? (WHIRL_TURNS * Math.PI * 2) / def.strike : 0,
  };
};

const NO_EVENTS: () => CarEvents = () => ({
  fell: false,
  landed: false,
  out: false,
  stomped: false,
  struck: false,
  used: "",
  whiffed: false,
});

/**
 * The half of a car's step that comes before the world moves: its clocks, its
 * attack, its special, and what it asks of its wheels.
 */
export const planCar = (car: Car, input: CarInput, dt: number) => {
  const events = NO_EVENTS();
  car.modeT += dt;

  if (car.mode !== "drive") {
    car.drive = IDLE;

    return events;
  }

  stepTimers(car, dt);
  stepAttack(car, input, dt, events);
  car.wish = input.special ? SPECIAL_BUFFER : Math.max(0, car.wish - dt);

  if (car.wish > 0) {
    events.used = letGo(car);
    car.wish = events.used === "" ? car.wish : 0;
  }

  stepDrive(car, input, dt);

  return events;
};

const EDGE_SECONDS = 0.9;
const LANDED_STAGGER = 0.3;

const touchedDown = (car: Car, before: number) =>
  car.wheels > 0 || (before < -6 && car.vy > before + 4);

const overEdge = (car: Car, arena: Arena, late: boolean, dt: number) => {
  const d = edgeDistance(arena, car.x, car.z, late);

  if ((d < -0.3 && car.y < -0.55) || car.y < -1.4) {
    return true;
  }

  car.edge = d < 0 && car.y < 0.4 ? car.edge + dt : 0;

  if (car.edge > EDGE_SECONDS) {
    const way = inward(arena, car.x, car.z, late);
    nudge(car, -way.x, -way.z, 5);
    car.edge = EDGE_SECONDS * 0.6;
  }

  return false;
};

/**
 * The half of a car's step that comes after the world has moved: where the
 * body ended up decides whether it landed, went over the edge, or is gone.
 * `vyBefore` is how fast it was falling as the step began.
 */
export const settleCar = (
  car: Car,
  arena: Arena,
  late: boolean,
  dt: number,
  events: CarEvents,
  vyBefore: number,
) => {
  if (car.mode === "out") {
    return;
  }

  if (car.mode === "fall") {
    if (car.modeT >= FALL_SECONDS) {
      Object.assign(car, { falls: car.falls + 1, mode: "out", modeT: 0, outBy: car.lastBy });
      events.out = true;
    }

    return;
  }

  if (car.mode === "drop") {
    if (car.modeT > 0.1 && touchedDown(car, vyBefore)) {
      Object.assign(car, { flying: false, mode: "drive", modeT: 0, safe: SAFE_SECONDS });
      events.landed = true;
    }

    return;
  }

  car.flying ||= car.air > 0.18;

  if (car.flying && touchedDown(car, vyBefore)) {
    events.landed = true;
    events.stomped = car.hop;
    car.flying = false;
    car.hop = false;
    car.stagger = Math.min(car.stagger, LANDED_STAGGER + STAGGER_EASE);
  }

  if (overEdge(car, arena, late, dt)) {
    Object.assign(car, {
      boosting: false,
      flying: false,
      hop: false,
      mode: "fall",
      modeT: 0,
      phase: "idle",
    } satisfies Partial<Car>);
    events.fell = true;
  }
};
