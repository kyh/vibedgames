import assert from "node:assert/strict";
import { test } from "node:test";
import { Inventory } from "./inventory.ts";
import { BAKES, available, bake, millCounter } from "./mill.ts";

const [loaf, roast, cake] = BAKES;
const farmer = () => ({ energy: 80, gold: 10, inv: Inventory.fresh(), work: { goldEarned: 0 } });

test("Only the storefront responds", () => {
  assert.ok(millCounter(72, 46));
  assert.ok(millCounter(73, 46));
  assert.ok(!millCounter(73, 47));
  assert.ok(!millCounter(74, 46));
});

test("Reviewing and rejecting an order leaves inventory and money unchanged", () => {
  const f = farmer();
  const [carrot, egg] = cake.ingredients;
  f.inv.add(carrot);
  assert.match(bake(f, cake, "sell", true, false) ?? "", /egg/u);
  assert.equal(available(f, carrot), 1);
  f.inv.pack[0] = { item: egg, qty: 1 };
  assert.match(bake(f, cake, "sell", false, false) ?? "", /Willow/u);
  assert.match(bake(f, cake, "sell", true, true) ?? "", /sync/u);
  assert.equal(available(f, carrot), 1);
  assert.equal(available(f, egg), 1);
  assert.equal(f.gold, 10);
  assert.equal(bake(f, cake, "sell", true, false), null);
  assert.equal(f.gold, 105);
  assert.equal(f.work.goldEarned, 95);
  assert.equal(available(f, carrot), 0);
  assert.equal(available(f, egg), 0);
  assert.ok(Boolean(bake(f, cake, "sell", true, false)));
  assert.equal(f.gold, 105);
});

test("Baking uses harvested crops only and never spends food when full", () => {
  const f = farmer();
  f.inv.add({ crop: "wheat", kind: "seed" });
  assert.ok(Boolean(bake(f, loaf, "eat", false, false)));
  f.inv.add(loaf.ingredients[0]);
  f.inv.add(roast.ingredients[0], 2);
  assert.equal(bake(f, loaf, "eat", false, false), null);
  assert.equal(f.energy, 98);
  assert.equal(bake(f, roast, "eat", false, false), null);
  assert.equal(f.energy, 100);
  assert.ok(Boolean(bake(f, roast, "eat", false, false)));
  assert.equal(available(f, roast.ingredients[0]), 1);
  assert.equal(f.gold, 10);
});
