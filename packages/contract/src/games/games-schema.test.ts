import assert from "node:assert/strict";
import { test } from "node:test";

import { forkInput, suffixedSlug } from "./games-schema.ts";

test("suffixedSlug keeps a short slug whole and cuts a long one to fit", () => {
  assert.equal(suffixedSlug("pong", "remix"), "pong-remix");

  const long = suffixedSlug(`${"a".repeat(33)}-${"b".repeat(6)}`, "remix");

  assert.equal(long, `${"a".repeat(33)}-remix`);
  assert.equal(forkInput.safeParse({ slug: "pong", target: long }).success, true);
});
