import assert from "node:assert/strict";
import { test } from "node:test";

import { framesNeeded } from "./scripted-playtest.ts";

test("a game must reach the full count where the page draws at speed", () => {
  assert.equal(framesNeeded(780), 100);
});

test("a game must keep up with the page where the machine is slow", () => {
  assert.equal(framesNeeded(53), 26);
});

test("a page that barely drew proves nothing, so the bar never drops to zero", () => {
  assert.equal(framesNeeded(0), 10);
});
