import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";

import { advanceTraversal, planTraversal } from "./traversal.ts";

const slab = (near: number, far: number, top: number, floor = 0) => ({
  min: new Vector3(-2, floor, -far),
  max: new Vector3(2, top, -near),
});

const start = new Vector3();
const barrier = slab(0.8, 1.45, 1.04);

const plan = (...boxes: Parameters<typeof planTraversal>[2]) =>
  planTraversal(start, 0, boxes, 0.32, 1.8);

test("vault clears the barrier and settles on the street at different frame rates", () => {
  for (const hz of [20, 60, 144]) {
    const player = {
      pos: start.clone(),
      vel: new Vector3(),
      traversal: plan(barrier),
      onGround: true,
      sprinting: true,
      speed: 6,
    };

    assert.ok(player.traversal);

    for (let n = 0; n < hz; n += 1) {
      advanceTraversal(player, 1 / hz);

      if (player.pos.z < -0.48 && player.pos.z > -1.77) {
        assert.ok(player.pos.y >= 1.04);
      }
    }

    assert.equal(player.traversal, null);
    assert.ok(player.onGround);
    assert.equal(player.pos.y, 0);
    assert.ok(player.pos.z < -1.77);
  }
});

test("first landing puts the shop roof in reach", () => {
  const steps = [slab(0.8, 2.66, 1.52), slab(2.68, 7.68, 3.2)];
  const move = plan(...steps);
  assert.ok(move);
  assert.equal(move.landing, 1.52);
  const roof = planTraversal(new Vector3(0, move.landing, move.end.z), 0, steps, 0.32, 1.8);
  assert.equal(roof?.landing, 3.2);
});

test("no traversal through tall walls, fences, low ceilings or a blocked landing", () => {
  assert.equal(plan(), null);
  assert.equal(plan(slab(0.5, 2, 2.1)), null);
  assert.equal(plan({ ...barrier, playerOnly: true }), null);
  assert.equal(plan({ ...barrier, bulletOnly: true }), null);
  assert.equal(plan(barrier, slab(-1, 2, 3, 2.2)), null);
  assert.equal(plan(barrier, slab(1.46, 3, 3)), null);
});

test("alternate grips keep both palms on the top face without changing the landing", () => {
  const corner = slab(0.8, 1.45, 1.04);
  const widths = new Set<number>();

  corner.max.x = 0.16;

  for (let sequence = 0; sequence < 3; sequence += 1) {
    const move = planTraversal(start, 0, [corner], 0.32, 1.8, sequence);

    assert.ok(move);
    assert.deepEqual(move.end, plan(barrier)?.end);
    widths.add(move.palms[1].x - move.palms[0].x);

    for (const palm of move.palms) {
      assert.equal(palm.y, corner.max.y);
      assert.ok(palm.x < corner.max.x && palm.x > corner.min.x);
      assert.ok(palm.z < corner.max.z && palm.z > corner.min.z);
    }
  }

  assert.equal(widths.size, 3);
});
