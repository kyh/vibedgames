import assert from "node:assert/strict";
import { test } from "node:test";

import * as THREE from "three";

import { hasFlag, packFoe, packRun, unpackFoe, unpackRun } from "../src/net/wire.ts";
import { ARENA_RADIUS, CEILING, FLOOR } from "../src/sim/arena.ts";
import type { Prey } from "../src/sim/foes.ts";
import { Director, newRun } from "../src/sim/mission.ts";
import type { Run } from "../src/sim/mission.ts";
import { createPilot, place, stepPilot } from "../src/sim/pilot.ts";
import type { PilotWorld } from "../src/sim/pilot.ts";
import { levelAt } from "../src/sim/planes.ts";

const STEP = 1 / 60;

const prey = () => {
  const lead: Prey = {
    alive: true,
    f: new THREE.Vector3(0, 0, -1),
    id: "me",
    p: new THREE.Vector3(0, 70, 300),
    r: new THREE.Vector3(1, 0, 0),
    speed: 66,
    v: new THREE.Vector3(0, 0, -66),
  };

  return lead;
};

const director = (run: Run) =>
  new Director(run, {
    alarm: () => {},
    fire: () => {},
    info: () => {},
    reward: () => {},
  });

const raid = (level: number, crew: number, seconds: number) => {
  const run: Run = newRun(1, level, 0, crew);
  const d = director(run);
  const lead = prey();
  d.begin(0, lead);
  const stages = new Set<number>();
  let clock = 0;

  while (clock < seconds && run.phase !== "won" && run.phase !== "lost") {
    clock += STEP;
    d.step(STEP, clock, [lead], false);
    stages.add(run.stage);

    for (const e of d.foes) {
      if (e.hp > 0 && e.objective && run.phase === "fly") {
        d.hit(e.id, 9999, "me", "gun", clock);
      }
    }
  }

  return { clock, run, stages };
};

test("a crew that clears every objective wins the raid through all four stages", () => {
  const { clock, run, stages } = raid(1, 1, 600);

  assert.equal(run.phase, "won");
  assert.deepEqual(
    [...stages].toSorted((a, b) => a - b),
    [0, 1, 2, 3],
  );
  assert.ok(clock < 300, `raid took ${clock.toFixed(0)} s`);
  assert.ok(run.score > 0);
});

test("a full crew of four still finishes the raid", () => {
  const { run } = raid(2, 4, 600);

  assert.equal(run.phase, "won");
});

test("the raid is lost when every pilot is out of planes", () => {
  const run: Run = newRun(2, 1, 0, 1);
  const d = director(run);
  const lead = prey();
  d.begin(0, lead);
  let clock = 0;

  while (run.phase !== "fly") {
    clock += STEP;
    d.step(STEP, clock, [lead], false);
  }

  d.step(STEP, clock + STEP, [{ ...lead, alive: false }], true);

  assert.equal(run.phase, "lost");
});

test("foes and the run survive the wire", () => {
  const run: Run = newRun(7, 2, 12.5, 3);
  const d = director(run);
  d.begin(12.5, prey());
  const [foe] = d.foes;

  assert.ok(foe);

  foe.objective = true;
  foe.stun = 1;
  const back = unpackFoe(packFoe(foe));

  assert.equal(back.kind, foe.kind);
  assert.equal(back.role, foe.role);
  assert.ok(hasFlag(back, "objective"));
  assert.ok(hasFlag(back, "stun"));
  assert.ok(!hasFlag(back, "ram"));
  assert.ok(Math.abs(back.x - foe.p.x) < 0.11);

  const again = unpackRun(packRun(run));

  assert.ok(again);
  assert.equal(again.id, 7);
  assert.equal(again.level, 2);
  assert.equal(again.crew, 3);
  assert.equal(again.phase, run.phase);
});

test("a plane flown hard into a corner stays inside the arena", () => {
  const p = createPilot(0, 0, 3);
  place(p, new THREE.Vector3(0, 60, 0), new THREE.Vector3(0, 60, -100), 0);

  const world: PilotWorld = {
    armed: true,
    byId: new Map(),
    clock: 0,
    foes: [],
    hooks: {
      died: () => {},
      fx: {
        arc: () => {},
        blast: () => {},
        flame: () => {},
        ring: () => {},
        smoke: () => {},
        spark: () => {},
        trail: () => {},
        vapour: () => {},
      },
      hit: () => {},
      info: () => {},
      quake: () => {},
      sound: () => {},
      special: () => {},
      stun: () => {},
      tow: () => {},
    },
    hull: null,
    level: levelAt(1),
    shots: [],
  };

  const frame = {
    boost: true,
    fire: false,
    keyX: 0,
    keyY: 1,
    mouse: { active: false, h: 0, v: 0, x: 0, y: 0 },
    pick: -1,
    pursue: false,
    roll: 0,
    special: false,
    stickX: 0,
    stickY: 0,
    swap: 0,
  };

  for (let i = 0; i < 60 * 40; i += 1) {
    world.clock += STEP;
    stepPilot(p, frame, world, STEP);

    assert.ok(p.p.y <= CEILING + 1e-6 && p.p.y >= FLOOR - 1e-6);
    assert.ok(
      Math.hypot(p.p.x, p.p.z) < ARENA_RADIUS + 120,
      `drifted to ${Math.hypot(p.p.x, p.p.z).toFixed(0)} m`,
    );
  }
});
