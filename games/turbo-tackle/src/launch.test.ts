import assert from "node:assert/strict";
import { test } from "node:test";

import { ChaseCamera } from "./camera.ts";
import { REPLAY_START, GoalReplay } from "./replay.ts";
import { GOAL_TIME, Match } from "./sim.ts";
import type { MatchEvent } from "./sim.ts";
import { HEIGHT, MID_Y, NET_X, WIDTH } from "./sport.ts";
import { Vector3 } from "three";

const DT = 1 / 120;

const step = (m: Match, ticks: number, each?: () => void) => {
  for (let i = 0; i < ticks; i += 1) {
    m.step(DT, null, null);
    each?.();
  }
};

const shoot = (knockback = true) => {
  const m = new Match();
  m.knockback = knockback;
  m.phase = "play";
  Object.assign(m.ball, { vx: 200, x: WIDTH + 5, y: MID_Y });
  Object.assign(m.cars[0], { vx: 120, x: WIDTH - 60, y: MID_Y + 12 });
  Object.assign(m.cars[1], { x: WIDTH - 40, y: MID_Y - 50 });

  return m;
};

test("a goal throws nearby cars off the ground, away from the net, and lands them upright", () => {
  const m = shoot();
  step(m, 1);
  assert.equal(m.phase, "goal");
  const from = m.cars.map((c) => c.x);
  const peak = [0, 0];
  let turned = 0;

  step(m, REPLAY_START / DT, () => {
    for (const c of m.cars) {
      peak[c.team] = Math.max(peak[c.team] ?? 0, c.z);
      turned = Math.max(turned, c.roll);
      assert.ok(c.x >= 0 && c.x <= WIDTH && c.y >= 0 && c.y <= HEIGHT);
    }
  });

  for (const [i, c] of m.cars.entries()) {
    assert.ok((peak[i] ?? 0) > 40);
    assert.ok((from[i] ?? 0) - c.x > 140);
    assert.equal(c.z, 0, "cars are down before the replay cuts in");
    assert.equal(c.roll, 0);
  }

  assert.ok(turned > Math.PI);
  assert.deepEqual(m.score, [1, 0]);
  step(m, (GOAL_TIME - REPLAY_START) / DT + 1);
  assert.equal(m.phase, "kickoff");
  assert.ok(m.cars.every((c) => c.blown === 0 && c.z === 0));
  assert.equal(m.cars[0].x, NET_X - 224);
});

test("the blast fades with distance and skips a car at the far end", () => {
  const m = shoot();
  m.cars[0].x = WIDTH - 250;
  m.cars[0].vx = 0;
  m.cars[1].x = 60;
  step(m, 1);
  const [near, far] = m.cars;
  assert.ok(near.blown > 0 && near.blown < 0.6);
  assert.equal(far.blown, 0);
  assert.equal(far.vz, 0);
});

test("without knockback the cars hold still after a goal", () => {
  const m = shoot(false);
  step(m, 1);
  const [car] = m.cars;
  const { x, y } = car;
  step(m, 60);
  assert.deepEqual([car.x, car.y, car.z], [x, y, 0]);
});

test("the replay sets off the same blast without touching the live match", () => {
  const m = shoot();
  const tape = new GoalReplay();
  m.step(DT, null, null);
  m.phase = "play";
  tape.record(m);
  m.phase = "goal";
  tape.record(m);
  const live = structuredClone(m.cars);
  const events: MatchEvent[] = [];
  let shown = m;

  for (let i = 0; i < 72; i += 1) {
    shown = tape.finale(m, 1 / 60, events);
  }

  assert.notEqual(shown, m);
  assert.deepEqual(m.cars, live);
  step(m, 144);
  assert.ok(Math.abs(shown.cars[0].x - m.cars[0].x) < 2);
  assert.ok(events.some((e) => e.type === "bump"));
});

test("the goal cut keeps both landed cars on screen", () => {
  for (const aspect of [1, 16 / 9, 2.2]) {
    const m = shoot();
    const rig = new ChaseCamera();
    step(m, 1);

    for (let i = 0; i < REPLAY_START * 60 - 2; i += 1) {
      step(m, 2);
      rig.update(m, 0, aspect, 1 / 60, false, false, 0);
    }

    for (const c of m.cars) {
      const at = new Vector3(c.x, 5, c.y).project(rig.lens);
      assert.ok(Math.abs(at.x) < 0.95 && at.y > -0.95 && at.y < 0.45 && at.z < 1);
    }
  }
});
