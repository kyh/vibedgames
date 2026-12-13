import assert from "node:assert/strict";
import { test } from "node:test";
import island from "../public/assets/map.json" with { type: "json" };
import { MAP_H, MAP_W, FARM_SEED } from "../src/config.ts";
import { flood } from "../src/systems/pathfind.ts";
import { generateFarm, SPAWN } from "../src/world/mapgen.ts";
import { tileIdx } from "../src/world/world.ts";
import { CELL, parseWorldMap } from "../src/world/worldmap.ts";

const map = parseWorldMap(island);

test("the expanded map keeps every painted layer aligned", () => {
  assert.equal(map.w, MAP_W);
  assert.equal(map.h, MAP_H);

  for (const layer of map.tileLayers) {
    assert.equal(layer.grid.length, map.w * map.h, layer.name);
  }

  assert.deepEqual(parseWorldMap(island), map);
});

test("the farmhouse door blocks movement and can be used from the front step", () => {
  const { world } = generateFarm(FARM_SEED, map);
  const { tx, ty } = SPAWN;
  assert.ok(world.isSolidTile(tx, ty - 1));
  assert.equal(world.objectAt(tx, ty - 1)?.type, "house");
  assert.ok(!world.isSolidTile(tx, ty));
  assert.ok(!world.canTill(tx, ty));
  assert.ok(world.canTill(tx, ty + 1));
});

test("trim never grants passage through a wall or over water", () => {
  const { world } = generateFarm(FARM_SEED, map);

  for (const [x, y] of [
    [71, 28],
    [26, 37],
    [6, 9],
    [30, 18],
    [12, 18],
    [66, 39],
    [11, 21],
    [115, 20],
    [108, 54],
    [145, 70],
    [139, 76],
  ] as const) {
    assert.ok(world.isSolidTile(x, y), `unexpected opening at ${x},${y}`);
  }

  assert.equal(world.cellKind(115, 20), CELL.water);
  assert.equal(world.cellKind(139, 76), CELL.void);
  assert.equal(world.cellKind(MAP_W, 42), CELL.void);
});

test("all new walkable cells and both routes to the quarry are connected before clearing", () => {
  for (const seed of [FARM_SEED, 1, 7, 21, 56, 99]) {
    const { world } = generateFarm(seed, map);
    const { dist } = flood(world, tileIdx(SPAWN.tx, SPAWN.ty));

    for (const [x, y] of [
      [6, 8],
      [56, 29],
      [44, 42],
      [62, 10],
      [58, 13],
      [11, 22],
      [61, 37],
      [26, 45],
      [48, 42],
      [115, 16],
      [97, 40],
      [70, 40],
      [65, 60],
      [110, 55],
      [145, 71],
      [135, 43],
      [22, 55],
      [27, 68],
      [48, 68],
      [127, 67],
      [75, 54],
    ] as const) {
      assert.ok((dist[tileIdx(x, y)] ?? -1) >= 0, `seed ${seed} lost route to ${x},${y}`);
    }

    for (let y = 0; y < map.h; y += 1) {
      for (let x = 0; x < map.w; x += 1) {
        if (x < island.w && y < island.h && !(x >= 69 && y >= 39)) {
          continue;
        }

        if (!world.isSolidTile(x, y)) {
          assert.ok((dist[tileIdx(x, y)] ?? -1) >= 0, `isolated ground at ${x},${y}`);
        }
      }
    }
  }
});
