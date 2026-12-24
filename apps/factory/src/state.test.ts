import assert from "node:assert/strict";
import { test } from "node:test";

import { passedReleasePoint } from "./state.ts";

test("an approval publishes the build it was given for, on the first release too", () => {
  assert.equal(passedReleasePoint({ built: true, phase: "plan", shipped: false }), true);
  assert.equal(passedReleasePoint({ built: true, phase: "work", shipped: false }), true);
  assert.equal(passedReleasePoint({ built: true, phase: "playtest", shipped: true }), true);
});

test("an approval given before the first release point does not cut the bootstrap short", () => {
  assert.equal(passedReleasePoint({ built: true, phase: "assets", shipped: false }), false);
  assert.equal(passedReleasePoint({ built: true, phase: "build", shipped: false }), false);
  assert.equal(passedReleasePoint({ built: false, phase: "plan", shipped: false }), false);
});
