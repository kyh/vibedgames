import assert from "node:assert/strict";
import { test } from "node:test";

import { packBots, unpackBots } from "../src/net/wire.ts";
import { FIRE_TIME, FUSE, GRID, MATCH_SIZE, ZONE_FINAL, ZONE_SUDDEN_DELAY } from "../src/shared/constants.ts";
import { CELL, DIRS, generateMap, idx, isSolid } from "../src/sim/map.ts";
import { playRound } from "../src/sim/match.ts";
import { World, newBody } from "../src/sim/world.ts";
import { fallTime, lastRing } from "../src/sim/zone.ts";

const blank = (grid = 11) => {
  const world = new World(1, 1, 0, grid);
  world.cells.fill(CELL.floor);

  for (let i = 0; i < grid; i += 1) {
    world.cells[idx(i, 0, grid)] = CELL.zone;
    world.cells[idx(i, grid - 1, grid)] = CELL.zone;
    world.cells[idx(0, i, grid)] = CELL.zone;
    world.cells[idx(grid - 1, i, grid)] = CELL.zone;
  }

  return world;
};

const walk = (world: World, body: ReturnType<typeof newBody>, dx: number, dy: number, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    world.move(body, dx, dy, 1 / 60);
  }
};

test("every open cell of a generated board joins the rest", () => {
  for (const seed of [1, 2, 3, 99, 12_345]) {
    const map = generateMap(seed, MATCH_SIZE);
    const seen = new Uint8Array(map.cells.length);
    const start = map.spawns[0] ?? 0;
    const queue = [start];
    seen[start] = 1;

    for (let head = 0; head < queue.length; head += 1) {
      const at = queue[head] ?? 0;

      for (const [dx, dy] of DIRS) {
        const n = idx((at % GRID) + dx, Math.floor(at / GRID) + dy);

        if (seen[n] === 0 && !isSolid(map.cells[n] ?? CELL.zone)) {
          seen[n] = 1;
          queue.push(n);
        }
      }
    }

    const islands = [...map.cells.keys()].filter((at) => !isSolid(map.cells[at] ?? CELL.zone) && seen[at] === 0);
    assert.equal(islands.length, 0, `seed ${seed}: ${islands.length} cells cut off`);
    assert.equal(map.spawns.length, MATCH_SIZE);

    for (const at of map.spawns) {
      assert.equal(map.cells[at], CELL.floor, `seed ${seed}: spawn on a block`);
    }
  }
});

test("the same seed makes the same board", () => {
  assert.deepEqual(generateMap(7, 64).cells, generateMap(7, 64).cells);
});

test("a body walks a lane, stops square against a block, and slides round a corner", () => {
  const world = blank();
  const body = newBody("a", "a", 0, false, 2, 2);
  world.bodies.set("a", body);
  world.cells[idx(5, 2, 11)] = CELL.hard;
  walk(world, body, 1, 0, 2);
  assert.equal(body.x, 4);
  assert.equal(body.y, 2);
  body.x = 3.8;
  walk(world, body, 0, 1, 0.5);
  assert.equal(body.x, 4);
  assert.ok(body.y > 2.5);
  const w2 = blank();
  const b2 = newBody("b", "b", 0, false, 2, 3.3);
  w2.bodies.set("b", b2);
  w2.cells[idx(3, 3, 11)] = CELL.hard;
  walk(w2, b2, 1, 0, 0.8);
  assert.ok(b2.x > 2.5, `stuck at ${b2.x}, ${b2.y}`);
  assert.equal(Math.round(b2.y), 4);
});

test("a body walks off its own bomb but not back on", () => {
  const world = blank();
  const body = newBody("a", "a", 0, false, 4, 4);
  world.bodies.set("a", body);
  world.placeBomb("a", world.bombCell(body), 2, 0);
  walk(world, body, 1, 0, 1);
  assert.ok(body.x > 5);
  walk(world, body, -1, 0, 1);
  assert.equal(body.x, 5);
});

test("a blast reaches its range, stops at the first crate, opens it, and chains bombs", () => {
  const world = blank();
  world.cells[idx(4, 5, 11)] = CELL.crate;
  world.cells[idx(4, 6, 11)] = CELL.crate;
  const first = world.placeBomb("a", idx(4, 4, 11), 3, 0);
  world.placeBomb("b", idx(7, 4, 11), 1, 0, undefined, 10);
  const { cells } = world.blastCells(first);
  assert.ok(cells.includes(idx(4, 5, 11)));
  assert.ok(!cells.includes(idx(4, 6, 11)));
  world.detonate(FUSE);
  assert.equal(world.cells[idx(4, 5, 11)], CELL.floor);
  assert.equal(world.cells[idx(4, 6, 11)], CELL.crate);
  assert.equal(world.bombs.size, 1);
  world.detonate(FUSE + 0.2);
  assert.equal(world.bombs.size, 0);
});

test("a blast takes the body standing in it and credits the bomb's owner", () => {
  const world = blank();
  const owner = newBody("o", "o", 0, false, 2, 3);
  const victim = newBody("v", "v", 0, false, 4, 4.2);
  world.bodies.set("o", owner);
  world.bodies.set("v", victim);
  world.placeBomb("o", idx(4, 2, 11), 3, 0);
  world.detonate(FUSE);
  world.judge(FUSE + 0.01, [owner, victim], true);
  assert.equal(victim.alive, false);
  assert.equal(owner.alive, true);
  assert.equal(owner.kills, 1);
  assert.equal(victim.place, 2);
  const late = newBody("l", "l", 0, false, 4, 3);
  world.bodies.set("l", late);
  world.judge(FUSE + FIRE_TIME + 0.05, [late], true);
  assert.equal(late.alive, true);
});

test("the zone falls from the edge in, holds a final square, then sudden death takes the middle", () => {
  const last = lastRing(GRID);
  assert.ok(fallTime(1, 1) < fallTime(2, 2));
  assert.ok(fallTime(last, last) < Infinity);
  const open = GRID - 2 * (last + 1);
  assert.equal(open, ZONE_FINAL);
  const mid = Math.floor(GRID / 2);
  assert.ok(fallTime(last + 1, last + 1) > fallTime(last, last) + ZONE_SUDDEN_DELAY, "the square holds before sudden death");
  assert.ok(Number.isFinite(fallTime(mid, mid)), "sudden death reaches the middle");
});

test("bot positions survive the wire", () => {
  const bots = [
    { face: 0, x: 3.5, y: 40.25 },
    { face: Math.PI, x: 47, y: 1 },
  ];

  const back = unpackBots(packBots(bots));
  assert.equal(back.length, 2);
  assert.ok(Math.abs((back[0]?.x ?? 0) - 3.5) < 1 / 32);
  assert.ok(Math.abs((back[1]?.face ?? 0) - Math.PI) < 1e-6);
});

test("a bots-only round thins out and ends with at most one standing", () => {
  const { deaths, t, world } = playRound(42, MATCH_SIZE, { until: 260 });
  assert.ok(world.alive() <= 1, `${world.alive()} still standing at ${t.toFixed(0)} s`);
  assert.ok(deaths.filter((d) => d.t < 10).length < MATCH_SIZE / 3);
  assert.ok(t > 45);
});
