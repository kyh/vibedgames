import assert from "node:assert/strict";
import { test } from "node:test";

import {
  BOOST_SECONDS,
  BOOST_SPEED,
  CREDIT_SECONDS,
  CUBES_AT,
  CUBE_BEAM,
  CUBE_EVERY,
  DAMAGE_GAIN,
  DAMAGE_MAX,
  HIT_LOCK_SAME,
  JUGGLE_FORGET,
  JUGGLE_MOST,
  JUGGLE_STUN,
  LOB_LIFT,
  MAX_SPEED,
  PISTON_WARN,
  RAM_THROW,
  REBOUND_READY,
  REBOUND_SLOWS,
  RESPAWN_SECONDS,
  ROUND_MS,
  SAFE_SECONDS,
  SHRINK_MS,
  SHRINK_WARN_MS,
  SPECIAL_BUFFER,
  STAGGER_EASE,
  STAGGER_MOST,
  STEP,
  THROW_SCALE,
} from "../src/shared/constants.ts";
import { ARENAS, arenaFor, blockAt, buildArena, edgeDistance, onBoard } from "../src/sim/arena.ts";
import {
  NO_INPUT,
  carRadius,
  carWeight,
  dropCar,
  gridCar,
  grounded,
  juggled,
  launchOf,
  makeCar,
  payRebound,
  refund,
  stickInput,
  thrown,
} from "../src/sim/car.ts";
import type { CarInput, Hit } from "../src/sim/car.ts";
import { cubesAt } from "../src/sim/cubes.ts";
import { closeField, deliver, makeField } from "../src/sim/field.ts";
import type { Field, FieldEvent } from "../src/sim/field.ts";
import {
  hazardGone,
  hazardHit,
  hazardThreat,
  pistonAt,
  shrinkAt,
  sweeperAngle,
} from "../src/sim/hazards.ts";
import { CAR_KINDS, DASH_REACH, KINDS, PUCK_RANGE, SLAM_RADIUS } from "../src/sim/kinds.ts";
import type { CarKind } from "../src/sim/kinds.ts";
import {
  GIANT_RADIUS,
  GIANT_WEIGHT,
  MAGNET_LOCK,
  MAGNET_STOP,
  MOD_SECONDS,
  OIL_DAMAGE,
  ROCKET_THROW,
  SPECIALS,
  SPRING_HEIGHT,
  ZAP_DAMAGE,
  ZAP_STUN,
  specialFor,
} from "../src/sim/specials.ts";
import type { SpecialKind } from "../src/sim/specials.ts";
import { grant, stepField } from "../src/sim/step.ts";
import { headingQuat } from "../src/sim/vehicle.ts";
import { ready } from "#rapier";
import { playMatch } from "./match.mts";

await ready();

const [first] = ARENAS;

assert.ok(first);

const OPEN = buildArena({ ...first, blocks: [], hazards: [], holes: [] });
const PINBALL = arenaFor(0);
const AHEAD: CarInput = { ...NO_INPUT, gas: 1 };
const ATTACK: CarInput = { ...NO_INPUT, attack: true };
const SPECIAL: CarInput = { ...NO_INPUT, special: true };

const place = (
  field: Field,
  key: string,
  x: number,
  z: number,
  a: number,
  kind: CarKind = "bumper",
) => {
  const car = makeCar(key, false, kind);
  gridCar(car, { a, x, z });
  field.cars.set(key, car);

  return car;
};

const run = (field: Field, seconds: number, inputs: Record<string, CarInput> = {}) => {
  const events: FieldEvent[] = [];
  const map = new Map(Object.entries(inputs));

  for (let t = 0; t < seconds - STEP / 2; t += STEP) {
    stepField(field, map, STEP);
    events.push(...field.events);
    field.events.length = 0;
  }

  return events;
};

const tap = (field: Field, key: string, input: CarInput) => run(field, STEP, { [key]: input });

const duel = (kind: CarKind = "bumper", gap = 3) => {
  const field = makeField(OPEN);
  const striker = place(field, "p1", 0, 0, 0, kind);
  const target = place(field, "p2", gap, 0, 0);

  return { field, striker, target };
};

const hitsOn = (events: readonly FieldEvent[], key: string) => {
  const out: Hit[] = [];

  for (const event of events) {
    if (event.kind === "hit" && event.to === key) {
      out.push(event.hit);
    }
  }

  return out;
};

const armed = (kind: SpecialKind, other: readonly [number, number] = [6, 0]) => {
  const field = makeField(OPEN);
  const car = place(field, "p1", 0, 0, 0);
  const target = place(field, "p2", other[0], other[1], 0);
  car.special = kind;

  return { car, field, target };
};

const about = (got: number, want: number, slack: number, what: string) => {
  assert.ok(Math.abs(got - want) <= Math.abs(want) * slack, `${what}: ${got} against ${want}`);
};

const punchFrom = (by: string, reach = 5) =>
  ({
    by,
    damage: 14,
    dx: 1,
    dz: 0,
    how: "punch",
    id: `${by}:0:1`,
    lift: 1,
    reach,
    stun: 0,
  }) satisfies Hit;

test("the board holds every start, drop and pad, and the drops survive the shrink", () => {
  for (const def of ARENAS) {
    const arena = buildArena(def);

    for (const spot of def.grid) {
      assert.ok(edgeDistance(arena, spot.x, spot.z) > 2, `${def.id} grid on the board`);
    }

    for (const spot of def.spawns) {
      assert.ok(edgeDistance(arena, spot.x, spot.z, true) > 2, `${def.id} drop on the core`);
    }

    for (const [x, z] of def.pads) {
      assert.ok(edgeDistance(arena, x, z) > 2, `${def.id} pad on the board`);
    }

    const late = def.pads.filter(([x, z]) => onBoard(arena, x, z, true));
    assert.ok(late.length >= 6, `${def.id} keeps pads once the rim is gone`);
    assert.ok(def.grid.length >= 8);
    assert.ok(def.pads.length >= 12);
    assert.ok(arena.halfX > 55 && arena.halfZ > 35, "a board a car has to drive across");

    for (const spot of [...def.grid, ...def.spawns]) {
      let threat = 0;

      for (let t = 0; t < 12; t += 0.25) {
        threat = Math.max(threat, hazardThreat(arena, t, spot.x, spot.z, true));
      }

      assert.equal(blockAt(arena, spot.x, spot.z, 1.2), null, `${def.id} start clear of rails`);
      assert.ok(threat < 0.5, `${def.id} no toy reaches a start`);
    }

    for (const [x, z] of def.pads) {
      assert.equal(blockAt(arena, x, z, 1.2), null, `${def.id} pad clear of rails`);
    }

    for (const block of def.blocks) {
      assert.ok(
        edgeDistance(arena, block.x, block.z) > 0.4,
        `${def.id} ${block.kind} on the board`,
      );
    }

    for (const hazard of def.hazards) {
      const edge = edgeDistance(arena, hazard.x, hazard.z);
      assert.ok(hazard.kind === "piston" || edge > 1.5, `${def.id} ${hazard.kind} on the board`);
    }
  }

  assert.equal(ARENAS.length, 6);
  assert.equal(new Set(ARENAS.map((_def, round) => arenaFor(round).def.id)).size, 6);
});

test("a ramp throws a car into the air, and a rail stops one dead", () => {
  const ring = ARENAS.find((def) =>
    ["ramp", "wall"].every((kind) => def.blocks.some((block) => block.kind === kind)),
  );

  assert.ok(ring);
  const arena = buildArena({ ...ring, hazards: [] });
  const ramp = ring.blocks.find((block) => block.kind === "ramp");
  const wall = ring.blocks.find((block) => block.kind === "wall");
  assert.ok(ramp && wall);
  const field = makeField(arena);
  const back = ramp.hx + 12;

  const jumper = place(
    field,
    "p1",
    ramp.x - Math.cos(ramp.a) * back,
    ramp.z - Math.sin(ramp.a) * back,
    ramp.a,
  );

  let top = 0;

  for (let t = 0; t < 2.4; t += STEP) {
    run(field, STEP, { p1: AHEAD });
    top = Math.max(top, jumper.y);
  }

  assert.ok(top > ramp.h * 0.9, `it leaves the lip at ${top}`);
  run(field, 1.5);
  assert.ok(jumper.up > 0.9 && jumper.mode === "drive", "and comes down on its wheels");
  const side = wall.a + Math.PI / 2;
  const rammer = place(field, "p2", wall.x - Math.cos(side) * 9, wall.z - Math.sin(side) * 9, side);
  run(field, 1.6, { p2: AHEAD });
  const past = (rammer.x - wall.x) * Math.cos(side) + (rammer.z - wall.z) * Math.sin(side);
  assert.ok(past < 0, `the rail holds: ${past}`);
  closeField(field);
});

