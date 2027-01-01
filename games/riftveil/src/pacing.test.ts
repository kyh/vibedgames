import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { frameBudget } from "./pacing.ts";
import { sparkPool } from "./sparks.ts";
import { groundThreat } from "./threat.ts";
import { at, fresh } from "./sim.ts";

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
  budget.clear();
  run(budget, 30, 60);
  assert.equal(budget.scale, 0.73);
  run(budget, 1800, 120);
  assert.equal(budget.scale, 1);
  assert.ok(budget.mirror);
});

test("simultaneous impacts use a bounded shared mesh that clears between matches", () => {
  const scene = new T.Scene();
  const pool = sparkPool(scene, new T.IcosahedronGeometry());
  pool.emit(1, 2, 3, 0xff_22_11, 8);
  pool.emit(2, 1, 0, 0x00_00_ff, 12);
  pool.update(0.01);
  const mesh = at(scene.children, 0);
  assert.ok(mesh instanceof T.InstancedMesh);
  assert.equal(mesh.count, 20);
  assert.equal(scene.children.length, 1);
  pool.emit(0, 1, 2, 0xff_ff_ff, 1024);
  pool.update(0.01);
  assert.equal(mesh.count, mesh.instanceMatrix.count);
  pool.update(1);
  assert.equal(mesh.count, 0);
  pool.emit(0, 0, 0, 0, 5);
  pool.reset();
  pool.update(0.02);
  assert.equal(mesh.count, 0);
});

const battle = () => {
  const game = fresh(3);
  game.phase = "fight";
  const player = at(game.p, 0);

  const mark = {
    id: 123,
    i: 1,
    x: player.x,
    z: player.z,
    radius: 4,
    duration: 1.2,
    life: 0.6,
    pull: false,
  };

  game.marks.push(mark);

  return { game, player, mark };
};

test("the first relevant ground strike wins over own spells, remote spells and expired marks", () => {
  const { game, mark, player } = battle();
  game.marks.push(
    { ...mark, i: 0, life: 0.1 },
    { ...mark, x: mark.x + 4, life: 0.2 },
    { ...mark, life: 0 },
  );
  assert.equal(groundThreat(game, 0), mark);
  const earlier = { ...mark, i: 2, life: 0.4, pull: true };
  game.marks.push(earlier);
  assert.equal(groundThreat(game, 0), earlier);
  player.x -= 4;
  assert.equal(groundThreat(game, 0), null);
});

test("suppress warnings for safe airborne and protected impacts, spectators and intermissions", () => {
  const { game, mark, player } = battle();
  player.air = 0.55;
  assert.equal(groundThreat(game, 0), mark);
  mark.life = 0.2;
  assert.equal(groundThreat(game, 0), null);
  player.air = 0;
  player.ward = 0.25;
  assert.equal(groundThreat(game, 0), null);
  player.ward = 0;
  player.dash = 0.23;
  assert.equal(groundThreat(game, 0), null);
  player.dash = 0;
  player.h = 0;
  assert.equal(groundThreat(game, 0), null);
  player.h = 100;
  game.phase = "ready";
  assert.equal(groundThreat(game, 0), null);
});
