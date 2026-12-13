import assert from "node:assert/strict";
import { test } from "node:test";
import island from "../public/assets/map.json" with { type: "json" };
import { FARM_SEED } from "../src/config.ts";
import { Inventory } from "../src/systems/inventory.ts";
import {
  deliver,
  litAt,
  REQUESTS,
  requestStatus,
  restoreRequests,
} from "../src/systems/requests.ts";
import { pathTo } from "../src/systems/pathfind.ts";
import { generateFarm } from "../src/world/mapgen.ts";
import { parseWorldMap } from "../src/world/worldmap.ts";
import { tileIdx } from "../src/world/world.ts";

const start = () => ({
  completed: new Set<string>(),
  inv: Inventory.fresh(),
  tx: 31,
  ty: 16,
  world: generateFarm(FARM_SEED, parseWorldMap(island)).world,
});

test("The farmhouse faces a planting bed and has a direct field crossing", () => {
  const state = start();
  const { world } = state;
  assert.ok(world.canTill(31, 17));
  const path = pathTo(world, state, 10, 9);
  assert.ok(path.length > 0 && path.length <= 26);
  const porch = REQUESTS.find((r) => r.id === "porch");
  assert.ok(porch);
  const i = tileIdx(31, 17);
  world.crops.set(i, { crop: "parsnip", daysGrown: 0 });
  assert.equal(deliver(state, porch, null), 0);
  world.watered[i] = 1;
  assert.equal(deliver(state, porch, null), 50);
  assert.equal(deliver(state, porch, null), 0);
  assert.ok(litAt(restoreRequests([...state.completed]), 31, 16));
  assert.deepEqual([...restoreRequests(["unknown", "pine", "pine", "invalid"])], ["pine"]);
});

test("A changed offering or position invalidates delivery without spending a substitute", () => {
  const state = start();
  const quarry = REQUESTS.find((r) => r.id === "forge");
  assert.ok(quarry);
  const ore = { kind: "resource", res: "copper" } as const;
  const stone = { kind: "resource", res: "stone" } as const;
  state.inv.add(ore);
  assert.equal(requestStatus(state, quarry).kind, "travel");
  assert.equal(deliver(state, quarry, ore), 0);
  state.tx = quarry.place.x;
  state.ty = quarry.place.y;
  state.inv.add(stone);
  assert.equal(deliver(state, quarry, ore), 0);
  assert.ok(deliver(state, quarry, stone) > 50);
  assert.equal(deliver(state, quarry, ore), 0);
  assert.ok(state.inv.remove(ore));
  assert.equal(state.inv.remove(stone), false);
});

test("Completing the trail unlocks only valid stops, including the village shops", () => {
  const lit = restoreRequests(REQUESTS.map((r) => r.id));
  assert.ok(litAt(lit, 56, 29));
  assert.ok(litAt(lit, 62, 11));
  assert.ok(!litAt(lit, 0, 0));
  lit.delete("pine");
  assert.ok(!litAt(lit, 56, 29));
  assert.ok(!litAt(lit, 115, 16));
});

test("A confirmed harvest still counts after the crop leaves the field", () => {
  const porch = REQUESTS.find((r) => r.id === "porch");
  assert.ok(porch);
  assert.equal(deliver({ ...start(), tendedCrop: true }, porch, null), 50);
});