test("a car thrown hard tumbles, and is back on its wheels and driving soon after", () => {
  const field = makeField(OPEN);
  const car = place(field, "p1", -30, 0, Math.PI / 2);
  run(field, 0.3);
  deliver(field, car, { ...punchFrom("p9", 16), id: "big" });
  let least = 1;
  let top = 0;

  for (let t = 0; t < 1.2; t += STEP) {
    run(field, STEP);
    least = Math.min(least, car.up);
    top = Math.max(top, car.y);
  }

  assert.ok(least < 0.6, `it rolls: ${least}`);
  assert.ok(top > 0.8, `it leaves the floor: ${top}`);
  run(field, 2);
  assert.ok(car.up > 0.95 && car.y < 0.1, `upright again: ${car.up}`);
  assert.equal(car.stagger, 0);
  const from = car.x;
  const at = car.z;
  run(field, 1, { p1: AHEAD });
  assert.ok(Math.hypot(car.x - from, car.z - at) > 5, "and drives");
  closeField(field);
});

test("every car pulls away to its own cruising speed, and brakes when the pedal lets go", () => {
  for (const kind of CAR_KINDS) {
    const field = makeField(OPEN);
    const car = place(field, "p1", -50, 0, 0, kind);
    run(field, 0.8, { p1: AHEAD });
    const early = Math.hypot(car.vx, car.vz);
    run(field, 2.2, { p1: AHEAD });
    const top = MAX_SPEED * KINDS[kind].speed;
    const speed = Math.hypot(car.vx, car.vz);
    assert.ok(early > top * 0.6 && early < top, `${kind} is still pulling at 0.8 s: ${early}`);
    assert.ok(speed > top * 0.93 && speed < top * 1.04, `${kind} cruises at ${speed} of ${top}`);
    assert.ok(Math.abs(car.z) < 0.5, `${kind} runs straight, drifted ${car.z}`);
    const from = car.x;
    run(field, 2);
    assert.ok(Math.hypot(car.vx, car.vz) < 0.6, `${kind} stopped`);
    assert.ok(
      car.x - from > 3 && car.x - from < (top * top) / 19,
      `${kind} rolled ${car.x - from}`,
    );
    closeField(field);
  }
});

test("the wheel turns the nose, less at speed, and the pedal backs the car up", () => {
  const field = makeField(OPEN);
  const car = place(field, "p1", 0, 0, 0);
  run(field, 1, { p1: { ...AHEAD, steer: 1 } });
  assert.ok(car.a > 0.5 && car.a < 2.2, `turned ${car.a}`);
  const fast = place(field, "p4", -50, 25, 0);
  run(field, 2, { p4: AHEAD });
  const before = fast.a;
  run(field, 0.5, { p4: { ...AHEAD, steer: 1 } });
  assert.ok(
    Math.hypot(fast.vx, fast.vz) > MAX_SPEED * 0.85,
    "a fast car holds its speed through a turn",
  );
  const swung = fast.a - before;
  const slowly = place(field, "p5", -50, -25, 0);
  run(field, 0.5, { p5: AHEAD });
  const from = slowly.a;
  run(field, 0.5, { p5: { ...AHEAD, steer: 1 } });
  assert.ok(swung > 0.2, `a fast car still turns: ${swung}`);
  assert.ok(slowly.a - from > 0.2, `a slow car turns: ${slowly.a - from}`);
  const back = place(field, "p6", 30, 0, 0);
  run(field, 1.5, { p6: { ...NO_INPUT, gas: -1 } });
  assert.ok(back.vx < -3 && back.vx > -MAX_SPEED * 0.8, `reverse ${back.vx}`);
  const quick = place(field, "p2", 0, 30, 0, "twister");
  const slow = place(field, "p3", 0, -30, 0, "brick");
  run(field, 1, { p2: { ...AHEAD, steer: 1 }, p3: { ...AHEAD, steer: 1 } });
  assert.ok(quick.a > slow.a + 0.1, `a twister out-turns a brick: ${quick.a} against ${slow.a}`);
  closeField(field);
});

test("a stick drives by the screen: up is the pedal, across is the wheel", () => {
  assert.deepEqual(stickInput(0, 0.1), { gas: 0, steer: 0 });
  assert.deepEqual(stickInput(0, 1), { gas: 1, steer: 0 });
  const right = stickInput(1, 0);
  assert.ok(right.steer === 1 && right.gas > 0.2 && right.gas < 0.4);
  assert.ok(stickInput(-1, 0).steer === -1);
  const back = stickInput(0, -1);
  assert.ok(back.gas === -1 && Math.abs(back.steer) < 0.01);
  const backRight = stickInput(0.5, -0.9);
  assert.ok(
    backRight.gas < -0.9 && backRight.steer > 0.5,
    "backing up, the wheel stays the thumb's side",
  );
  const soft = stickInput(0, 0.5);
  assert.ok(soft.gas === 0.5);
});

test("boost is faster, runs dry in a second, and comes back", () => {
  const field = makeField(OPEN);
  const car = place(field, "p1", -60, 0, 0);
  const boost = { ...AHEAD, boost: true };
  run(field, 1, { p1: AHEAD });
  run(field, BOOST_SECONDS * 0.8, { p1: boost });
  const speed = Math.hypot(car.vx, car.vz);
  assert.ok(speed > MAX_SPEED * 1.25 && speed < BOOST_SPEED * 1.06, `boosted to ${speed}`);
  run(field, BOOST_SECONDS * 0.3, { p1: boost });
  assert.equal(car.boosting, false);
  assert.ok(car.meter < 0.05, `the tank is dry: ${car.meter}`);
  run(field, 1.5, { p1: AHEAD });
  assert.ok(Math.hypot(car.vx, car.vz) < MAX_SPEED * 1.06, "and comes back down to cruising");
  run(field, 7);
  assert.equal(car.meter, 1);
  closeField(field);
});

test("a punch throws the car in front its own distance, and nobody beside or behind", () => {
  const { field, striker, target } = duel();
  const beside = place(field, "p3", 0, 5, 0);
  const behind = place(field, "p4", -4, 0, 0);
  const events = [...tap(field, "p1", ATTACK), ...run(field, 1.6)];
  assert.equal(striker.attacks, 1);
  assert.equal(target.launches, 1);
  assert.equal(target.lastBy, "p1");
  assert.equal(target.hitHow, "punch");
  assert.equal(target.damage, KINDS.bumper.damage);
  assert.ok(Math.abs(target.x - 3 - KINDS.bumper.throw) < 0.6, `thrown to ${target.x}`);
  assert.ok(Math.abs(target.z) < 0.5);
  assert.equal(beside.launches + behind.launches, 0);
  assert.ok(striker.x < -0.5, "the punch kicks back");
  assert.equal(events.filter((event) => event.kind === "attack").length, 1);
  assert.equal(events.filter((event) => event.kind === "hit").length, 1);
  assert.equal(
    events.some((event) => event.kind === "whiff"),
    false,
  );
});

test("a dash throws the dart into whoever is ahead", () => {
  const { field, striker, target } = duel("dart", 5);
  const events = [...tap(field, "p1", ATTACK), ...run(field, 1.6)];
  const [hit] = hitsOn(events, "p2");
  assert.ok(hit);
  assert.equal(hit.how, "dash");
  assert.ok(hit.dx > 0.9);
  assert.ok(striker.x > 2.5, `the dart went ${striker.x}`);
  assert.ok(target.x > 8, `the target went ${target.x}`);
  const alone = makeField(OPEN);
  const dart = place(alone, "p1", 0, 0, 0, "dart");
  tap(alone, "p1", ATTACK);
  run(alone, 1.2);
  assert.ok(Math.abs(dart.x - DASH_REACH) < 1.6, `a clear dash goes ${dart.x}`);
  assert.ok(Math.abs(dart.z) < 0.6 && dart.up > 0.9, "straight, and on its wheels");
  closeField(field);
  closeField(alone);
});

