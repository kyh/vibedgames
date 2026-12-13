import assert from "node:assert/strict";
import { test } from "node:test";
import { Inventory } from "../src/systems/inventory.ts";
import { hintFor } from "../src/ui/action-hints.ts";
import type { HintContext } from "../src/ui/action-hints.ts";
import { World, tileIdx } from "../src/world/world.ts";
import { CELL } from "../src/world/worldmap.ts";

const plot: () => HintContext = () => {
  const world = new World();
  world.kind.fill(CELL.grass);
  world.tilled[tileIdx(4, 4)] = 1;

  return {
    amHost: true,
    canCharge: 3,
    day: 1,
    energy: 50,
    hasPickaxe: true,
    item: { kind: "tool", tool: "can" },
    tx: 4,
    ty: 4,
    world,
  };
};

test("watered crops report sleep and remaining growth even with an empty can", () => {
  const c = plot();
  const key = tileIdx(c.tx, c.ty);
  c.world.crops.set(key, { crop: "parsnip", daysGrown: 0 });
  assert.match(hintFor(c) ?? "", /Water parsnip · 4 days to harvest/u);
  c.world.watered[key] = 1;
  c.canCharge = 0;
  c.energy = 0;
  assert.match(hintFor(c) ?? "", /Watered · Sleep to grow · 4 days left/u);
  assert.match(hintFor({ ...c, amHost: false }) ?? "", /Host/u);
  c.world.crops.set(key, { crop: "parsnip", daysGrown: 3 });
  assert.match(hintFor(c) ?? "", /harvest tomorrow/u);
  c.world.growOvernight("spring", true);
  assert.match(hintFor(c) ?? "", /Harvest the ripe parsnip/u);
});

test("empty wet plots invite planting and out-of-season growth never promises a harvest", () => {
  const c = plot();
  const key = tileIdx(c.tx, c.ty);
  c.world.watered[key] = 1;
  assert.match(hintFor(c) ?? "", /Plant seeds/u);
  c.world.crops.set(key, { crop: "parsnip", daysGrown: 3 });
  c.day = 28;
  assert.match(hintFor(c) ?? "", /wilt/u);
  c.world.crops.set(key, { crop: "kale", daysGrown: 4 });
  assert.match(hintFor(c) ?? "", /harvest tomorrow/u);
});

test("day-one guidance follows hotbar moves, the backpack and the active device", () => {
  const c = plot();
  const idx = tileIdx(c.tx, c.ty);
  const inventory = Inventory.fresh();
  c.guide = { device: "keys", inventory };
  c.item = inventory.selectedItem();
  c.world.tilled[idx] = 0;
  assert.match(hintFor(c) ?? "", /E\/Space · Till highlighted tile/u);
  c.world.tilled[idx] = 1;
  assert.equal(hintFor(c), "7 · Parsnip seeds");
  inventory.swap(6, 9);
  assert.equal(hintFor(c), "0 · Parsnip seeds");
  inventory.swap(9, 12);
  assert.equal(hintFor(c), "I · Move Parsnip seeds to hotbar");
  inventory.swap(12, 6);
  inventory.select(6);
  c.item = inventory.selectedItem();
  assert.equal(hintFor(c), "E/Space · Plant Parsnip");
  c.world.crops.set(idx, { crop: "parsnip", daysGrown: 0 });
  assert.equal(hintFor(c), "2 · Watering Can");
  c.guide.device = "touch";
  assert.equal(hintFor(c), "Tap · Watering Can");
  inventory.select(1);
  c.item = inventory.selectedItem();
  assert.equal(hintFor(c), "Tap tile · Water Parsnip");
  c.world.watered[idx] = 1;
  assert.equal(hintFor(c), "Tap Requests · Light the porch");
  c.guide.device = "pad";
  assert.equal(hintFor(c), "X · Light the porch");
});
