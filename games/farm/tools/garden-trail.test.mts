import assert from "node:assert/strict";
import { test } from "node:test";
import island from "../public/assets/map.json" with { type: "json" };
import { FARM_SEED } from "../src/config.ts";
import { SKETCH_STOPS, collectSketch } from "../src/render/garden-trail.ts";
import { flood } from "../src/systems/pathfind.ts";
import { TrailSeason } from "../src/systems/trail-season.ts";
import { generateFarm } from "../src/world/mapgen.ts";
import { tileIdx } from "../src/world/world.ts";
import { parseWorldMap } from "../src/world/worldmap.ts";

test("the garden walk can be completed from the lantern without clearing any tiles", () => {
  const map = parseWorldMap(island);

  for (const seed of [FARM_SEED, 1, 7, 21, 56, 99]) {
    const { world } = generateFarm(seed, map);
    const { dist } = flood(world, tileIdx(27, 79));

    for (const { x, y } of SKETCH_STOPS.flatMap((stop) => [stop.summer, stop.fall])) {
      assert.ok((dist[tileIdx(x, y)] ?? -1) > 0, `unreachable ${x},${y} in ${seed}`);
    }
  }
});

test("only a lit garden in summer or fall offers a fresh walk, saved once per page", () => {
  const walk = { completedRequests: new Set<string>(), day: 29, trailSeason: new TrailSeason() };
  const [first] = SKETCH_STOPS;
  const west = () => collectSketch(walk, first, first.summer.x + 0.5, first.summer.y + 0.5);
  assert.equal(west(), false);
  walk.completedRequests.add("garden");
  assert.equal(collectSketch(walk, first, 27.5, 79.5), false);
  assert.equal(west(), true);
  walk.trailSeason = new TrailSeason(structuredClone(walk.trailSeason.page(29)));
  walk.day = 30;
  assert.equal(west(), false);

  for (const stop of SKETCH_STOPS.slice(1)) {
    assert.equal(collectSketch(walk, stop, stop.summer.x - 0.5, stop.summer.y + 0.5), true);
  }

  assert.equal(walk.trailSeason.page(30).counts.garden, 3);
  assert.ok(walk.trailSeason.sign("garden", 30, 600, true));
  walk.day = 57;

  for (const stop of SKETCH_STOPS) {
    assert.equal(collectSketch(walk, stop, stop.summer.x + 0.5, stop.summer.y + 0.5), false);
    assert.ok(collectSketch(walk, stop, stop.fall.x + 0.5, stop.fall.y + 0.5));
  }

  assert.equal(walk.trailSeason.page(57).counts.garden, 3);
  assert.ok(walk.trailSeason.sign("garden", 57, 600, true));

  for (const day of [85, 113]) {
    walk.day = day;
    assert.equal(west(), false);
    assert.ok(walk.trailSeason.sign("garden", day, 1200, true));
  }
});