test("a slam throws everyone round the brick outwards, the near ones furthest", () => {
  const field = makeField(OPEN);
  const brick = place(field, "p1", 0, 0, 0, "brick");
  const near = place(field, "p2", 2.8, 0, 0);
  const back = place(field, "p3", -3.8, 0, 0);
  const far = place(field, "p4", 0, SLAM_RADIUS + 2, 0);
  const events = [...tap(field, "p1", ATTACK)];
  run(field, 0.1);
  assert.ok(brick.y > 0.2, `it hops first, got ${brick.y}`);
  events.push(...run(field, 1.6));
  const [hitNear] = hitsOn(events, "p2");
  const [hitBack] = hitsOn(events, "p3");
  assert.ok(hitNear && hitBack);
  assert.equal(hitNear.how, "slam");
  assert.ok(hitNear.dx > 0.95 && hitBack.dx < -0.95);
  assert.ok(hitNear.reach > hitBack.reach);
  assert.ok(near.x > 6 && back.x < -6.5, `near ${near.x}, back ${back.x}`);
  assert.equal(far.launches, 0);
});

test("a pop shot flies down the board and stops at its range", () => {
  const { field, target } = duel("popper", 12);
  const beyond = place(field, "p3", 0, PUCK_RANGE + 6, 0);
  const events = [...tap(field, "p1", ATTACK), ...run(field, 2)];
  const [hit] = hitsOn(events, "p2");
  assert.ok(hit);
  assert.equal(hit.how, "shot");
  assert.equal(hit.by, "p1");
  assert.ok(hit.dx > 0.95);
  about(
    target.x - 12,
    KINDS.popper.throw * KINDS.popper.power * THROW_SCALE,
    0.3,
    "the puck throws",
  );
  assert.equal(field.shots.length, 0);
  const popper = field.cars.get("p1");
  assert.ok(popper);
  Object.assign(popper, { cooldown: 0, q: headingQuat(Math.PI / 2), warp: true });
  run(field, STEP);
  const second = [...tap(field, "p1", ATTACK), ...run(field, 1.2)];
  assert.equal(beyond.launches, 0);
  assert.ok(second.some((event) => event.kind === "pop" && !event.burst));
  closeField(field);
});

test("a scoop lobs the car in front up and away, higher than any other blow", () => {
  const { field, target } = duel("scoop");
  const events = tap(field, "p1", ATTACK);
  let top = 0;

  for (let t = 0; t < 2; t += STEP) {
    events.push(...run(field, STEP));
    top = Math.max(top, target.y);
  }

  const [hit] = hitsOn(events, "p2");
  assert.ok(hit);
  assert.equal(hit.how, "scoop");
  assert.ok(hit.dx > 0.9);
  assert.ok(hit.lift >= LOB_LIFT);
  assert.ok(top > 1, `lobbed ${top} high`);
  about(target.x - 3, KINDS.scoop.throw * KINDS.scoop.power * THROW_SCALE, 0.4, "the lob carries");
  const punched = duel();
  tap(punched.field, "p1", ATTACK);
  let low = 0;

  for (let t = 0; t < 2; t += STEP) {
    run(punched.field, STEP);
    low = Math.max(low, punched.target.y);
  }

  assert.ok(top > low * 1.3, `a lob peaks at ${top}, a punch at ${low}`);
  closeField(field);
  closeField(punched.field);
});

test("a whirl bats away everything close, round and outwards", () => {
  const field = makeField(OPEN);
  place(field, "p1", 0, 0, 0, "twister");
  const east = place(field, "p2", 2.8, 0, 0);
  const north = place(field, "p3", 0, -2.8, 0);
  const far = place(field, "p4", 6, 0, 0);
  const events = [...tap(field, "p1", ATTACK), ...run(field, 1.4)];
  const [hit] = hitsOn(events, "p2");
  assert.ok(hit);
  assert.equal(hit.how, "spin");
  assert.ok(hit.dx > 0.6 && Math.abs(hit.dz) > 0.3, "out and round");
  assert.equal(east.launches, 1);
  assert.equal(north.launches, 1);
  assert.equal(far.launches, 0);
});

test("a damaged car flies further, and a heavy one less far", () => {
  assert.equal(launchOf(5, 0, 1), 5);
  assert.ok(Math.abs(launchOf(5, 100, 1) - 5 * (1 + 100 * DAMAGE_GAIN)) < 1e-9);
  assert.ok(launchOf(5, 100, 1) > 10, "twice as far at 100");
  const fresh = duel();
  tap(fresh.field, "p1", ATTACK);
  run(fresh.field, 2.5);
  const hurt = duel();
  hurt.target.damage = 100;
  tap(hurt.field, "p1", ATTACK);
  run(hurt.field, 2.5);
  const ratio = (hurt.target.x - 3) / (fresh.target.x - 3);
  assert.ok(ratio > 1.5 && ratio < 3.4, `a car at 100 flies ${ratio} times as far as a fresh one`);
  const reach: number[] = [];

  for (const kind of ["dart", "bumper", "brick"] as const) {
    const field = makeField(OPEN);
    place(field, "p1", 0, 0, 0);
    const target = place(field, "p2", 3, 0, 0, kind);
    tap(field, "p1", ATTACK);
    run(field, 2.5);
    reach.push(target.x - 3);
    about(target.x - 3, (KINDS.bumper.throw * THROW_SCALE) / KINDS[kind].weight, 0.3, kind);
    closeField(field);
  }

  assert.ok((reach[0] ?? 0) > (reach[1] ?? 0) && (reach[1] ?? 0) > (reach[2] ?? 0));
  closeField(fresh.field);
  closeField(hurt.field);
});

test("damage adds up blow by blow, stops at its cap and is gone after a fall", () => {
  const field = makeField(OPEN);
  const car = place(field, "p1", 0, 0, 0);
  deliver(field, car, { ...punchFrom("p8", 0.5), id: "a" });
  run(field, 0.6);
  deliver(field, car, { ...punchFrom("p9", 0.5), id: "b" });
  assert.equal(car.damage, 28);
  run(field, 0.6);
  car.damage = DAMAGE_MAX - 5;
  deliver(field, car, { ...punchFrom("p8", 0.5), id: "c" });
  assert.equal(car.damage, DAMAGE_MAX);
  Object.assign(car, { warp: true, x: OPEN.halfX + 3 });
  run(field, RESPAWN_SECONDS + 3.5);
  assert.equal(car.falls, 1);
  assert.equal(car.mode, "drive");
  assert.equal(car.damage, 0);
});

test("an attack that hits nothing takes longer to come back than its least wait", () => {
  const { field, striker } = duel();
  tap(field, "p1", ATTACK);
  run(field, 0.5);
  assert.equal(striker.cooldownOf, KINDS.bumper.cooldown);
  run(field, 0.3, { p1: ATTACK });
  assert.equal(striker.attacks, 1, "not while it cools");
  const alone = makeField(OPEN);
  const lone = place(alone, "p1", 0, 0, 0);
  const events = [...tap(alone, "p1", ATTACK), ...run(alone, 0.5)];
  assert.equal(lone.cooldownOf, KINDS.bumper.whiff);
  assert.ok(events.some((event) => event.kind === "whiff"));
  assert.ok(lone.cooldown > KINDS.bumper.cooldown - 0.5);
  closeField(field);
  closeField(alone);
});

const QUICKEST = Math.min(...CAR_KINDS.map((kind) => KINDS[kind].cooldown));

test("a thrown car is on its wheels with the wheel back before the car that threw it has reloaded", () => {
  for (const kind of CAR_KINDS) {
    for (const damage of [0, 60, 150]) {
      const { field, striker, target } = duel(kind, kind === "popper" ? 8 : 3);
      target.damage = damage;
      let hit = -1;
      let back = -1;
      let again = -1;

      for (let t = 0; t < 4 && again < 0; t += STEP) {
        run(field, STEP, { p1: ATTACK });

        if (target.launches > 0 && hit < 0) {
          hit = t;
        }

        if (hit >= 0 && back < 0 && !thrown(target) && grounded(target)) {
          back = t - hit;
        }

        if (striker.attacks === 1 && striker.phase === "windup") {
          again = t - hit;
        }
      }

      const what = `${kind} at ${damage}`;
      assert.ok(hit >= 0 && target.launches === 1, `${what}: the first attack lands, and only it`);

      if (target.mode === "drive") {
        assert.ok(back >= 0 && back < KINDS[kind].cooldown, `${what}: no wheel for ${back} s`);
        assert.ok(again > back, `${what}: wound up again ${again} s on, its car down at ${back}`);
        assert.ok(target.up > 0.7, `${what}: came down leaning ${target.up}`);
      }

      closeField(field);
    }
  }
});

