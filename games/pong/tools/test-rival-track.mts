import assert from "node:assert/strict";
import { test } from "node:test";

import { RivalTrack } from "../src/net/rival-track.ts";
import type { InputStamp } from "../src/shared/input.ts";

interface Confirmed {
  stamp: InputStamp | null;
  x: number;
}

const play = (ticks: Confirmed[]) => {
  const track = new RivalTrack(0, 0);
  const drawn = new Map<number, number>();

  for (const [i, { stamp, x }] of ticks.entries()) {
    track.confirm(i + 1, x, stamp, (tick, at) => {
      assert.equal(drawn.has(tick), false, `tick ${tick} released twice`);
      drawn.set(tick, at);
    });
  }

  return { drawn, track };
};

const moving = (from: number, count: number, x0: number) =>
  Array.from({ length: count }, (_, i) => ({
    stamp: { at: from + i, back: 1 },
    x: x0 + i,
  }));

const collapsed = (from: number, lost: number, x0: number) => [
  ...Array.from({ length: lost }, () => ({ stamp: { at: from - 1, back: 1 }, x: x0 - 1 })),
  { stamp: { at: from + lost, back: 1 }, x: x0 + lost },
];

const series = (rounds: number) => {
  const ticks: Confirmed[] = [];
  let x = 0;

  for (let r = 0; r < rounds; r += 1) {
    ticks.push(...moving(ticks.length + 1, 20, x));
    x += 20;
    ticks.push(...collapsed(ticks.length + 1, 8, x));
    x += 9;
  }

  return ticks;
};

test("inputs the room never applied glide: the paddle moves on through a collapse", () => {
  const ticks = series(12);
  const lastCollapse = ticks.length - 9;
  const last = ticks.at(-1);
  assert.ok(last !== undefined);
  ticks.push(...Array.from({ length: 30 }, () => last));
  const { drawn, track } = play(ticks);
  assert.ok(track.wait >= 8, `waits ${track.wait} ticks`);

  for (let t = lastCollapse - 1; t < lastCollapse + 9; t += 1) {
    const step = (drawn.get(t + 1) ?? Number.NaN) - (drawn.get(t) ?? Number.NaN);
    assert.ok(Math.abs(step - 1) < 1e-9, `tick ${t}: step ${step}`);
  }
});

test("an owner who stood still is drawn standing, then stepping when it moves again", () => {
  const ticks: Confirmed[] = [
    ...moving(1, 10, 0),
    ...Array.from({ length: 8 }, () => ({ stamp: { at: 10, back: 1 }, x: 9 })),
    { stamp: { at: 19, back: 9 }, x: 10 },
  ];

  const { drawn } = play(ticks);

  for (let t = 10; t <= 18; t += 1) {
    assert.equal(drawn.get(t), 9, `tick ${t}`);
  }

  assert.equal(drawn.get(19), 10);
});

test("a late input lands on the tick it was meant for, once the track waits that long", () => {
  const warm = series(6);
  const n = warm.length;
  const last = warm.at(-1);
  assert.ok(last !== undefined && last.stamp !== null);
  const held = { stamp: last.stamp, x: last.x };
  const late = { stamp: { at: n + 2, back: n + 2 - last.stamp.at }, x: last.x + 5 };
  const ticks: Confirmed[] = [...warm, held, held, held, late];

  for (let i = 0; i < 12; i += 1) {
    ticks.push(late);
  }

  const { drawn, track } = play(ticks);
  assert.ok(track.wait >= 4, `waits ${track.wait} ticks`);
  assert.equal(drawn.get(n + 1), last.x);
  assert.equal(drawn.get(n + 2), last.x + 5);
  assert.equal(drawn.get(n + 3), last.x + 5);
});

test("with nobody steering, the confirmed paddle is drawn as it is", () => {
  const ticks = Array.from({ length: 30 }, (_, i) => ({ stamp: null, x: Math.sin(i) }));
  const { drawn } = play(ticks);

  for (let t = 1; t <= 30; t += 1) {
    assert.equal(drawn.get(t), Math.sin(t - 1));
  }
});
