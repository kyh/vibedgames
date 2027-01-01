import assert from "node:assert/strict";
import { test } from "node:test";
import { createMatch, step } from "../src/sim.ts";
import { launchPath } from "../src/trajectory.ts";
import { neutral } from "../src/types.ts";

test("practice path predicts a neutral launch without advancing the real fight", () => {
  const match = createMatch("bao", "kiro", "summit", true);
  const [attacker, rival] = match.fighters;
  rival.x = attacker.x + 70;
  rival.damage = 75;
  step(match, { ...neutral, smash: true }, neutral);

  for (let i = 0; i < 19 && !match.freeze; i += 1) {
    step(match, neutral, neutral);
  }

  assert.ok(match.freeze > 0);
  const before = structuredClone(match);
  const arc = launchPath(match, 1);
  assert.deepEqual(match, before);
  assert.ok(arc.length > 9);

  while (match.freeze > 0) {
    step(match, neutral, neutral);
  }

  for (const point of arc) {
    assert.deepEqual(point, { x: rival.x, y: rival.y - 46 });
    step(match, neutral, neutral);
  }
});