test("a car left on its roof is back on its wheels at once", () => {
  const field = makeField(OPEN);
  const car = place(field, "p1", 0, 0, 0);
  Object.assign(car, { q: [1, 0, 0, 0], warp: true });
  run(field, STEP * 2);
  assert.ok(car.up < 0, "on its roof");
  run(field, 0.7);
  assert.equal(grounded(car), true);
  assert.ok(car.up > 0.9);
  closeField(field);
});

const RAIL = buildArena({
  ...first,
  blocks: [{ a: Math.PI / 2, h: 1.1, hx: 6, hz: 0.45, kind: "wall", x: 9, z: 0 }],
  hazards: [],
  holes: [],
});

test("a car thrown into a rail hands its thrower the attack back, once a blow", () => {
  const field = makeField(RAIL);
  const striker = place(field, "p1", 0, 0, 0);
  const target = place(field, "p2", 3, 0, 0);
  target.damage = 60;
  const events = [...tap(field, "p1", ATTACK), ...run(field, 1.2)];
  const rebounds = events.filter((event) => event.kind === "rebound");
  assert.equal(rebounds.length, 1, "one rebound a blow");
  assert.deepEqual(
    rebounds.map((event) => event.kind === "rebound" && [event.key, event.by, event.paid]),
    [["p2", "p1", true]],
  );
  assert.equal(target.rebounds, 1);
  assert.equal(striker.combo, 1);
  assert.equal(striker.cooldown, 0, "ready a beat after the rail");
  closeField(field);
});

test("a rebound hands the attack back slower each link, and a car thrown at open floor pays nothing", () => {
  const waits = [1, 2, 3, 4].map((link) => {
    const striker = makeCar("p1", false);
    striker.cooldown = 5;
    refund(striker, link);
    assert.equal(striker.combo, 1);

    return striker.cooldown;
  });

  assert.equal(waits[0], REBOUND_READY);
  assert.deepEqual(
    waits.map((wait) => wait / REBOUND_READY),
    [1, REBOUND_SLOWS, REBOUND_SLOWS ** 2, REBOUND_SLOWS ** 3],
  );
  const reloaded = makeCar("p1", false);
  reloaded.cooldown = 0.3;
  refund(reloaded, 9);
  assert.equal(reloaded.cooldown, 0.3, "never longer than its own reload");
  const thrownCar = makeCar("p2", false);
  gridCar(thrownCar, { a: 0, x: 0, z: 0 });

  for (const link of [1, 2, 3, 4, 5]) {
    assert.equal(payRebound(thrownCar, "p1"), "p1", `link ${link} pays`);
  }

  assert.equal(thrownCar.rebounds, 5);
  assert.equal(payRebound(thrownCar, ""), "", "a special's throw pays nobody");
  const { field, target } = duel();
  target.damage = 60;
  const events = [...tap(field, "p1", ATTACK), ...run(field, 2)];
  assert.equal(events.filter((event) => event.kind === "rebound").length, 0);
  assert.equal(target.rebounds, 0);
  closeField(field);
});

test("a toy that hits a thrown car is a rebound for whoever threw it", () => {
  const field = makeField(PINBALL);
  const bumper = PINBALL.def.hazards.find((hazard) => hazard.kind === "bumper");
  assert.ok(bumper);
  const striker = place(field, "p1", bumper.x - 9, bumper.z, 0);
  place(field, "p2", bumper.x - 6, bumper.z, 0).damage = 40;
  const events = [...tap(field, "p1", ATTACK), ...run(field, 1)];
  const hows = hitsOn(events, "p2").map((hit) => hit.how);
  assert.deepEqual(hows.slice(0, 2), ["punch", "bumper"]);
  assert.equal(events.filter((event) => event.kind === "rebound").length, 1);
  assert.equal(striker.combo, 1);
  closeField(field);
});

test("a car hit while it stands against a rail still pays its rebound", () => {
  const field = makeField(RAIL);
  const striker = place(field, "p1", 4.2, 0, 0);
  const target = place(field, "p2", 7.2, 0, 0);
  target.damage = 60;
  const events = [...tap(field, "p1", ATTACK), ...run(field, 0.8)];
  assert.equal(target.launches, 1);
  assert.equal(events.filter((event) => event.kind === "rebound").length, 1);
  assert.equal(striker.combo, 1);
  closeField(field);
});

test("a throw that ended on open floor pays nothing for a rail met later", () => {
  const field = makeField(RAIL);
  const striker = place(field, "p1", -30, 0, 0);
  const target = place(field, "p2", -27, 0, 0);
  const events = [...tap(field, "p1", ATTACK), ...run(field, 2.5)];
  assert.equal(target.launches, 1);
  assert.equal(target.rebounded, true, "its rebound ended when it had the wheel back");
  Object.assign(target, { vx: 0, vz: 0, warp: true, x: 6, z: 0 });
  striker.cooldown = 1;
  deliver(field, target, { ...punchFrom("", 5), id: "hz-b0:1", lift: 0.5 });
  let knock = 0;

  for (let t = 0; t < 1.2; t += STEP) {
    events.push(...run(field, STEP));
    knock = Math.max(knock, target.knock);
  }

  assert.equal(target.launches, 2);
  assert.ok(target.x < 9 && knock > 0, "the rail stopped it");
  assert.equal(events.filter((event) => event.kind === "rebound").length, 0);
  assert.equal(striker.combo, 0);
  closeField(field);
});

test("only a basic attack's throw hands the attack back", () => {
  const field = makeField(RAIL);
  const striker = place(field, "p1", -20, 0, 0);
  const target = place(field, "p2", 4, 0, 0);
  striker.cooldown = 1.5;
  deliver(field, target, { ...punchFrom("p1", 8), how: "rocket" });
  const rebounds = run(field, 1).filter((event) => event.kind === "rebound");
  assert.deepEqual(
    rebounds.map((event) => event.kind === "rebound" && event.paid),
    [false],
  );
  assert.equal(striker.combo, 0);
  assert.ok(striker.cooldown > 0.4);
  closeField(field);
});

test("a rebound is owed to the car whose attack threw it last", () => {
  const { field, target } = duel("dart");
  tap(field, "p1", ATTACK);
  run(field, 0.4);
  assert.equal(target.launches, 1);
  assert.equal(target.reelBy, "p1");
  deliver(field, target, { ...punchFrom("p9", 9), lift: 2 });
  assert.equal(target.reelBy, "p9");
  run(field, HIT_LOCK_SAME + 0.1);
  deliver(field, target, { ...punchFrom("p1"), how: "rocket", id: "p1:0:9" });
  assert.equal(target.reelBy, "", "a special is owed nothing");
  closeField(field);
});

test("no stun is as long as the quickest reload, and each blow of a juggle stuns less", () => {
  const { field, target } = duel();

  const stuns = [1, 2, 3, 4, 5].map((link) => {
    assert.equal(deliver(field, target, { ...punchFrom("p1", 9), id: `p1:0:${link}` }), true);
    assert.equal(target.chain, link);
    const stun = target.stagger;
    run(field, HIT_LOCK_SAME + 0.1);

    return stun;
  });

  const [fresh, second, third, fourth, fifth] = stuns;
  assert.ok(fresh !== undefined && fresh <= STAGGER_MOST + STAGGER_EASE);
  assert.ok(STAGGER_MOST + STAGGER_EASE < QUICKEST - 0.1, "the wheel is back before any reload");
  assert.ok(second !== undefined && third !== undefined && fourth !== undefined);
  assert.ok(second < fresh && third < second && fourth < third, `stuns ${stuns.join(", ")}`);
  assert.equal(fifth, fourth, "it wears down no further");
  assert.ok(Math.abs(second - STAGGER_EASE - (fresh - STAGGER_EASE) * JUGGLE_STUN) < 1e-9);
  assert.deepEqual(juggled(0), { lift: 1, stun: 1 });
  assert.ok(juggled(1).lift < 1 && juggled(9).lift === juggled(JUGGLE_MOST).lift);
  deliver(field, target, { ...punchFrom("p8"), how: "ram", id: "p8:0:1" });
  assert.equal(target.chain, 5, "a bump is no link");
  closeField(field);
});

