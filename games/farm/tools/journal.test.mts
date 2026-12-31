import type { JsonValue } from "@vibedgames/multiplayer";
import assert from "node:assert/strict";
import { test } from "node:test";
import { Collections } from "../src/systems/collections.ts";
import { Inventory } from "../src/systems/inventory.ts";
import { store } from "../src/systems/store.ts";
import { SEASONS, seasonOfDay } from "../src/data/calendar.ts";
import { World } from "../src/world/world.ts";
import { CROPS } from "../src/data/crops.ts";
import { FISH } from "../src/data/fish.ts";
import { loadSave, writeSave } from "../src/systems/save.ts";
import type { SaveData } from "../src/systems/save.ts";

test("season pages list every eligible crop and fish, including cold-hardy winter vegetables", () => {
  const journal = Collections.empty();

  for (const season of SEASONS) {
    const page = journal.page(season);
    const crops = Object.values(CROPS).filter((c) => c.seasons.includes(season));

    const fish = Object.values(FISH).filter(
      (f) => f.seasons === "all" || f.seasons.includes(season),
    );

    assert.equal(page.total, crops.length + fish.length);
    assert.equal(page.discovered, 0);
    assert.equal(page.complete, false);
    assert.deepEqual(
      new Set(page.entries.map((e) => e.name)),
      new Set([...crops, ...fish].map((d) => d.name)),
    );
  }

  const winter = journal.page("winter");
  assert.equal(winter.total, 7);
  assert.deepEqual(
    winter.entries.filter((e) => e.item.kind === "produce").map((e) => e.name),
    ["Carrot", "Kale"],
  );
});

