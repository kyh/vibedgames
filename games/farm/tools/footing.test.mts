import assert from "node:assert/strict";
import { test } from "node:test";
import { MAP_W, TILE } from "../src/config.ts";
import { canStand, spawnResolver, walk } from "../src/systems/footing.ts";
import { pathTo } from "../src/systems/pathfind.ts";
import { SPAWN } from "../src/world/mapgen.ts";
import { World, tileIdx } from "../src/world/world.ts";
import { CELL } from "../src/world/worldmap.ts";

const center = (tx: number, ty: number) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });

test("large strides stop flush on either side of a bank and slide along it", () => {
  const world = new World();
  world.kind.fill(CELL.grass);

  for (let ty = 0; ty < 10; ty += 1) {
    world.kind[tileIdx(4, ty)] = CELL.water;
  }

  const west = center(2, 1);
  walk(world, west, 96, 48);
  assert.deepEqual(west, { x: 4 * TILE - 4, y: 4.5 * TILE });
  assert.ok(canStand(world, west.x, west.y));
  assert.ok(!canStand(world, west.x + 0.1, west.y));
  const east = center(6, 1);
  walk(world, east, -96, -48);
  assert.deepEqual(east, { x: 5 * TILE + 4, y: 3 });
});

test("the boots cannot cut across a diagonal gap or pass through a standing tree", () => {
  const world = new World();
  world.kind.fill(CELL.grass);
  world.kind[tileIdx(2, 1)] = CELL.solid;
  const tree = world.addObject({ h: 1, hp: 3, maxHp: 3, tx: 1, ty: 2, type: "tree", w: 1 });
  const feet = center(1, 1);
  walk(world, feet, 32, 32);
  assert.deepEqual(feet, { x: 2 * TILE - 4, y: 2 * TILE - 3 });
  world.removeObject(tree);
  walk(world, feet, 0, TILE);
  assert.ok(Math.abs(feet.y - (3 * TILE - 3)) < 1e-8);
});

test("spawn recovery preserves legal saves but excludes disconnected islands and obstacles", () => {
  const world = new World();
  const { tx, ty } = SPAWN;
  world.kind[tileIdx(tx, ty)] = CELL.grass;
  world.kind[tileIdx(tx + 1, ty)] = CELL.grass;
  world.kind[tileIdx(tx + 3, ty)] = CELL.grass;
  const resolve = spawnResolver(world);
  const legal = { x: tx * TILE + 6, y: ty * TILE + 12 };
  assert.deepEqual(resolve(legal), legal);
  assert.deepEqual(resolve(center(tx + 3, ty)), center(tx + 1, ty));
  assert.deepEqual(resolve(center(tx + 2, ty)), center(tx + 1, ty));
});

test("a click just outside the map cannot wrap to another row", () => {
  const world = new World();
  world.kind.fill(CELL.grass);
  assert.deepEqual(pathTo(world, SPAWN, MAP_W, 1), []);
  assert.deepEqual(pathTo(world, SPAWN, -1, 1), []);
});

test("straight journeys stay straight and tool targets finish within cardinal reach", () => {
  const world = new World();
  world.kind.fill(CELL.grass);
  const from = { tx: 4, ty: 10 };
  const path = pathTo(world, from, 14, 10);
  assert.equal(path.length, 10);

  for (const point of path) {
    assert.equal(Math.floor(point.y / TILE), from.ty);
  }

  const clicked = { tx: 9, ty: 15 };

  for (const terrain of [CELL.grass, CELL.solid]) {
    world.kind[tileIdx(clicked.tx, clicked.ty)] = terrain;
    const end = pathTo(world, from, clicked.tx, clicked.ty, terrain === CELL.grass).at(-1);
    assert.ok(end);
    const dx = Math.floor(end.x / TILE) - clicked.tx;
    const dy = Math.floor(end.y / TILE) - clicked.ty;
    assert.equal(Math.abs(dx) + Math.abs(dy), 1);
  }
});