test("a juggle is forgotten once the car has had its wheels down for a second since the last blow", () => {
  const { field, target } = duel();
  deliver(field, target, { ...punchFrom("p1", 3), id: "p1:0:1" });
  run(field, HIT_LOCK_SAME + 0.1);
  deliver(field, target, { ...punchFrom("p1", 3), id: "p1:0:2" });
  const links = target.chain;
  assert.equal(links, 2);
  let down = 0;
  let freed = -1;

  for (let t = 0; t < 4 && freed < 0; t += STEP) {
    run(field, STEP);
    down += !thrown(target) && grounded(target) ? STEP : 0;

    if (target.chain === 0) {
      freed = down;
    }
  }

  assert.ok(
    Math.abs(freed - JUGGLE_FORGET) <= STEP * 3,
    `forgotten after ${freed} s on its wheels`,
  );
  deliver(field, target, { ...punchFrom("p1", 3), id: "p1:0:3" });
  assert.equal(target.chain, 1, "the next blow starts a new one");
  closeField(field);
});

test("a car that comes down on another slides off it, and is not carried", () => {
  const field = makeField(OPEN);
  const below = place(field, "p1", 0, 0, 0);
  const rider = place(field, "p2", 0.2, 0.1, 1);
  Object.assign(rider, { warp: true, y: 1.6 });
  let rode = 0;

  for (let t = 0; t < 2; t += STEP) {
    run(field, STEP, { p1: AHEAD });
    rode += rider.wheels > rider.floor || (rider.y > 0.5 && rider.wheels === 0) ? STEP : 0;
  }

  assert.ok(rode < 0.6, `rode for ${rode} s`);
  assert.equal(rider.floor, 4, "down on the floor");
  assert.ok(Math.hypot(rider.x - below.x, rider.z - below.z) > 3, "left behind");
  closeField(field);
});

test("a bump from a car takes the rebound from whoever threw it", () => {
  const { field, target } = duel();
  deliver(field, target, { ...punchFrom("p1", 3), id: "p1:0:1" });
  assert.equal(target.reelBy, "p1");
  run(field, HIT_LOCK_SAME + 0.1);
  deliver(field, target, { ...punchFrom("p8", 2), how: "ram", id: "p8:0:1" });
  assert.equal(target.reelBy, "");
  assert.equal(target.chain, 1);
  closeField(field);
});

test("two bumpers that meet head on bounce off, and nobody is thrown", () => {
  const field = makeField(OPEN);
  const left = place(field, "p1", 0, 0, 0);
  const right = place(field, "p2", 3.2, 0, Math.PI);
  const events = run(field, 0.4, { p1: ATTACK, p2: ATTACK });
  assert.equal(events.filter((event) => event.kind === "clash").length, 1);
  assert.equal(left.launches + right.launches, 0);
  assert.equal(left.damage + right.damage, 0);
  run(field, 0.6);
  assert.ok(left.x < -1 && right.x > 4.2, "both thrown back");
});

test("a car holds one special, and a cube it cannot take is still gone", () => {
  const { car, field } = armed("rocket");
  const [pad] = OPEN.def.pads;
  assert.ok(pad);
  Object.assign(car, { x: pad[0], z: pad[1] });
  field.time = CUBES_AT + CUBE_EVERY;
  const events = run(field, 0.3);
  assert.equal(
    events.some((event) => event.kind === "reach"),
    false,
    "a full car is not offered a cube",
  );
  grant(field, "p1", 0, "mine");
  assert.equal(car.special, "rocket");
  assert.ok(field.taken.has(0));
  car.stagger = 1;
  tap(field, "p1", SPECIAL);
  assert.equal(car.special, "rocket", "not while it is being thrown");
  car.stagger = 0;
  const used = tap(field, "p1", SPECIAL);
  assert.equal(car.special, "");
  assert.equal(car.uses, 1);
  assert.equal(car.usedKind, "rocket");
  assert.ok(used.some((event) => event.kind === "use" && event.special === "rocket"));
});

test("a rocket bursts on the first car down its line and splashes the one beside it", () => {
  const { field, target } = armed("rocket", [20, 0]);
  const beside = place(field, "p3", 20, 2.8, 0);
  const events = [...tap(field, "p1", SPECIAL), ...run(field, 1.6)];
  const [direct] = hitsOn(events, "p2");
  const [splash] = hitsOn(events, "p3");
  assert.ok(direct && splash);
  assert.equal(direct.how, "rocket");
  assert.equal(direct.by, "p1");
  assert.equal(direct.reach, ROCKET_THROW);
  assert.ok(splash.reach < direct.reach && splash.dz > 0.5);
  assert.ok(target.x > 25);
  assert.ok(beside.z > 4);
  assert.ok(events.some((event) => event.kind === "pop" && event.burst));
  assert.equal(field.shots.length, 0);
});

test("a seeker turns after a car that is not straight ahead", () => {
  const { field, target } = armed("seeker", [10, 12]);
  const events = [...tap(field, "p1", SPECIAL)];
  const [shot] = field.shots;
  assert.ok(shot);
  assert.equal(shot.target, "p2");
  events.push(...run(field, 3));
  const [hit] = hitsOn(events, "p2");
  assert.ok(hit, "it got there");
  assert.equal(hit.how, "seeker");
  assert.equal(target.launches, 1);
});

test("a mine waits behind the car, arms, and goes off under the next one", () => {
  const { car, field, target } = armed("mine", [-3.4, 0.3]);
  tap(field, "p1", SPECIAL);
  const [mine] = field.shots;
  assert.ok(mine && mine.x < -2.5, "dropped behind");
  assert.equal(hitsOn(run(field, 0.5), "p2").length, 0, "not armed yet");
  const [hit] = hitsOn(run(field, 0.5), "p2");
  assert.ok(hit);
  assert.equal(hit.how, "mine");
  assert.equal(hit.by, "p1");
  assert.equal(car.launches, 0, "never its owner");
  assert.equal(target.launches, 1);
  assert.equal(field.shots.length, 0);
});

test("oil takes the grip away from whoever crosses it, and the slick is its owner's", () => {
  const { field } = armed("oil", [30, 0]);
  tap(field, "p1", SPECIAL);
  const [slick] = field.shots;
  assert.ok(slick);
  const victim = place(field, "p3", slick.x, slick.z - 9, Math.PI / 2);
  const events = run(field, 1.1, { p3: AHEAD });
  assert.ok(events.some((event) => event.kind === "slip" && event.key === "p3"));
  assert.ok(victim.slip > 0);
  assert.equal(victim.damage, OIL_DAMAGE);
  assert.equal(victim.lastBy, "p1");
  const course = Math.atan2(victim.vz, victim.vx);
  run(field, 0.3, { p3: { ...AHEAD, steer: 1 } });
  const turned = Math.abs(Math.atan2(victim.vz, victim.vx) - course);
  assert.ok(turned < 0.2, `it slides on the way it was going, turned ${turned}`);
  assert.ok(Math.abs(victim.wy) > 1, "and spins as it goes");
  run(field, 2.5, { p3: AHEAD });
  assert.equal(victim.slip, 0);
  const owner = field.cars.get("p1");
  assert.ok(owner);
  Object.assign(owner, { warp: true, x: slick.x, z: slick.z });
  run(field, 0.3);
  assert.equal(owner.slip, 0, "never its owner");
  assert.equal(owner.damage, 0);
  closeField(field);
});

test("a shock throws everyone in reach outwards", () => {
  const { field, target } = armed("shock", [5, 0]);
  const north = place(field, "p3", 0, -6, 0);
  const far = place(field, "p4", 12, 0, 0);
  const events = [...tap(field, "p1", SPECIAL), ...run(field, 1.5)];
  const [hit] = hitsOn(events, "p2");
  assert.ok(hit);
  assert.equal(hit.how, "shock");
  assert.ok(target.x > 8 && north.z < -8.5);
  assert.equal(far.launches, 0);
});

test("a magnet yanks cars to the nose without sending them flying", () => {
  const { car, field, target } = armed("magnet", [7, 3]);
  target.damage = 150;
  tap(field, "p1", SPECIAL);
  run(field, 1.5);
  assert.equal(target.hitHow, "magnet");
  assert.ok(
    Math.hypot(target.x - MAGNET_STOP, target.z) < 1.8,
    `pulled to ${target.x}, ${target.z}`,
  );
  assert.equal(car.launches, 0);
  const again = armed("magnet", [7, 0]);
  tap(again.field, "p1", SPECIAL);
  const events = [...tap(again.field, "p1", ATTACK), ...run(again.field, MAGNET_LOCK - 0.1)];
  assert.equal(again.car.attacks, 1);
  assert.deepEqual(hitsOn(events, "p2"), [], "the pull is not a free punch");
});

