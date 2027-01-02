import assert from "node:assert/strict";
import { test } from "node:test";
import { arenaRadius, cover, obstruction } from "./arena.ts";

const { cos, sin, PI, hypot } = Math;
const body = 0.45;
const whole = cover.map(() => 1);

const ring = (radius: number, count: number) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (2 * PI * i) / count;

    return { x: radius * sin(angle), z: radius * cos(angle) };
  });

const reach = (from: { x: number; z: number }, angle: number, floor: number) => {
  let length = 0;

  while (length < 2 * floor) {
    const end = {
      x: from.x + (length + 0.5) * sin(angle),
      z: from.z + (length + 0.5) * cos(angle),
    };

    if (hypot(end.x, end.z) > floor || obstruction(from, end, whole, 0.8) >= 0) {
      break;
    }

    length += 0.5;
  }

  return length;
};

test("nobody starts inside cover", () => {
  for (const spawn of [...ring(17, 8), ...ring(7.5, 2), ...ring(7.5, 4)]) {
    for (const c of cover) {
      assert.ok(hypot(spawn.x - c.x, spawn.z - c.z) > c.radius + 2 * body);
    }
  }
});

test("two fighters can pass between any two pieces, and round every piece", () => {
  for (const [i, a] of cover.entries()) {
    assert.ok(hypot(a.x, a.z) + a.radius + 2.4 < arenaRadius);

    for (const b of cover.slice(i + 1)) {
      assert.ok(hypot(a.x - b.x, a.z - b.z) - a.radius - b.radius >= 2.4);
    }
  }
});

test("a quarter turn is the same ground", () => {
  for (const a of cover) {
    assert.ok(
      cover.some(
        (b) =>
          hypot(a.z - b.x, -a.x - b.z) < 1e-9 && a.radius === b.radius && a.crystal === b.crystal,
      ),
    );
  }
});

test("every start has long lanes and something to hide behind", () => {
  for (const spawn of ring(17, 8)) {
    const lanes = Array.from({ length: 48 }, (_, i) =>
      reach(spawn, (i * PI) / 24, arenaRadius),
    ).filter((length) => length >= 12);

    assert.ok(lanes.length >= 5, `${lanes.length} lanes`);
    assert.ok(cover.some((c) => hypot(spawn.x - c.x, spawn.z - c.z) < 7.2));
    assert.ok(obstruction(spawn, { x: -spawn.x, z: -spawn.z }, whole) >= 0);
  }
});

test("the last of the floor still has cover, and room around it", () => {
  for (const floor of [15, 11, 8, 6]) {
    assert.ok(cover.filter((c) => hypot(c.x, c.z) + c.radius <= floor).length >= 5);
  }

  const last = cover.filter((c) => hypot(c.x, c.z) < 8);
  assert.ok(last.every((c) => c.crystal));
  const covered = last.reduce((sum, c) => sum + c.radius ** 2, 0) / 64;
  assert.ok(covered < 0.12);
});
