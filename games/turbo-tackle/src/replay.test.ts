import assert from "node:assert/strict";
import { test } from "node:test";

import { GoalReplay } from "./replay.ts";
import { Match } from "./sim.ts";

test("a replay interpolates the final 1.8 s and leaves the live result untouched", () => {
  const tape = new GoalReplay();
  const m = new Match();
  m.phase = "play";

  for (let i = 0; i <= 300; i += 1) {
    m.cars[0].x = i;
    m.ball.x = i + 20;

    if (i === 300) {
      m.phase = "goal";
    }

    tape.record(m);
  }

  m.score[0] = 1;

  for (let i = 0; i < 500; i += 1) {
    tape.record(m);
  }

  assert.equal(tape.sample(m, 0).ball.x, 104);
  assert.ok(Math.abs(tape.sample(m, 0.5).cars[0].x - 211.44) < 0.001);
  assert.equal(tape.sample(m, 1).ball.x, 320);
  assert.equal(m.ball.x, 320);
  assert.equal(m.phase, "goal");
  assert.deepEqual(m.score, [1, 0]);
  m.phase = "kickoff";
  tape.record(m);
  assert.equal(tape.sample(m, 0), m);
});

test("replays cross the angle seam by the short turn and reset on a restart", () => {
  const tape = new GoalReplay();
  const m = new Match();
  m.phase = "play";
  m.cars[1].angle = 3.12;
  tape.record(m);
  m.phase = "goal";
  m.cars[1].angle = -3.12;
  tape.record(m);
  assert.ok(Math.abs(tape.sample(m, 0.5).cars[1].angle) > 3);
  tape.reset();
  assert.equal(tape.sample(m, 0), m);
});
