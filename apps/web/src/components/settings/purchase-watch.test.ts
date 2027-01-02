import assert from "node:assert/strict";
import { test } from "node:test";

import { purchaseWatch } from "./purchase-watch.ts";

const SINCE = Date.parse("2027-01-01T12:00:00Z");

const entry = (kind: string, secondsLater: number) => ({
  created_at: new Date(SINCE + secondsLater * 1000),
  kind,
});

test("waits for a payment until it lands or a minute is up", () => {
  const spent = [entry("generation", 1), entry("purchase", -600)];

  assert.equal(purchaseWatch({ entries: spent, now: SINCE, since: null }), "none");
  assert.equal(purchaseWatch({ entries: undefined, now: 0, since: SINCE }), "waiting");
  assert.equal(purchaseWatch({ entries: spent, now: SINCE + 1000, since: SINCE }), "waiting");
  assert.equal(purchaseWatch({ entries: spent, now: SINCE + 60_000, since: SINCE }), "late");
});

test("counts one that landed while the person was on their way back", () => {
  const entries = [entry("purchase", -5)];

  assert.equal(purchaseWatch({ entries, now: SINCE + 90_000, since: SINCE }), "landed");
});
