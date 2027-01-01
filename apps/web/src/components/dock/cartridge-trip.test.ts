import assert from "node:assert/strict";
import { test } from "node:test";

import type { Trip, TripEvent } from "./cartridge-trip.ts";
import { needsSlot, tripReducer } from "./cartridge-trip.ts";

const from: DOMRect = {
  bottom: 1,
  height: 1,
  left: 0,
  right: 1,
  toJSON: () => null,
  top: 0,
  width: 1,
  x: 0,
  y: 0,
};

const picked = { cartridge: { clip: null, from, slug: "moba" }, type: "picked" } as const;

const after = (...events: TripEvent[]) => {
  let trip: Trip | null = null;

  for (const event of events) {
    trip = tripReducer(trip, event);
  }

  return trip;
};

test("an insertion holds the slot until the shelf has gone", () => {
  const seated = after(picked, { game: "moba", type: "left-for-page" });

  assert.deepEqual(seated, { ...picked.cartridge, kind: "insertion" });
  assert.equal(needsSlot(seated), true);
  assert.equal(tripReducer(seated, { type: "shelf-gone" }), null);
});

test("a second cartridge is refused while one goes in", () => {
  const second = { ...picked, cartridge: { ...picked.cartridge, slug: "pong" } };

  assert.equal(after(picked, second)?.slug, "moba");
});

test("an ejection leaves, arrives, opens the dock as it clears the slot, and lands", () => {
  const leaving = after({ ejects: "moba", type: "left-for-shelf" });
  assert.deepEqual(leaving, { from: "game", kind: "ejection", slug: "moba", stage: "leaving" });

  const arrived = tripReducer(leaving, { hasHome: true, type: "shelf-shown" });
  assert.deepEqual(arrived, { ...leaving, stage: "arrived" });
  assert.equal(needsSlot(arrived), true);

  const flying = tripReducer(arrived, { type: "cleared-slot" });
  assert.equal(needsSlot(flying), false);
  assert.equal(tripReducer(flying, { hasHome: true, type: "shelf-shown" }), flying);
  assert.equal(tripReducer(flying, { type: "landed" }), null);
});

test("an ejection with no place on the shelf ends there", () => {
  assert.equal(
    after({ ejects: "moba", type: "left-for-shelf" }, { hasHome: false, type: "shelf-shown" }),
    null,
  );
});

test("turning back to the shelf ejects the cartridge that was going in", () => {
  assert.deepEqual(after(picked, { ejects: undefined, type: "left-for-shelf" }), {
    from: "shelf",
    kind: "ejection",
    slug: "moba",
    stage: "arrived",
  });
});

test("setting off for another page drops an insertion and ends an ejection", () => {
  const elsewhere = { game: undefined, type: "left-for-page" } as const;
  const dropped = after(picked, elsewhere);

  assert.equal(dropped?.kind === "insertion" && dropped.dropped, true);
  assert.equal(after({ ejects: "moba", type: "left-for-shelf" }, elsewhere), null);
});

test("what only an ejection does leaves an insertion alone", () => {
  const going = after(picked);

  assert.equal(tripReducer(going, { type: "landed" }), going);
  assert.equal(tripReducer(going, { type: "cleared-slot" }), going);
});
