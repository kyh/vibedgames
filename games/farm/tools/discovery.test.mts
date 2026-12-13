import assert from "node:assert/strict";
import { test } from "node:test";
import { FARM_SEED } from "../src/config";
import { Inventory } from "../src/systems/inventory";
import { loadSave, restoreRegions, writeSave } from "../src/systems/save";
import type { SaveData } from "../src/systems/save";
import { store } from "../src/systems/store";
import { HOME_REGION, REGION_NAMES, regionAt } from "../src/world/regions";
import { World } from "../src/world/world";

test("every bridge leads to a named destination, with home on the return trip", () => {
  const names = [
    regionAt(31, 16),
    regionAt(115, 16),
    regionAt(75, 54),
    regionAt(135, 43),
    regionAt(22, 55),
    regionAt(27, 68),
  ];
  assert.deepEqual(names, REGION_NAMES);
  assert.equal(regionAt(27, 67), "Copper Quarry");
  assert.equal(regionAt(44, 42), HOME_REGION);
  assert.equal(regionAt(109, 39), "Shell Cove");
  assert.equal(regionAt(108, 39), "Windmill Fields");
});

test("region discovery survives saving, without leaking into a fresh or older farm", () => {
  let raw: string | null = null;
  Object.assign(globalThis, {
    localStorage: {
      getItem: () => raw,
      setItem: (_key: string, value: string) => {
        raw = value;
      },
    },
  });
  const save: SaveData = {
    canCharge: 10,
    day: 1,
    energy: 80,
    gold: 300,
    hp: 100,
    inv: Inventory.fresh().toJSON(),
    player: { x: 504, y: 268 },
    seed: FARM_SEED,
    skills: store.skills.toJSON(),
    timeMin: 360,
    v: 5,
    world: new World().toJSON(),
  };
  const found = restoreRegions();
  found.add(regionAt(115, 16));
  found.add(regionAt(115, 16));
  assert.equal(writeSave({ ...save, discoveredRegions: [...found] }).kind, "success");
  const resumed = restoreRegions(loadSave()?.discoveredRegions);
  assert.deepEqual([...resumed], [HOME_REGION, "Pine Lake"]);
  resumed.add("Shell Cove");
  assert.deepEqual(restoreRegions(loadSave()?.discoveredRegions), found);
  assert.deepEqual([...restoreRegions()], [HOME_REGION]);
  writeSave(save);
  assert.deepEqual([...restoreRegions(loadSave()?.discoveredRegions)], [HOME_REGION]);
  // A truncated world or an unrecognized crop must not enable Continue.
  for (const bad of [
    { resourceHp: null },
    { resourceHp: { "tree:10:20": -1 } },
    { crops: [[5, { crop: "missing", daysGrown: 1 }]] },
    { watered: [1] },
    { width: 86 },
  ]) {
    raw = JSON.stringify({ ...save, world: { ...save.world, ...bad } });
    assert.equal(loadSave(), null);
  }
  assert.deepEqual([...restoreRegions("Shell Cove")], [HOME_REGION]);
  assert.deepEqual(
    [...restoreRegions(["Shell Cove", 1, null, "bad", "Shell Cove"])],
    [HOME_REGION, "Shell Cove"],
  );
});
