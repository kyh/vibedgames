import assert from "node:assert/strict";
import { test } from "node:test";
import { bestBlitz, dailyBlitz, recordBlitz } from "../src/blitz.ts";
import { roster } from "../src/rift/roster.ts";

const pick = (date: string) => dailyBlitz(roster, [2, 5, 8], new Date(date));

test("Daily Blitz changes opponents at midnight UTC and rotates through distinct pairs", () => {
  const first = pick("2027-01-01T00:00:00Z");
  assert.deepEqual(first, pick("2027-01-02T01:59:59+02:00"));
  const next = pick("2027-01-02T00:00:00Z");
  assert.notEqual(next.fighter, first.fighter);
  assert.notEqual(next.stage, first.stage);
  const pairs = new Set<string>();

  for (let i = 0; i < 56; i += 1) {
    const { fighter, rival } = dailyBlitz(roster, [1], new Date(i * 86_400_000));
    assert.notEqual(fighter, rival);
    pairs.add(`${fighter}-${rival}`);
  }

  assert.equal(pairs.size, 56);
});

test("Blitz keeps the fastest win for each game and resets on a new day", () => {
  const day = "2027-01-01";
  const next = "2027-01-02";
  assert.equal(recordBlitz("a", day, 12), 12);
  assert.equal(recordBlitz("a", day, 14), 12);
  assert.equal(recordBlitz("a", day, 9), 9);
  assert.equal(bestBlitz("a", day), 9);
  assert.equal(bestBlitz("b", day), null);
  assert.equal(bestBlitz("a", next), null);
  assert.equal(recordBlitz("a", next, 17), 17);
});
