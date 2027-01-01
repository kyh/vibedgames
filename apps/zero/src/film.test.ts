import assert from "node:assert/strict";
import { test } from "node:test";

import { afterMark } from "./film.ts";

test("a film begins where its mark ends", () => {
  assert.equal(afterMark([false, false, true, true, false, true, false], 2, 3), 4);
  assert.equal(afterMark([true, false, true, true, false], 2, 3), 4);
  assert.equal(afterMark([true, true, true, true, false], 2, 3), null);
  assert.equal(afterMark([false, true, true], 2, 3), null);
  assert.equal(afterMark([], 1, 1), null);
});
