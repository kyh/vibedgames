import assert from "node:assert/strict";
import { test } from "node:test";

import { highestEffort, parseEffort } from "./codex-effort.ts";

const catalog = JSON.stringify({
  models: [
    ["astra", "low", "max", "ultra", "persistent"],
    ["luna", "low", "medium", "max"],
  ].map(([slug, ...levels]) => ({
    slug,
    supported_reasoning_levels: levels.map((effort) => ({ effort })),
  })),
});

test("takes the thinking level asked for, or the most the model has below it", () => {
  assert.equal(highestEffort(catalog, "astra", "ultra"), "ultra");
  assert.equal(highestEffort(catalog, "luna", "ultra"), "max");
  assert.equal(highestEffort(catalog, "luna", "high"), "medium");
});

test("leaves the level to Codex when the catalog doesn't say", () => {
  assert.equal(highestEffort(catalog, "sol", "ultra"), null);
  assert.equal(highestEffort("not json", "astra", "ultra"), null);
});

test("reads only levels that think harder or less", () => {
  assert.equal(parseEffort(" Ultra "), "ultra");
  assert.equal(parseEffort("persistent"), null);
  assert.equal(parseEffort(""), null);
});
