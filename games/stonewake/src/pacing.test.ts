import assert from "node:assert/strict";
import { test } from "node:test";
import { frameBudget } from "./pacing.ts";
import { fresh } from "./sim.ts";
import { at } from "./state.ts";
import type { Zone } from "./state.ts";
import { groundThreat } from "./threat.ts";

const run = (budget: ReturnType<typeof frameBudget>, frames: number, fps: number) => {
  for (let i = 0; i < frames; i += 1) {
    budget.sample(1 / fps);
  }
};

test("occasional stalls and resuming a hidden tab do not permanently degrade the picture", () => {
  const budget = frameBudget();

  for (let i = 0; i < 12; i += 1) {
    run(budget, 70, 60);
    budget.sample(0.18);
  }

  run(budget, 4, 8);
  budget.sample(0);
  budget.sample(2);
  run(budget, 120, 120);
  assert.equal(budget.scale, 1);
  assert.ok(budget.mirror);
});

test("drop the mirror first, hold steady through mixed frame times, then restore quality in stages", () => {
  const budget = frameBudget();
  run(budget, 15, 30);
  assert.equal(budget.mirror, false);
  assert.equal(budget.scale, 1);
  run(budget, 60, 30);
  assert.equal(budget.scale, 0.86);
  assert.equal(budget.overloaded, false);

  for (let i = 0; i < 8; i += 1) {
    run(budget, 72, 60);
    run(budget, 24, 30);
  }

  assert.equal(budget.scale, 0.86);
  run(budget, 275, 60);
  assert.equal(budget.scale, 1);
  assert.equal(budget.mirror, false);
  run(budget, 270, 60);
  assert.ok(budget.mirror);
});

test("sustained overload reaches a bounded floor and stable fast frames recover", () => {
  const budget = frameBudget();
  run(budget, 30, 8);
  assert.equal(budget.scale, 0.73);
  assert.equal(budget.overloaded, true);
  budget.clear();
  run(budget, 30, 60);
  assert.equal(budget.scale, 0.73);
  run(budget, 1800, 120);
  assert.equal(budget.overloaded, false);
  assert.equal(budget.scale, 1);
  assert.ok(budget.mirror);
});

const battle = () => {
  const game = fresh(3);
  game.phase = "fight";
  const player = at(game.p, 0);

  const zone: Zone = {
    id: 123,
    i: 1,
    kind: "meteor",
    x: player.x,
    z: player.z,
    fx: 1,
    fz: 0,
    radius: 4,
    length: 0,
    duration: 1.2,
    life: 0.6,
    bonus: 0,
    hits: [],
  };

  game.zones.push(zone);

  return { game, player, zone };
};

test("the first strike that will land is shown, not own spells, far ones or what is past", () => {
  const { game, zone, player } = battle();
  game.zones.push(
    { ...zone, i: 0, life: 0.1 },
    { ...zone, x: zone.x + 5, life: 0.2 },
    { ...zone, kind: "riftbreak", x: zone.x + 5, length: 14, radius: 1, duration: 0.3, life: 0.2 },
  );
  assert.equal(groundThreat(game, 0)?.zone, zone);
  const earlier = { ...zone, i: 2, kind: "zenith", life: 0.4 };
  game.zones.push(earlier);
  assert.equal(groundThreat(game, 0)?.zone, earlier);

  const lane = {
    ...earlier,
    kind: "glacier",
    x: zone.x - 3,
    length: 13,
    duration: 0.55,
    life: 0.5,
  };

  game.zones.push(lane);
  assert.equal(groundThreat(game, 0)?.zone, lane);
  player.x -= 6;
  assert.equal(groundThreat(game, 0), null);
});

test("a storm warns of each bite in turn", () => {
  const { game, zone } = battle();
  Object.assign(zone, { kind: "blizzard", duration: 3, life: 2.8 });
  const first = groundThreat(game, 0)?.until ?? 0;
  assert.ok(first > 0.25 && first < 0.35);
  zone.life = 2.4;
  const second = groundThreat(game, 0)?.until ?? 0;
  assert.ok(second > 0.35 && second < 0.45);
});

test("no warning for what a jump, a dodge, a leap or smoke will clear, nor out of a fight", () => {
  const { game, zone, player } = battle();
  player.air = 0.55;
  assert.equal(groundThreat(game, 0)?.zone, zone);
  zone.life = 0.2;
  assert.equal(groundThreat(game, 0), null);
  player.air = 0;
  assert.equal(groundThreat(game, 0)?.zone, zone);

  for (const safe of [
    { ward: 0.25 },
    { dash: 0.23 },
    { leap: 0.3 },
    { aura: "shroud", auraT: 0.5 },
    { h: 0 },
  ]) {
    const guarded = structuredClone(game);
    Object.assign(at(guarded.p, 0), safe);
    assert.equal(groundThreat(guarded, 0), null);
  }

  game.phase = "ready";
  assert.equal(groundThreat(game, 0), null);
});
