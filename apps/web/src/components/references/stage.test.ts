import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { stageAt, stageReducer } from "./stage.ts";

const open = (id: string) => ({ id, outline: undefined, type: "opened" }) as const;

describe("stageReducer", () => {
  test("remembers that a reference was opened from the grid, through a step to the next", () => {
    const opened = stageReducer(stageAt(undefined), open("a"));

    assert.deepEqual(opened, { at: "open", fromGrid: true, id: "a", outline: undefined });
    assert.deepEqual(stageReducer(opened, open("b")), { ...opened, id: "b" });
  });

  test("knows one opened by its address was not", () => {
    assert.deepEqual(stageReducer(stageAt("a"), open("b")), {
      at: "open",
      fromGrid: false,
      id: "b",
      outline: undefined,
    });
  });

  test("keeps a card's place until its reference lands", () => {
    const landing = stageReducer(stageAt("a"), { type: "closed" });

    assert.deepEqual(landing, { at: "landing", id: "a" });
    assert.deepEqual(stageReducer(landing, { type: "landed" }), { at: "grid" });
  });

  test("ignores a landing it was turned back from", () => {
    const turned = stageReducer(stageReducer(stageAt("a"), { type: "closed" }), open("a"));

    assert.equal(stageReducer(turned, { type: "landed" }), turned);
  });
});