test("only an accepted, in-season quantity records a discovery", () => {
  const journal = Collections.empty();
  const inv = Inventory.fresh();
  inv.add({ crop: "carrot", kind: "produce" }, 2);
  assert.equal(journal.page("spring").discovered, 0);
  const full = { item: { kind: "resource", res: "stone" } as const, qty: 99 };
  inv.slots = inv.slots.map(() => ({ ...full }));
  inv.pack = inv.pack.map(() => ({ ...full }));
  assert.equal(inv.add({ crop: "potato", kind: "produce" }, 5), 5);
  assert.equal(journal.recordHarvest("potato", "spring", 0), null);
  inv.pack[0] = { item: { crop: "potato", kind: "produce" }, qty: 97 };
  const leftover = inv.add({ crop: "potato", kind: "produce" }, 5);
  assert.equal(leftover, 3);
  assert.equal(journal.recordHarvest("potato", "spring", 5 - leftover)?.name, "Potato");

  for (const qty of [-1, 0, 0.5, Number.NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(journal.recordCatch("carp", "spring", qty), null);
  }

  assert.equal(journal.recordHarvest("potato", "winter", 1), null);
  assert.equal(journal.recordCatch("trout", "winter", 1), null);
  assert.equal(journal.page("spring").discovered, 1);
});

test("each entry and each season completion fires once, across years", () => {
  const journal = Collections.empty();
  let completions = 0;

  for (const entry of journal.page("winter").entries) {
    const { item } = entry;

    const discover = () =>
      item.kind === "fish"
        ? journal.recordCatch(item.fish, "winter", 1)
        : journal.recordHarvest(item.crop, "winter", 1);

    const discovery = discover();
    assert.ok(discovery);
    completions += Number(discovery.completedSeason);
    assert.equal(discover(), null);
  }

  assert.equal(completions, 1);
  assert.equal(Collections.fromJSON(journal.toJSON()).page("winter").complete, true);
  assert.equal(seasonOfDay(113), "spring");
  journal.recordHarvest("carrot", seasonOfDay(1), 1);
  assert.equal(journal.recordHarvest("carrot", seasonOfDay(113), 1), null);
  assert.ok(journal.recordHarvest("carrot", "fall", 1));
});

test("fromJSON drops malformed, duplicate and out-of-season entries", () => {
  const malformed: (JsonValue | undefined)[] = [
    undefined,
    null,
    [],
    "bad",
    { discoveries: [], v: 2 },
    { v: 1 },
  ];

  for (const raw of malformed) {
    assert.equal(Collections.fromJSON(raw).toJSON().discoveries.length, 0);
  }

  const good = { item: { fish: "trout", kind: "fish" }, season: "summer" };

  const journal = Collections.fromJSON({
    discoveries: [
      good,
      good,
      null,
      1,
      { item: { crop: "pumpkin", kind: "produce" }, season: "winter" },
      { item: { fish: "carp", kind: "fish" }, season: "other" },
      { item: { crop: "carrot", kind: "seed" }, season: "spring" },
      { item: { fish: "__proto__", kind: "fish" }, season: "spring" },
    ],
    v: 1,
  });

  assert.deepEqual(journal.toJSON().discoveries, [good]);
  assert.equal(journal.recordCatch("trout", "summer", 1), null);
  store.collections = journal;
  store.initNew();
  assert.equal(store.collections.toJSON().discoveries.length, 0);
});

const fillStorage = () => {
  for (const size of [256 * 1024, 16 * 1024, 1024, 64, 1]) {
    const chunk = "x".repeat(size);

    for (let i = 0; i < 1_000_000; i += 1) {
      try {
        localStorage.setItem(`filler-${size}-${i}`, chunk);
      } catch {
        break;
      }
    }
  }
};

test("save outcome reports storage failures; a v3 save without a journal still loads", () => {
  localStorage.clear();

  const save: SaveData = {
    canCharge: 4,
    day: 28,
    energy: 17,
    gold: 81,
    hp: 7,
    inv: Inventory.fresh().toJSON(),
    player: { x: 128, y: 144 },
    seed: 123,
    skills: store.skills.toJSON(),
    timeMin: 830,
    v: 3,
    world: {
      crops: [],
      nextId: 1,
      objects: [],
      tilled: [...new Uint8Array(86 * 48)],
      watered: [...new Uint8Array(86 * 48)],
    },
  };

  assert.deepEqual(writeSave(save), { kind: "success" });
  const loaded = loadSave();
  assert.equal(loaded?.gold, 81);
  assert.equal(Collections.fromJSON(loaded?.collections).page("spring").discovered, 0);
  fillStorage();

  const bigger: SaveData = {
    ...save,
    gold: 900,
    world: { ...save.world, tilled: Array.from({ length: 65_536 }, (_, i) => i) },
  };

  assert.deepEqual(writeSave(bigger), { kind: "failure" });
  assert.equal(loadSave()?.gold, 81);
  localStorage.clear();
  localStorage.setItem("farm-rpg-save-v1", JSON.stringify({ ...save, day: "invalid" }));
  assert.equal(loadSave(), null);
  localStorage.clear();
});

test("Carrot survives the first frost and winter kale grows only on watered days through spring", () => {
  const farm = new World();
  farm.crops.set(0, { crop: "carrot", daysGrown: 2 });
  farm.crops.set(1, { crop: "pumpkin", daysGrown: 5 });
  farm.watered.fill(1, 0, 2);
  farm.growOvernight(seasonOfDay(85), false);
  assert.equal(farm.crops.get(0)?.daysGrown, CROPS.carrot.growthDays);
  assert.equal(farm.crops.has(1), false);
  farm.crops.set(2, { crop: "kale", daysGrown: 0 });
  farm.growOvernight(seasonOfDay(108), false);
  assert.equal(farm.crops.get(2)?.daysGrown, 0);

  for (let day = 109; day <= 113; day += 1) {
    farm.watered[2] = 1;
    farm.growOvernight(seasonOfDay(day), false);
  }

  assert.equal(farm.crops.get(2)?.daysGrown, CROPS.kale.growthDays);
});