test("a special pressed a moment too early still goes off", () => {
  const { car, field } = armed("shock", [30, 0]);
  car.stagger = STAGGER_EASE + SPECIAL_BUFFER - 0.1;
  assert.deepEqual(tap(field, "p1", SPECIAL), []);
  assert.equal(car.special, "shock");
  const events = run(field, SPECIAL_BUFFER);
  assert.ok(events.some((event) => event.kind === "use" && event.special === "shock"));
  const late = armed("shock", [30, 0]);
  late.car.stagger = STAGGER_EASE + SPECIAL_BUFFER + 0.2;
  tap(late.field, "p1", SPECIAL);
  run(late.field, 1);
  assert.equal(late.car.special, "shock", "a press too far ahead is forgotten");
});

test("a puck the clock carries past a car still hits it", () => {
  const { field, target } = duel("popper", 9);
  tap(field, "p1", ATTACK);

  for (let i = 0; i < 30 && field.shots.length === 0; i += 1) {
    run(field, STEP);
  }

  assert.equal(field.shots.length, 1);
  field.time += 0.3;
  const [hit] = hitsOn(run(field, STEP), "p2");
  assert.ok(hit, "swept along the way it came");
  assert.equal(hit.how, "shot");
  assert.ok(hit.dx > 0.9);
  assert.equal(target.launches, 1);
});

test("a zap stalls everyone in reach where they stand", () => {
  const { field, target } = armed("zap", [6, 0]);
  tap(field, "p1", SPECIAL);
  assert.ok(target.stagger >= ZAP_STUN - STEP);
  assert.equal(target.damage, ZAP_DAMAGE);
  const from = target.x;
  run(field, ZAP_STUN - 0.25, { p2: AHEAD });
  assert.ok(Math.abs(target.x - from) < 0.3, "it goes nowhere");
  run(field, 1.2, { p2: AHEAD });
  assert.ok(target.x > from + 4, "then drives off");
});

test("a shield takes one blow and is gone", () => {
  const { car, field } = armed("shield", [-3, 0]);
  tap(field, "p1", SPECIAL);
  assert.equal(car.mod, "shield");
  const blocked = [...tap(field, "p2", ATTACK), ...run(field, 0.5)];
  assert.ok(blocked.some((event) => event.kind === "block" && event.key === "p1"));
  assert.equal(car.launches, 0);
  assert.equal(car.damage, 0);
  assert.equal(car.mod, "");
  const striker = field.cars.get("p2");
  assert.ok(striker);
  assert.equal(striker.cooldownOf, KINDS.bumper.whiff, "a blocked punch is a miss");
  run(field, KINDS.bumper.whiff);
  tap(field, "p2", ATTACK);
  run(field, 0.5);
  assert.equal(car.launches, 1);
});

test("a giant is bigger and far harder to throw, for a while", () => {
  const { car, field } = armed("giant", [30, 0]);
  tap(field, "p1", SPECIAL);
  assert.equal(car.mod, "giant");
  assert.ok(Math.abs(carRadius(car) / carRadius(makeCar("x", false)) - GIANT_RADIUS) < 1e-9);
  assert.ok(Math.abs(carWeight(car) - GIANT_WEIGHT) < 1e-9);
  run(field, MOD_SECONDS.giant + 0.1);
  assert.equal(car.mod, "");
});

test("turbo is a free boost for as long as it lasts", () => {
  const { car, field } = armed("turbo", [0, 30]);
  Object.assign(car, { meter: 0, x: -45 });
  tap(field, "p1", SPECIAL);
  run(field, 1, { p1: AHEAD });
  assert.ok(Math.hypot(car.vx, car.vz) > BOOST_SPEED, `turbo speed ${car.vx}`);
  run(field, MOD_SECONDS.turbo, { p1: { ...AHEAD, steer: 1 } });
  assert.equal(car.mod, "");
});

test("a wrench mends all the damage", () => {
  const { car, field } = armed("wrench");
  car.damage = 137;
  tap(field, "p1", SPECIAL);
  assert.equal(car.damage, 0);
});

test("a spring hops the car clear, and it stomps where it lands", () => {
  const { car, field, target } = armed("spring", [3.5, 0]);
  tap(field, "p1", SPECIAL);
  let top = 0;

  for (let t = 0; t < 0.4; t += STEP) {
    run(field, STEP);
    top = Math.max(top, car.y);
  }

  about(top, SPRING_HEIGHT, 0.2, "the hop peaks");
  const striker = place(field, "p3", -3, 0, 0);
  tap(field, "p3", ATTACK);
  run(field, 0.2);
  assert.equal(striker.attacks, 1);
  assert.equal(car.launches, 0, "a punch passes under it");
  const events = run(field, 1);
  const [hit] = hitsOn(events, "p2");
  assert.ok(hit);
  assert.equal(hit.how, "stomp");
  assert.ok(hit.dx > 0.9);
  assert.equal(target.launches, 1);
  assert.ok(car.y < 0.15 && car.up > 0.9, "and it is down on its wheels");
  closeField(field);
});

test("a boosted car rams; a car at its own speed only shoves", () => {
  const field = makeField(OPEN);
  place(field, "p1", -28, 0, 0);
  const target = place(field, "p2", 0, 0, 0);
  run(field, 0.7, { p1: AHEAD });
  const events = run(field, 1.2, { p1: { ...AHEAD, boost: true } });
  const [hit] = hitsOn(events, "p2");
  assert.ok(hit);
  assert.equal(hit.how, "ram");
  assert.equal(hit.reach, RAM_THROW);
  assert.equal(target.lastBy, "p1");
  const slow = makeField(OPEN);
  place(slow, "p1", -14, 0, 0);
  const other = place(slow, "p2", 0, 0, 0);
  const none = run(slow, 1.6, { p1: AHEAD });
  assert.equal(hitsOn(none, "p2").length, 0);
  assert.ok(other.x > 0.5, "pushed along all the same");
  closeField(field);
  closeField(slow);
});

test("two cars in one place come apart on their own: nobody is fired into the air or left on a roof", () => {
  const field = makeField(OPEN);
  const one = place(field, "p1", 4, 4, 0);
  const two = place(field, "p2", 4.4, 4, 0);
  let top = 0;

  for (let t = 0; t < 2; t += STEP) {
    run(field, STEP);
    top = Math.max(top, one.y, two.y);
  }

  assert.ok(top < 2.5, `nobody is fired into the air: ${top}`);
  assert.ok(Math.hypot(one.x - 4, one.z - 4) < 8 && Math.hypot(two.x - 4, two.z - 4) < 8);
  assert.ok(Math.hypot(one.x - two.x, one.z - two.z) > carRadius(one) * 2, "apart");
  assert.ok(one.y < 0.2 && two.y < 0.2, "and both on the floor");
  closeField(field);
});

test("a car thrown off the edge is its thrower's point, and comes back untouchable", () => {
  const field = makeField(OPEN);
  const edge = OPEN.halfX;
  place(field, "p1", edge - 5.5, 0, 0);
  const target = place(field, "p2", edge - 2.5, 0, 0);
  target.damage = 60;
  const events = tap(field, "p1", ATTACK);

  for (let t = 0; t < 3 && !events.some((event) => event.kind === "out"); t += STEP) {
    events.push(...run(field, STEP));
  }

  assert.ok(events.some((event) => event.kind === "fall" && event.key === "p2"));
  const out = events.find((event) => event.kind === "out");
  assert.ok(out && out.kind === "out");
  assert.equal(out.by, "p1");
  assert.equal(target.outBy, "p1");
  assert.equal(target.falls, 1);
  run(field, RESPAWN_SECONDS);
  assert.equal(target.mode, "drop");
  run(field, 1);
  assert.equal(target.mode, "drive");
  assert.ok(target.safe > 0 && target.safe <= SAFE_SECONDS);
  assert.ok(OPEN.def.spawns.some((spot) => Math.hypot(spot.x - target.x, spot.z - target.z) < 0.1));
  assert.equal(deliver(field, target, { ...punchFrom("p1"), id: "late" }), false);
  run(field, SAFE_SECONDS);
  assert.equal(deliver(field, target, { ...punchFrom("p1"), id: "later" }), true);
});

