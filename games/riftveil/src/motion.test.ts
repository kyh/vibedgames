import { heroes } from "./heroes.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { legSolver } from "./footwork.ts";
import { movement } from "./motion.ts";
import { at, fresh } from "./sim.ts";

const makeLeg = (d: number) => {
  const hip = new T.Group();
  const thigh = new T.Group();
  const shin = new T.Group();
  const boot = new T.Group();
  hip.add(thigh);
  thigh.add(shin);
  shin.add(boot);
  thigh.position.set(0.094 * d, -0.014, 0);
  shin.position.y = -0.448;
  boot.position.y = -0.448;
  const plant = legSolver(thigh, shin, boot, d);

  return { hip, boot, plant };
};

const checkPlant = (hero: number, d: number, dx: number, dz: number) => {
  const { hip, boot, plant } = makeLeg(d);
  const walk = movement(hero);
  const model = { ...at(fresh().p, 0), fx: 0, fz: 1, dx, dz };
  let start: T.Vector3 | undefined;
  let frames = 0;
  let highest = 0;

  for (let k = 0; k < 144; k += 1) {
    const time = k / 60;
    const gait = walk(model, 1 / 60, time, 0);
    const { height, cycle, duty, distance, stride, lean, speed } = gait;
    hip.position.set(dx * time, height, dz * time);
    plant(height, cycle, duty, distance, stride, lean, speed, 0, 0);

    if (k < 60) {
      continue;
    }

    const sole = boot.localToWorld(new T.Vector3(0, -0.095, 0));
    const toe = boot.localToWorld(new T.Vector3(0, -0.095, 0.2));
    assert.ok(Math.min(sole.y, toe.y) > -0.002);
    highest = Math.max(highest, sole.y);
    const phase = (cycle + (d === 1 ? 0 : 0.5) + duty * 0.5) % 1;

    if (phase < duty) {
      start ??= sole;
      assert.ok(Math.max(sole.y, toe.y) < 0.01);
      assert.ok(sole.distanceTo(start) < 0.01);
      frames += 1;
    } else {
      start = undefined;
    }
  }

  assert.ok(highest > 0.15);
  assert.ok(frames >= 17);
};

test("Both boots plant, travel and lift for every fighter in all four directions", () => {
  for (const hero of heroes.keys()) {
    for (const d of [-1, 1]) {
      checkPlant(hero, d, 0, 5.6);
      checkPlant(hero, d, 0, -5.6);
      checkPlant(hero, d, 5.6, 0);
      checkPlant(hero, d, -5.6, 0);
    }
  }
});

test("Stops and reversals preserve momentum and settle at different frame rates", () => {
  for (const fps of [24, 60, 120]) {
    const gait = movement(0);
    const model = { ...at(fresh().p, 0), fx: 0, fz: 1, dz: 5.6 };

    for (let j = 0; j < fps; j += 1) {
      gait(model, 1 / fps, j / fps, 0);
    }

    model.dz = 0;
    assert.ok(gait(model, 1 / fps, 1, 0).stride > 0.65);
    model.dz = -5.6;
    assert.ok(gait(model, 1 / fps, 1 + 1 / fps, 0).stride > 0);

    for (let j = 0; j < fps; j += 1) {
      gait(model, 1 / fps, 2 + j / fps, 0);
    }

    assert.ok(gait(model, 1 / fps, 3, 0).stride < -0.99);
  }
});

test("An abrupt stop holds the supporting boot through ground contact", () => {
  for (const hero of heroes.keys()) {
    const walk = movement(hero);
    const { hip, boot, plant } = makeLeg(1);
    const model = { ...at(fresh().p, 0), fx: 0, fz: 1, dx: 0, dz: 5.6 };
    let contact: T.Vector3 | undefined;
    let steps = 0;
    let peak = 0;

    for (let k = 0; k < 72; k += 1) {
      const { height, cycle, duty, distance, stride, lean, speed, recovery } = walk(
        model,
        1 / 24,
        k / 24,
        0,
      );

      hip.position.y = height;
      plant(height, cycle, duty, distance, stride, lean, speed, 0, 0, recovery);
      const sole = boot.localToWorld(new T.Vector3(0, -0.095, 0));

      if (contact) {
        if (Math.max(sole.y, contact.y) < 0.01) {
          assert.ok(sole.distanceTo(contact) < 0.015);
        }

        steps += 1;
        peak = Math.max(peak, sole.y);
        contact = sole;

        if (steps === 12) {
          break;
        }

        continue;
      }

      if (k > 24 && (cycle + duty * 0.5) % 1 < 0.1) {
        contact = sole;
        model.dz = 0;
      }
    }

    assert.equal(steps, 12);
    assert.ok(peak > 0.06);
    assert.ok(contact && Math.abs(contact.z + 0.129) < 0.005);
  }
});
