import assert from "node:assert/strict";
import { test } from "node:test";
import { Group, Vector3 } from "three";

import { looseProps } from "./loose-props.ts";

test("a walking player tips a cone, which settles and resets", () => {
  const mesh = new Group();
  const sim = looseProps([{ kind: "traffic_cone", mesh }], []);

  for (let i = 0; i < 240; i += 1) {
    sim.update(1 / 60, i < 34 ? [{ x: 0, y: 0, z: -0.65 + i * 0.047 }] : []);
  }

  const stop = mesh.position.clone();
  assert.ok(Math.abs(mesh.quaternion.w) < 0.95);
  assert.ok(stop.z > 0.2);

  for (let i = 0; i < 60; i += 1) {
    sim.update(1 / 60, []);
  }

  assert.ok(mesh.position.distanceTo(stop) < 0.01);
  sim.reset();
  assert.ok(mesh.position.length() < 0.01);
  assert.equal(mesh.quaternion.w, 1);
});

test("a moving can collides with the street barrier and remains on the near side", () => {
  const mesh = new Group();

  const sim = looseProps(
    [{ kind: "jerry_can", mesh }],
    [{ min: new Vector3(0.55, 0, -3), max: new Vector3(0.95, 2, 3) }],
  );

  sim.disturb(new Vector3(-0.35, 0.18, 0), 4, 18);
  let furthest = 0;

  for (let i = 0; i < 180; i += 1) {
    sim.update(1 / 60, []);
    furthest = Math.max(furthest, mesh.position.x);
  }

  assert.ok(furthest > 0.1 && furthest < 0.7);
  assert.ok(mesh.position.y > -0.01);
});

const run = (hz: number) => {
  const near = new Group();
  const far = new Group();
  far.position.set(8, 0, 0);

  const sim = looseProps(
    [
      { mesh: near, kind: "traffic_cone" },
      { mesh: far, kind: "jerry_can" },
    ],
    [],
  );

  sim.disturb(new Vector3(-0.2, 0, 0), 3, 9);

  for (let i = 0; i < 2 * hz; i += 1) {
    sim.update(1 / hz, []);
  }

  assert.ok(far.position.distanceTo(new Vector3(8, 0, 0)) < 0.01);
  assert.ok(near.position.x > 0.25);

  return near.position;
};

test("impulses are local and the fixed-step simulation is independent of display rate", () => {
  assert.ok(run(30).distanceTo(run(144)) < 0.04);
});
