import assert from "node:assert/strict";
import { test } from "node:test";
import island from "../public/assets/map.json" with { type: "json" };
import { TILE, FARM_SEED } from "../src/config.ts";
import { pathTo } from "../src/systems/pathfind.ts";
import { walk, canStand } from "../src/systems/footing.ts";
import { generateFarm } from "../src/world/mapgen.ts";
import { parseWorldMap } from "../src/world/worldmap.ts";
import { LANDMARKS } from "../src/world/landmarks.ts";
import { REGION_NAMES, regionAt } from "../src/world/regions.ts";

test("the guide offers a stop in every discoverable region", () => {
  assert.deepEqual(new Set(LANDMARKS.map(({ x, y }) => regionAt(x, y))), new Set(REGION_NAMES));
});

test("every marked route can be walked with the farmer's full footprint", () => {
  const { world } = generateFarm(FARM_SEED, parseWorldMap(island));

  for (const start of LANDMARKS) {
    for (const end of LANDMARKS) {
      if (start === end) {
        continue;
      }

      const path = pathTo(world, { tx: start.x, ty: start.y }, end.x, end.y);
      const feet = { x: start.x * TILE + 8, y: start.y * TILE + 12 };

      for (const goal of path) {
        const dx = goal.x - feet.x;
        const dy = goal.y - feet.y;
        walk(world, feet, dx, dy);
        assert.ok(canStand(world, feet.x, feet.y));
        assert.ok(
          Math.hypot(feet.x - goal.x, feet.y - goal.y) < 0.001,
          `${start.name} to ${end.name}`,
        );
      }

      assert.equal(Math.floor(feet.x / TILE), end.x);
      assert.equal(Math.floor(feet.y / TILE), end.y);
    }
  }
});
