import assert from "node:assert/strict";
import { test } from "node:test";

import { byteRange } from "./byte-range.ts";

test("reads the forms browsers send for video", () => {
  assert.deepEqual(byteRange("bytes=0-1", 1000), { length: 2, offset: 0 });
  assert.deepEqual(byteRange("bytes=200-", 1000), { length: 800, offset: 200 });
  assert.deepEqual(byteRange("bytes=900-5000", 1000), { length: 100, offset: 900 });
  assert.deepEqual(byteRange("bytes=-100", 1000), { length: 100, offset: 900 });
});

test("serves the whole file for no range, or one it does not read", () => {
  assert.equal(byteRange(null, 1000), null);
  assert.equal(byteRange("bytes=-", 1000), null);
  assert.equal(byteRange("bytes=0-1,5-6", 1000), null);
});

test("refuses a range past the end", () => {
  assert.equal(byteRange("bytes=1000-", 1000), "unsatisfiable");
  assert.equal(byteRange("bytes=5-2", 1000), "unsatisfiable");
});
