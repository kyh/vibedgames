import assert from "node:assert/strict";
import { test } from "node:test";
import { START_GOLD } from "../src/config";
import { ANIMALS } from "../src/data/animals";
import { DAYS_PER_SEASON, SEASONS, seasonOfDay } from "../src/data/calendar";
import { CROPS, isMature } from "../src/data/crops";
import type { CropId } from "../src/data/crops";
import { rollFish } from "../src/data/fish";
import { NPC_IDS } from "../src/data/npcs";
import { SKETCH_STOPS, collectSketch } from "../src/render/garden-trail";
import { Inventory } from "../src/systems/inventory";
import { TrailSeason } from "../src/systems/trail-season";
import { World } from "../src/world/world";

const planting = {
  fall: ["pumpkin"],
  spring: ["parsnip"],
  summer: ["wheat"],
  winter: ["kale", "carrot"],
} satisfies Record<string, CropId[]>;

// Minimum yields only, no rain, bonuses or outside income. Harvest and sell
// five crops each season from a single planting. Pay for every seed after
// the starter parsnips, and buy a chicken before its first summer visit.
test("two years of crops fund every replant and meet the actual mill and shipping goals", () => {
  const inv = Inventory.fresh();
  const soil = new World();
  const book = new TrailSeason();
  let gold = START_GOLD - ANIMALS.chicken.price;
  let start = gold;
  for (let day = 1; day <= 2 * SEASONS.length * DAYS_PER_SEASON; day += 1) {
    const season = seasonOfDay(day);
    const date = (day - 1) % DAYS_PER_SEASON;
    if (date === 0) {
      start = gold;
      const beds = planting[season];
      for (let i = 0; i < 5; i += 1) {
        const crop = beds[i % beds.length];
        assert.ok(CROPS[crop].seasons.includes(season));
        const seed = { crop, kind: "seed" } as const;
        if (!inv.remove(seed)) {
          gold -= CROPS[crop].seedPrice;
          assert.ok(gold >= 0, `cannot plant ${crop} on day ${day}`);
          assert.equal(inv.add(seed), 0);
          assert.ok(inv.remove(seed));
        }
        soil.tilled[i] = 1;
        soil.crops.set(i, { crop, daysGrown: 0 });
      }
    }
    for (const [i, state] of soil.crops) {
      const def = CROPS[state.crop];
      if (!isMature(def, state.daysGrown)) {
        soil.watered[i] = 1;
        continue;
      }
      soil.crops.delete(i);
      book.harvest(day, state.crop);
      assert.equal(inv.add({ crop: state.crop, kind: "produce" }, def.yield[0]), 0);
    }
    if (date === DAYS_PER_SEASON - 1) {
      assert.equal(
        inv.count((item) => item.kind === "produce"),
        5,
      );
      const total = inv.sellAll();
      gold += total;
      assert.ok(gold > start);
      book.shipment(day, total);
      assert.ok(book.sign("mill", day, 720, true));
      if (season === "winter" || season === "spring") {
        assert.ok(book.sign("porch", day, 720, true));
      }
    }
    soil.growOvernight(seasonOfDay(day + 1), false);
  }
});

test("every seasonal project can be signed, with four permanent ribbons after two years", () => {
  let book = new TrailSeason();
  for (let first = 1; first <= DAYS_PER_SEASON * SEASONS.length * 2; first += DAYS_PER_SEASON) {
    const day = first + 10;
    const season = seasonOfDay(day);
    assert.deepEqual(book.page(first).claimed, []);
    book.shipment(first, 250);
    for (const date of [first, first + 1, first + 2]) {
      book.pet(date);
    }
    for (const id of NPC_IDS) {
      book.present(day, id);
    }
    for (const crop of planting[season]) {
      book.harvest(day, crop);
    }
    book.outing(day, { deepest: 6, defeated: 3, gathered: 4 });
    if (season === "summer" || season === "fall") {
      const walk = { completedRequests: new Set(["garden"]), day, trailSeason: book };
      for (const stop of SKETCH_STOPS) {
        const { x, y } = stop[season];
        assert.ok(collectSketch(walk, stop, x + 0.5, y + 0.5));
      }
    }
    // Only use fish actually available to a beginner with this season's weights.
    for (const spot of ["lake", "cove"] as const) {
      for (let n = 0; n < 100; n += 1) {
        const fish = rollFish(season, 0, () => n / 100, spot);
        book.fishing(day, spot === "lake" ? 1260 : 480, spot, fish.id);
      }
    }
    for (const id of ["porch", "pine", "mill", "cape", "forge", "garden"]) {
      assert.ok(book.sign(id, day, 1260, true), `${id} day ${day}`);
      book = new TrailSeason(structuredClone(book.page(day)));
      assert.equal(book.sign(id, day, 1260, true), false);
    }
  }
  assert.deepEqual(book.page(225).ribbons, SEASONS);
});
