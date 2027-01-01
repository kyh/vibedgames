import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { dealt, deckReducer, layOf } from "./offerings-deck.ts";

describe("deckReducer", () => {
  test("counts a card as put back when another is picked, or none", () => {
    const first = deckReducer(dealt(3), 0);

    assert.deepEqual(first, { active: 0, returns: [0, 0, 0] });
    assert.deepEqual(deckReducer(first, 2), { active: 2, returns: [1, 0, 0] });
    assert.deepEqual(deckReducer(first, null), { active: null, returns: [1, 0, 0] });
  });

  test("changes nothing while the pointer stays on one card", () => {
    const first = deckReducer(dealt(3), 1);

    assert.equal(deckReducer(first, 1), first);
  });
});

test("a card lies differently each time it is put back, but never random", () => {
  assert.deepEqual(layOf(1, 0), layOf(1, 0));
  assert.notDeepEqual(layOf(1, 0), layOf(1, 1));
});
