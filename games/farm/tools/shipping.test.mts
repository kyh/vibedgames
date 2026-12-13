import assert from "node:assert/strict";
import { test } from "node:test";
import island from "../public/assets/map.json" with { type: "json" };
import { isSellable, sellValue } from "../src/data/items.ts";
import { Inventory } from "../src/systems/inventory.ts";
import { generateFarm } from "../src/world/mapgen.ts";
import { parseWorldMap } from "../src/world/worldmap.ts";

test("the five visible crates target one bin without taking over the surrounding grass", () => {
  const { world } = generateFarm(1, parseWorldMap(island));
  const bin = world.objectAt(8, 9);
  assert.equal(bin?.type, "bin");

  for (let x = 5; x <= 9; x += 1) {
    for (let y = 8; y <= 11; y += 1) {
      const crate = (y === 9 && x >= 6 && x <= 8) || (y === 10 && x >= 6 && x <= 7);
      assert.equal(world.objectAt(x, y) === bin, crate, `tile ${x},${y}`);
    }
  }
});

test("a shipment previews goods from both bags without spending them", () => {
  const inv = Inventory.fresh();
  assert.equal(inv.saleQuote().total, 0);
  const fish = { fish: "carp", kind: "fish" } as const;
  const wood = { kind: "resource", res: "wood" } as const;
  inv.add(fish, 3);
  inv.pack[0] = { item: wood, qty: 8 };
  const quote = inv.saleQuote();
  assert.equal(quote.total, 3 * sellValue(fish) + 8 * sellValue(wood));
  assert.equal(quote.groups.get("fish")?.count, 3);
  assert.equal(quote.groups.get("resource")?.count, 8);
  assert.equal(inv.count(isSellable), 11);
  inv.add(wood);
  assert.notEqual(inv.saleQuote().contents, quote.contents);
  assert.equal(inv.saleQuote().total, inv.sellAll());
  assert.equal(inv.count(isSellable), 0);
  assert.equal(
    inv.count((item) => item.kind === "seed"),
    15,
  );
});

test("checking crops sells those stacks only, preserving materials, fish and gifts", () => {
  const inv = Inventory.fresh();
  const crop = { crop: "parsnip", kind: "produce" } as const;
  const fish = { fish: "carp", kind: "fish" } as const;
  const wood = { kind: "resource", res: "wood" } as const;
  const egg = { kind: "animal_product", product: "egg" } as const;
  const mushroom = { forage: "mushroom_red", kind: "forage" } as const;
  inv.add(crop, 2);
  inv.add(wood, 4);
  inv.add(fish, 3);
  inv.add(egg);
  inv.add(mushroom);
  inv.pack[1] = { item: crop, qty: 6 };
  const before = inv.saleQuote();
  assert.equal(inv.saleQuote(new Set()).total, 0);
  assert.equal(inv.sellAll(new Set()), 0);
  assert.equal(inv.saleQuote().contents, before.contents);
  const crops = inv.saleQuote(new Set(["produce"]));
  assert.equal(crops.total, 8 * sellValue(crop));
  assert.equal(inv.sellAll(new Set(["produce"])), crops.total);
  assert.equal(inv.saleQuote().total, before.total - crops.total);
  assert.equal(inv.saleQuote().groups.get("fish")?.count, 3);
  assert.equal(inv.saleQuote().groups.get("resource")?.count, 4);
  assert.equal(inv.saleQuote().groups.get("animal_product")?.count, 1);
  assert.equal(inv.saleQuote().groups.get("forage")?.count, 1);
  assert.equal(
    inv.sellAll(new Set(["fish", "animal_product"])),
    3 * sellValue(fish) + sellValue(egg),
  );
  assert.equal(inv.sellAll(new Set(["seed", "tool"])), 0);
  assert.equal(
    inv.count((item) => item.kind === "seed"),
    15,
  );
  assert.equal(
    inv.count((item) => item.kind === "tool"),
    6,
  );
});

test("ship specific produce across both bags and leave one egg and every carrot", () => {
  const inv = Inventory.fresh();
  const parsnip = { crop: "parsnip", kind: "produce" } as const;
  const carrot = { crop: "carrot", kind: "produce" } as const;
  const egg = { kind: "animal_product", product: "egg" } as const;
  inv.add(parsnip, 4);
  inv.add(carrot, 6);
  inv.add(egg, 8);
  inv.pack[0] = { item: parsnip, qty: 3 };
  const { lines } = inv.saleQuote();
  assert.deepEqual(
    lines.map((line) => line.qty),
    [7, 6, 8],
  );

  const total = inv.sellItems([
    { item: parsnip, qty: 7 },
    { item: egg, qty: 7 },
  ]);

  assert.equal(total, 7 * (sellValue(parsnip) + sellValue(egg)));
  assert.deepEqual(inv.saleQuote().lines, [
    { item: carrot, qty: 6 },
    { item: egg, qty: 1 },
  ]);
});

test("a stale, duplicate or invalid order leaves the entire inventory intact", () => {
  const inv = Inventory.fresh();
  const fish = { fish: "carp", kind: "fish" } as const;
  const egg = { kind: "animal_product", product: "egg" } as const;
  inv.add(fish, 5);
  inv.add(egg, 1);
  const before = structuredClone(inv.toJSON());
  const line = { item: fish, qty: 2 };

  for (const qty of [2, -1, 0.5, Number.NaN]) {
    assert.equal(inv.sellItems([line, { item: egg, qty }]), 0);
  }

  assert.equal(inv.sellItems([line, line]), 0);
  assert.equal(inv.sellItems([line, { item: { crop: "parsnip", kind: "seed" }, qty: 1 }]), 0);
  assert.deepEqual(inv.toJSON(), before);
});