test("a car that drives off alone is nobody's point, and a hit stops counting", () => {
  const field = makeField(OPEN);
  const car = place(field, "p1", OPEN.halfX - 4, 0, 0);
  const events = run(field, 2, { p1: AHEAD });
  const out = events.find((event) => event.kind === "out");
  assert.ok(out && out.kind === "out");
  assert.equal(out.by, "");
  const later = makeField(OPEN);
  const hit = place(later, "p1", 0, 0, 0);
  deliver(later, hit, punchFrom("p9", 1));
  assert.equal(hit.lastBy, "p9");
  run(later, CREDIT_SECONDS + 0.1);
  assert.equal(hit.lastBy, "");
  assert.equal(car.falls, 1);
});

test("nothing lands before GO or after the horn", () => {
  for (const time of [-1, ROUND_MS / 1000 + 0.1]) {
    const { field, striker, target } = duel();
    field.time = time;
    striker.special = "shock";
    const events = run(field, 0.5, { p1: { ...ATTACK, gas: 1, special: true } });
    assert.deepEqual(events, []);
    assert.equal(striker.attacks, 0);
    assert.equal(striker.special, "shock");
    assert.equal(target.launches, 0);
    assert.ok(Math.abs(striker.x) < 0.01);
  }
});

test("the sweeper, the pistons and the pop bumpers all throw cars", () => {
  const sweeper = PINBALL.def.hazards.find((hazard) => hazard.kind === "sweeper");
  const piston = PINBALL.def.hazards.find((hazard) => hazard.kind === "piston");
  const bumper = PINBALL.def.hazards.find((hazard) => hazard.kind === "bumper");
  assert.ok(sweeper && piston && bumper);
  const angle = sweeperAngle(sweeper, 3);
  const swept = hazardHit(PINBALL, 3, Math.cos(angle) * 4, Math.sin(angle) * 4, 1.2);
  assert.ok(swept);
  assert.equal(swept.how, "sweeper");
  assert.equal(swept.by, "");
  assert.equal(
    hazardHit(PINBALL, 3, Math.cos(angle + 1.5) * 4, Math.sin(angle + 1.5) * 4, 1.2),
    null,
  );
  const fires = piston.period - piston.phase;
  assert.ok(pistonAt(piston, fires - PISTON_WARN / 2).warn > 0.4);
  assert.equal(pistonAt(piston, fires + 0.05).firing, true);
  const laneX = piston.x + Math.cos(piston.a) * 3;
  const laneZ = piston.z + Math.sin(piston.a) * 3;
  assert.equal(hazardHit(PINBALL, fires - 0.5, laneX, laneZ, 1.2), null);
  const shot = hazardHit(PINBALL, fires + 0.1, laneX, laneZ, 1.2);
  assert.ok(shot);
  assert.equal(shot.how, "piston");
  assert.ok(shot.dx * Math.cos(piston.a) + shot.dz * Math.sin(piston.a) > 0.8);
  assert.equal(hazardHit(PINBALL, fires + 0.4, laneX, laneZ, 1.2), null);
  assert.equal(hazardHit(PINBALL, fires + 0.4, laneX, laneZ, 1.2, false, 0.35)?.how, "piston");
  const jumped = makeField(PINBALL);
  jumped.time = fires - 0.05;
  const stood = place(jumped, "p1", laneX, laneZ, 0);
  run(jumped, STEP);
  jumped.time = fires + 0.3;
  assert.equal(hitsOn(run(jumped, STEP), "p1")[0]?.how, "piston", "a jump of the clock");
  assert.equal(stood.launches, 1);
  const popped = hazardHit(PINBALL, 5, bumper.x + bumper.r + 1, bumper.z, 1.2);
  assert.ok(popped);
  assert.equal(popped.how, "bumper");
  assert.ok(popped.dx > 0.9);
  const field = makeField(PINBALL);
  const ahead = sweeperAngle(sweeper, 0) + 0.5 * Math.sign(sweeper.rate);
  const car = place(field, "p1", Math.cos(ahead) * 4, Math.sin(ahead) * 4, 0);
  const events = run(field, 1.5);
  assert.equal(hitsOn(events, "p1")[0]?.how, "sweeper");
  assert.ok(car.launches >= 1);
  assert.ok(car.damage > 0);
});

test("the rim blinks, then drops, and takes its cars, toys and pads with it", () => {
  const start = ROUND_MS - SHRINK_MS;
  assert.deepEqual(shrinkAt(start - 100), { drop: 0, late: false, warn: false });
  assert.equal(shrinkAt(start + 100).warn, true);
  assert.equal(shrinkAt(start + 100).late, false);
  const gone = shrinkAt(start + SHRINK_WARN_MS + 500);
  assert.ok(gone.late && !gone.warn && gone.drop > 0);
  const end = PINBALL.halfX - 3;
  assert.ok(onBoard(PINBALL, end, 12));
  assert.ok(!onBoard(PINBALL, end, 12, true));
  const field = makeField(PINBALL);
  field.time = (start + SHRINK_WARN_MS) / 1000 - 0.2;
  const car = place(field, "p1", end, 12, 0);
  const events = run(field, 1.5);
  assert.ok(events.some((event) => event.kind === "out" && event.by === ""));
  assert.equal(car.falls, 1);
  const rimToys = PINBALL.def.hazards.filter((hazard) => hazardGone(PINBALL, hazard, true));
  assert.ok(rimToys.length >= 4, "the pistons go with the rim");
  assert.ok(rimToys.every((hazard) => !hazardGone(PINBALL, hazard, false)));
  const sweeper = PINBALL.def.hazards.find((hazard) => hazard.kind === "sweeper");
  assert.ok(sweeper && !hazardGone(PINBALL, sweeper, true));
  const before = cubesAt(PINBALL, 30, false);
  const after = cubesAt(PINBALL, 30, true);
  assert.equal(before.length, PINBALL.def.pads.length);
  assert.ok(after.length >= 6 && after.length < before.length);
  assert.ok(after.every((cube) => onBoard(PINBALL, cube.x, cube.z, true)));
});

test("a mine or a slick left on the rim goes with it", () => {
  const drops = (ROUND_MS - SHRINK_MS + SHRINK_WARN_MS) / 1000;

  for (const kind of ["mine", "oil"] as const) {
    const field = makeField(PINBALL);
    field.time = drops - 1;
    const car = place(field, "p1", PINBALL.halfX - 3, 12, Math.PI / 2);
    car.special = kind;
    tap(field, "p1", SPECIAL);
    const [laid] = field.shots;
    assert.ok(laid && onBoard(PINBALL, laid.x, laid.z));
    assert.ok(!onBoard(PINBALL, laid.x, laid.z, true), "on the rim");
    const events = run(field, 1.2);
    assert.ok(
      events.some((event) => event.kind === "pop" && !event.burst),
      `${kind} is gone`,
    );
    assert.equal(field.shots.length, 0);
  }
});

test("every start has a clear road: a car that only holds the pedal is not hit or dropped", () => {
  for (const arena of ARENAS.map(buildArena)) {
    for (const spot of arena.def.grid) {
      const field = makeField(arena);
      const car = place(field, "p1", spot.x, spot.z, spot.a);
      const events = run(field, 2.4, { p1: AHEAD });
      assert.deepEqual(hitsOn(events, "p1"), [], `${arena.def.id} from ${spot.x}, ${spot.z}`);
      assert.equal(car.falls, 0);
      assert.equal(car.mode, "drive");
      closeField(field);
    }
  }
});

test("every drop has one too, whenever in the round the car comes back", () => {
  for (const arena of ARENAS.map(buildArena)) {
    for (const spot of arena.def.spawns) {
      for (const time of [20, 23, 26, 100]) {
        const field = makeField(arena);
        field.time = time;
        const car = place(field, "p1", spot.x, spot.z, spot.a);
        dropCar(car, spot);
        const events: FieldEvent[] = [];

        for (let t = 0; t < 3 && car.mode === "drop"; t += STEP) {
          events.push(...run(field, STEP, { p1: AHEAD }));
        }

        events.push(...run(field, 2.4, { p1: AHEAD }));
        const where = `${arena.def.id} at ${time}s from ${spot.x}, ${spot.z}`;
        assert.deepEqual(hitsOn(events, "p1"), [], where);
        assert.equal(car.mode, "drive", where);
        closeField(field);
      }
    }
  }
});

