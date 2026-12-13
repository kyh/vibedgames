import assert from "node:assert/strict";
import { test } from "node:test";
import { TrailSeason } from "../src/systems/trail-season";

test("Fishing stamps require local catches and live proximity, persist and reset across seasons", () => {
  const spring = new TrailSeason();
  spring.add(1, "pine");
  spring.add(2, "cape");
  assert.equal(spring.sign("pine", 2, 700, true), false);
  spring.add(2, "pine");
  const resumed = new TrailSeason(structuredClone(spring.page(2)));
  assert.equal(resumed.sign("pine", 3, 700, false), false);
  assert.equal(resumed.sign("pine", 3, 700, true), true);
  assert.equal(resumed.sign("pine", 3, 700, true), false);
  const summer = resumed.progress("pine", 29, 700, true);
  assert.equal(summer.target, 1);
  assert.equal(summer.count, 0);
  assert.ok(!summer.signed);
});
test("Garden visit requires dusk, and winter pantry counts harvests", () => {
  const book = new TrailSeason();
  assert.equal(book.sign("garden", 1, 900, true), false);
  assert.equal(book.sign("garden", 1, 1080, true), true);
  assert.equal(book.sign("garden", 85, 960, true), true);
  book.add(85, "mill");
  assert.equal(book.sign("mill", 85, 960, true), false);
  book.add(86, "mill");
  assert.equal(book.sign("mill", 86, 960, true), true);
  assert.equal(book.sign("mill", 113, 960, true), false);
});

test("Each summer task checks the actual activity, including distinct fish and safe mine depth", () => {
  const book = new TrailSeason();
  book.shipment(29, 999);
  for (const day of [29, 29, 30]) {
    book.pet(day);
  }
  assert.equal(book.sign("porch", 30, 600, true), false);
  book.pet(31);
  book.fishing(31, 600, "lake", "carp");
  assert.equal(book.sign("pine", 31, 600, true), false);
  book.fishing(31, 1210, "lake", "carp");
  for (const fish of ["carp", "carp", "tuna"] as const) {
    book.fishing(31, 1210, "cove", fish);
  }
  assert.equal(book.sign("cape", 31, 1210, true), false);
  book.fishing(31, 1210, "cove", "sardine");
  book.harvest(31, "kale");
  assert.equal(book.sign("mill", 31, 1210, true), false);
  book.harvest(31, "wheat");
  book.outing(31, { deepest: 3, defeated: 0, gathered: 0 });
  book.add(31, "garden", 3);
  for (const id of ["porch", "garden", "mill", "cape", "pine", "forge"]) {
    assert.ok(book.sign(id, 31, 1210, true));
  }
  const reloaded = new TrailSeason(structuredClone(book.page(31)));
  assert.deepEqual(reloaded.page(57).ribbons, ["summer"]);
  assert.deepEqual(reloaded.page(57).claimed, []);
});
