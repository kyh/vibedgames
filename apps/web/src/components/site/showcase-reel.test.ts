import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { Reel } from "./showcase-reel.ts";
import { reelReducer } from "./showcase-reel.ts";

const reduce = reelReducer(3);
const at = (index: number, mode: Reel["mode"]) => ({ index, mode });

describe("reelReducer", () => {
  test("turns by itself, and round again", () => {
    assert.deepEqual(reduce(at(2, "auto"), { type: "turned" }), at(0, "auto"));
  });

  test("stays on the clip someone stepped to, and keeps playing it", () => {
    const held = reduce(at(0, "auto"), { by: -1, type: "stepped" });

    assert.deepEqual(held, at(2, "held"));
    assert.equal(reduce(held, { type: "turned" }), held);
  });

  test("steps while paused without starting again", () => {
    assert.deepEqual(reduce(at(0, "paused"), { by: 1, type: "stepped" }), at(1, "paused"));
  });

  test("takes turns again once it is played", () => {
    const paused = reduce(at(1, "held"), { type: "toggled" });

    assert.deepEqual(paused, at(1, "paused"));
    assert.deepEqual(reduce(paused, { type: "toggled" }), at(1, "auto"));
  });
});
