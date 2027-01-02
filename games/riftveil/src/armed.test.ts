import assert from "node:assert/strict";
import { test } from "node:test";
import { createArming } from "./armed.ts";

const dt = 1 / 60;
const aim = { x: 3, z: 4 };
const idle = { x: 1, aim: { x: 9, z: 9 }, keys: [false, false, false, false, false, false] };

const pressed = (keys: boolean[] | undefined) =>
  (keys ?? []).flatMap((down, i) => (down ? [i] : []));

test("a number takes a spell in hand, a second press or another number changes that", () => {
  const arming = createArming();
  assert.equal(arming.slot, -1);
  arming.pick(3);
  assert.equal(arming.slot, 3);
  arming.pick(4);
  assert.equal(arming.slot, 4);
  arming.pick(4);
  assert.equal(arming.slot, -1);
  arming.pick(1);
  assert.equal(arming.slot, -1);
  arming.pick(2);
  arming.drop();
  assert.equal(arming.slot, -1);
});

test("taking a spell in hand casts nothing until the click", () => {
  const arming = createArming();
  arming.pick(3);
  assert.equal(arming.apply(idle, true, dt), idle);
  arming.cast(aim);
  assert.equal(arming.slot, -1);
  assert.equal(arming.queued, 3);
  const input = arming.apply(idle, true, dt);
  assert.deepEqual(pressed(input.keys), [3]);
  assert.deepEqual(input.aim, aim);
  assert.equal(input.x, 1);
});

test("a click with an empty hand casts nothing", () => {
  const arming = createArming();
  arming.cast(aim);
  assert.equal(arming.queued, undefined);
  assert.equal(arming.apply(idle, true, dt), idle);
});

test("a click holds the attack back but never the dodge", () => {
  const arming = createArming();
  arming.pick(5);
  arming.cast(aim);
  const both = { ...idle, keys: [true, true, false, false, false, false] };
  assert.deepEqual(pressed(arming.apply(both, true, dt).keys), [1, 5]);
});

test("a click waits for a busy fighter, follows the aim, and goes back in hand after a second", () => {
  const arming = createArming();
  arming.pick(2);
  arming.cast(aim);
  assert.deepEqual(arming.apply(idle, true, dt).aim, aim);
  let ticks = 1;

  while (arming.queued !== undefined) {
    assert.deepEqual([arming.slot, arming.held, arming.waiting], [-1, 2, true]);
    const input = arming.apply(idle, true, dt);
    assert.deepEqual(input.aim, ticks < 7 ? aim : idle.aim);
    ticks += 1;
  }

  assert.ok(ticks >= 64 && ticks <= 68);
  assert.deepEqual([arming.slot, arming.waiting], [2, false]);
  assert.equal(arming.apply(idle, true, dt), idle);
});

test("a click in the countdown waits for the fight and can be taken back", () => {
  const arming = createArming();
  arming.pick(3);
  arming.cast(aim);

  for (let i = 0; i < 200; i += 1) {
    arming.apply(idle, true, dt, true);
  }

  assert.equal(arming.held, 3);
  arming.drop();
  assert.deepEqual([arming.held, arming.queued], [-1, undefined]);
  arming.pick(3);
  arming.cast(aim);
  arming.pick(3);
  assert.deepEqual([arming.held, arming.queued], [-1, undefined]);
});

test("a cast that has begun cannot be put away", () => {
  const arming = createArming();
  arming.pick(3);
  arming.cast(aim);
  arming.apply(idle, false, dt);
  arming.drop();
  assert.equal(arming.queued, 3);
  assert.equal(arming.held, -1);
});

test("once the cast begins the key stays down for two network sends, then lets go", () => {
  for (const fps of [30, 60, 144]) {
    const arming = createArming();
    arming.pick(2);
    arming.cast(aim);
    arming.apply(idle, true, 1 / fps);
    let time = 0;

    while (arming.queued !== undefined) {
      arming.apply(idle, false, 1 / fps);
      time += 1 / fps;
    }

    assert.ok(time >= 0.08 && time < 0.14);
  }
});

test("another spell can be taken in hand while the last click is on its way", () => {
  const arming = createArming();
  arming.pick(2);
  arming.cast(aim);
  arming.pick(4);
  assert.equal(arming.slot, 4);
  assert.deepEqual(pressed(arming.apply(idle, true, dt).keys), [2]);
  arming.clear();
  assert.deepEqual([arming.slot, arming.queued], [-1, undefined]);
});
