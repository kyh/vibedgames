import assert from "node:assert/strict";
import { test } from "node:test";

import { viewOf } from "../src/net/pose.ts";
import {
  REEL_LEAD,
  REEL_MOST,
  SLOW_AFTER,
  SLOW_BEFORE,
  SLOW_RATE,
  TAPE_SECONDS,
  Tape,
  cutReel,
  reelFrame,
  wind,
} from "../src/scenes/replay.ts";
import type { TapeCar } from "../src/scenes/replay.ts";
import { makeCar } from "../src/sim/car.ts";
import { headingQuat } from "../src/sim/vehicle.ts";

const FRAME = 1 / 60;

const carAt = (key: string, x: number, a: number) =>
  ({
    flash: 0,
    key,
    swing: 0,
    view: { ...viewOf(makeCar(key, false)), a, mode: "drive", q: [...headingQuat(a)], x },
    x,
    z: 0,
  }) satisfies TapeCar;

const taped = (seconds: number) => {
  const tape = new Tape();

  for (let t = 0; t < seconds; t += FRAME) {
    tape.record({ cars: [carAt("p1", t * 10, 0)], cubes: [], seconds: t, shots: [], t });
  }

  return tape;
};

const play = (reel: NonNullable<ReturnType<typeof cutReel>>) => {
  let watched = 0;

  for (; reel.at < reel.to && watched < 30; watched += FRAME) {
    wind(reel, FRAME);
  }

  return watched;
};

test("the tape holds the last few seconds and lets the rest go", () => {
  const tape = taped(10);
  const [first] = tape.frames;
  const last = tape.frames.at(-1);
  assert.ok(first && last);
  assert.ok(last.t - first.t <= TAPE_SECONDS + FRAME, `${last.t - first.t}s kept`);
  assert.ok(last.t - first.t > TAPE_SECONDS - 2 * FRAME);
  tape.cue(1, () => {
    assert.fail("a cue older than the tape");
  });
  tape.record({ cars: [], cubes: [], seconds: 10, shots: [], t: 10 });
  assert.equal(tape.cues.length, 0);
});

test("a replay opens just before the blow, slows through it and stops where the tape does", () => {
  const tape = taped(5);
  const fired: string[] = [];

  for (const [t, name] of [
    [2.2, "early"],
    [4, "blow"],
    [4.6, "after"],
  ] as const) {
    tape.cue(t, () => {
      fired.push(name);
    });
  }

  const reel = cutReel(tape, { by: "p2", fellAt: 4.5, hitAt: 4 });
  assert.ok(reel);
  assert.ok(Math.abs(reel.from - (4 - REEL_LEAD)) < FRAME * 2, `opens at ${reel.from}`);
  assert.equal(reel.by, "p2");
  const length = reel.to - reel.from;
  const watched = play(reel);
  const slowed = (SLOW_BEFORE + SLOW_AFTER) * (1 / SLOW_RATE - 1);
  assert.deepEqual(fired, ["blow", "after"]);
  assert.ok(Math.abs(watched - (length + slowed)) < 0.1, `${watched}s to watch ${length}s`);
  assert.equal(wind(reel, FRAME), 0);
  assert.deepEqual(fired, ["blow", "after"]);
});

test("a replay is never longer than its cap, and a hold stops it dead", () => {
  const tape = taped(6);
  const reel = cutReel(tape, { by: "", fellAt: 5.2, hitAt: 1.5 });
  assert.ok(reel);
  assert.ok(reel.to - reel.from <= REEL_MOST + FRAME, `${reel.to - reel.from}s of tape`);
  assert.ok(Math.abs(reel.focus - 5.2) < 1e-9, `a blow too old to show: the fall at ${reel.focus}`);
  assert.ok(Math.abs(reel.from - (5.2 - REEL_LEAD)) < FRAME * 2);
  reel.hold = 0.1;
  const before = reel.at;
  assert.equal(wind(reel, 0.05), 0);
  assert.equal(reel.at, before);
  wind(reel, 0.05);
  assert.ok(wind(reel, 0.05) > 0);
  assert.equal(cutReel(taped(0.3), { by: "", fellAt: 0.2, hitAt: 0.1 }), null);
});

test("between two frames a replay eases every car, the short way round", () => {
  const tape = new Tape();
  const near = Math.PI - 0.2;
  tape.record({ cars: [carAt("p1", 0, near)], cubes: [], seconds: 0, shots: [], t: 0 });
  tape.record({ cars: [carAt("p1", 10, -near)], cubes: [], seconds: 1, shots: [], t: 1 });
  const reel = cutReel(tape, { by: "", fellAt: 0.9, hitAt: 0.5 });
  assert.ok(reel);
  reel.at = 0.5;
  const frame = reelFrame(reel);
  const car = frame?.cars[0];
  assert.ok(frame && car);
  assert.ok(Math.abs(frame.seconds - 0.5) < 1e-9);
  assert.ok(Math.abs(car.x - 5) < 1e-9 && Math.abs(car.view.x - 5) < 1e-9);
  assert.ok(Math.abs(Math.abs(car.view.a) - Math.PI) < 1e-6, `heading ${car.view.a}`);
  assert.ok(Math.abs(Math.hypot(...car.view.q) - 1) < 1e-9);
});
