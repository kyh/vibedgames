import assert from "node:assert/strict";
import { test } from "node:test";
import island from "../public/assets/map.json" with { type: "json" };
import { FARM_SEED, TILE } from "../src/config.ts";
import { canStand, walk } from "../src/systems/footing.ts";
import { pathTo } from "../src/systems/pathfind.ts";
import { generateFarm, SPAWN } from "../src/world/mapgen.ts";
import { CELL, parseWorldMap } from "../src/world/worldmap.ts";

const { world } = generateFarm(FARM_SEED, parseWorldMap(island));

test("both four-by-six mill beds can be planted and the fishing pier reaches water", () => {
  for (const x0 of [71, 77]) {
    for (let x = x0; x < x0 + 4; x += 1) {
      for (let y = 51; y < 57; y += 1) {
        assert.ok(world.canTill(x, y), `blocked planting bed at ${x},${y}`);
      }
    }
  }

  for (const y of [49, 58]) {
    for (const x of [72, 73, 74, 77, 78, 79]) {
      assert.ok(world.isSolidTile(x, y), `missing fence at ${x},${y}`);
    }

    assert.equal(world.isSolidTile(75, y), false);
    assert.equal(world.isSolidTile(76, y), false);
  }

  assert.equal(world.cellKind(92, 54), CELL.water);
  assert.ok(world.isSolidTile(92, 54));
});

test("the farmer's boots fit through each mill crossing, the garden gate and the jetty", () => {
  const feet = { x: SPAWN.tx * TILE + 8, y: SPAWN.ty * TILE + 12 };

  for (const [tx, ty] of [
    [70, 40],
    [75, 54],
    [91, 54],
    [110, 55],
    [97, 40],
    [78, 65],
    [65, 60],
  ] as const) {
    const from = { tx: Math.floor(feet.x / TILE), ty: Math.floor(feet.y / TILE) };

    for (const point of pathTo(world, from, tx, ty)) {
      walk(world, feet, point.x - feet.x, point.y - feet.y);
      assert.ok(canStand(world, feet.x, feet.y));
      assert.ok(Math.hypot(point.x - feet.x, point.y - feet.y) < 0.01);
    }

    assert.equal(Math.floor(feet.x / TILE), tx);
    assert.equal(Math.floor(feet.y / TILE), ty);
  }
});