test("every ramp throws every car clear over what it stands before", () => {
  for (const def of ARENAS) {
    const arena = buildArena({ ...def, hazards: [] });

    for (const ramp of def.blocks) {
      for (const kind of ramp.kind === "ramp" ? CAR_KINDS : []) {
        const field = makeField(arena);
        const back = ramp.hx + 9;
        const cos = Math.cos(ramp.a);
        const sin = Math.sin(ramp.a);
        const car = place(field, "p1", ramp.x - cos * back, ramp.z - sin * back, ramp.a, kind);
        let top = 0;

        for (let t = 0; t < 3.5; t += STEP) {
          run(field, STEP, { p1: AHEAD });
          top = Math.max(top, car.y);
        }

        const past = (car.x - ramp.x) * cos + (car.z - ramp.z) * sin;
        const where = `${def.id} ${kind} at ${ramp.x}, ${ramp.z}`;
        assert.ok(top > ramp.h * 0.9, `${where} leaves the lip at ${top}`);
        assert.ok(past > ramp.hx + 4 && car.falls === 0, `${where} lands ${past} on`);
        closeField(field);
      }
    }
  }
});

test("a car that is held stays off the board until it is let go", () => {
  const field = makeField(OPEN);
  field.time = 30;
  const car = place(field, "p1", 0, 0, 0);
  Object.assign(car, { held: true, mode: "out", modeT: 0 });
  run(field, RESPAWN_SECONDS + 2);
  assert.equal(car.mode, "out");
  car.held = false;
  run(field, STEP * 2);
  assert.equal(car.mode, "drop");
  closeField(field);
});

test("a car left standing drives off the moment it is asked, either way", () => {
  const field = makeField(OPEN);
  const back = place(field, "p1", 0, 0, 0);
  const on = place(field, "p2", 0, 20, 0);
  run(field, 4);
  run(field, 1.5, { p1: { ...NO_INPUT, gas: -1 }, p2: AHEAD });
  assert.ok(back.vx < -3, `reverse after a rest: ${back.vx}`);
  assert.ok(on.vx > MAX_SPEED * 0.8, `ahead after a rest: ${on.vx}`);
  closeField(field);
});

test("a car with a wheel in a pit is never left hanging on its lip, however soft the pedal", () => {
  const [box, , disc] = first.holes;
  assert.ok(box && disc && box.kind === "box" && disc.kind === "disc");

  for (const hole of [box, disc]) {
    const arena = buildArena({ ...first, blocks: [], hazards: [], holes: [hole] });
    const half = hole.kind === "box" ? hole.hz : hole.r;

    for (const off of [-0.6, -0.4, 0.4, 0.6]) {
      for (const gas of [0.3, 1]) {
        const field = makeField(arena);
        const car = place(field, "p1", hole.x - 14, hole.z + half * Math.sign(off) + off, 0);
        let still = 0;
        let most = 0;

        for (let t = 0; t < 6 && car.mode === "drive"; t += STEP) {
          run(field, STEP, { p1: { ...NO_INPUT, gas } });
          still = t > 1 && Math.hypot(car.vx, car.vz) < 1 ? still + STEP : 0;
          most = Math.max(most, still);
        }

        assert.ok(most < 1.5, `${hole.kind} ${off} at ${gas}: hung for ${most.toFixed(1)}s`);
        closeField(field);
      }
    }
  }
});

test("cubes come on a clock every client can work out, one a pad", () => {
  const onPad = (time: number) => cubesAt(PINBALL, time, false).find((cube) => cube.id < 100);
  assert.equal(onPad(CUBES_AT - CUBE_BEAM - 0.1), undefined);
  const firstCube = onPad(CUBES_AT - CUBE_BEAM + 0.1);
  assert.ok(firstCube);
  assert.equal(firstCube.id, 0);
  assert.equal(firstCube.landAt, CUBES_AT);
  assert.deepEqual(onPad(CUBES_AT + 1), firstCube);
  assert.equal(onPad(CUBES_AT + CUBE_EVERY)?.id, 1);
  assert.deepEqual(cubesAt(PINBALL, ROUND_MS / 1000 + 1, false), []);
  const all = cubesAt(PINBALL, 40, false);
  assert.equal(new Set(all.map((cube) => cube.id)).size, all.length);
  const lands = new Set(all.map((cube) => Math.round((cube.landAt % CUBE_EVERY) * 10)));
  assert.ok(lands.size > PINBALL.def.pads.length / 2, "the pads do not all land together");
});

test("a car that reaches a landed cube is offered it, and takes it once granted", () => {
  const field = makeField(PINBALL);
  const [pad] = PINBALL.def.pads;
  assert.ok(pad);
  field.time = CUBES_AT - 0.5;
  const car = place(field, "p1", pad[0], pad[1], 0);
  assert.deepEqual(run(field, 0.3), []);
  const events = run(field, 0.4);
  const reach = events.find((event) => event.kind === "reach");
  assert.ok(reach && reach.kind === "reach");
  assert.equal(reach.cube, 0);
  grant(field, "p1", reach.cube, "spring");
  assert.equal(car.special, "spring");
  assert.deepEqual(run(field, 0.3), []);
  car.x = pad[0] + 8;
  place(field, "p2", pad[0], pad[1], 0);
  assert.equal(
    run(field, 0.3).some((event) => event.kind === "reach"),
    false,
    "a taken cube is gone",
  );
});

test("what a cube holds is the same everywhere, and kinder to the back of the field", () => {
  const seen = new Set<SpecialKind>();
  let frontHeavy = 0;
  let backHeavy = 0;

  for (let round = 1; round <= 40; round += 1) {
    for (let cube = 0; cube < 60; cube += 1) {
      const front = specialFor(round, cube, 1, 8);
      const back = specialFor(round, cube, 8, 8);
      assert.equal(front, specialFor(round, cube, 1, 8));
      seen.add(front);
      frontHeavy += front === "seeker" || front === "zap" || front === "giant" ? 1 : 0;
      backHeavy += back === "seeker" || back === "zap" || back === "giant" ? 1 : 0;
    }
  }

  assert.equal(seen.size, SPECIALS.length);
  assert.ok(backHeavy > frontHeavy * 1.5, `${backHeavy} against ${frontHeavy}`);
});

test("a full round of bots is a fight: every attack and special is used, and nobody breaks", () => {
  const attacks = new Set<string>();
  const specials = new Set<string>();
  const all = { best: 0, byCar: 0, falls: 0 };

  for (const round of [1, 2, 4000]) {
    const log = playMatch(round);

    const count = (kind: FieldEvent["kind"]) =>
      log.events.filter((event) => event.kind === kind).length;

    const falls = log.outs.length;
    all.falls += falls;
    all.byCar += log.outs.filter((out) => out.by !== "").length;
    all.best = Math.max(all.best, ...log.scores.values());
    assert.ok(count("attack") > 45, `attacks: ${count("attack")}`);
    assert.ok(falls >= 10 && falls <= 60, `falls: ${falls}`);
    assert.ok(count("use") >= 20, `specials: ${count("use")}`);
    assert.ok(Math.max(...log.scores.values()) >= 2);
    assert.ok(log.parked < 4, `a bot sat still for ${log.parked.toFixed(1)}s`);

    for (const event of log.events) {
      if (event.kind === "hit") {
        assert.ok(Number.isFinite(event.x + event.z + event.reach));
        attacks.add(event.hit.how);
      } else if (event.kind === "use") {
        specials.add(event.special);
      }
    }
  }

  assert.ok(
    all.byCar > all.falls * 0.6,
    `${all.byCar} of ${all.falls} falls were somebody's doing`,
  );
  assert.ok(all.best >= 3, `the best round anyone had: ${all.best}`);

  for (const kind of CAR_KINDS) {
    assert.ok(attacks.has(KINDS[kind].attack), `${kind} landed its attack`);
  }

  assert.equal(specials.size, SPECIALS.length);
});

test("no car is a must-pick: over two dozen bot rounds every kind scores in one band", () => {
  const score = new Map<CarKind, number>();
  const seats = new Map<CarKind, number>();

  for (let round = 1; round <= 24; round += 1) {
    const log = playMatch(round);

    for (const [key, kind] of log.kinds) {
      score.set(kind, (score.get(kind) ?? 0) + (log.scores.get(key) ?? 0));
      seats.set(kind, (seats.get(kind) ?? 0) + 1);
    }
  }

  const each = CAR_KINDS.map((kind) => (score.get(kind) ?? 0) / (seats.get(kind) ?? 1));
  const mean = each.reduce((sum, value) => sum + value, 0) / each.length;

  for (const [index, value] of each.entries()) {
    assert.ok(
      value > mean * 0.6 && value < mean * 1.4,
      `${CAR_KINDS[index]} scores ${value.toFixed(2)} against a mean of ${mean.toFixed(2)}`,
    );
  }
});
