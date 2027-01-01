import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { KEEP_DAYS } from "@repo/contract/keep-days";
import { z } from "zod";

const rules = z.array(
  z.object({
    conditions: z.object({ prefix: z.string() }),
    deleteObjectsTransition: z.object({ condition: z.object({ maxAge: z.number() }) }).optional(),
  }),
);

test("the bucket deletes stored files after the days the docs and tools promise", () => {
  const file = new URL("../infra/r2/vibedgames-games.lifecycle.json", import.meta.url);

  const stored = rules
    .parse(JSON.parse(readFileSync(file, "utf-8")))
    .find((rule) => rule.conditions.prefix === "files/");

  assert.equal(stored?.deleteObjectsTransition?.condition.maxAge, KEEP_DAYS * 24 * 60 * 60);
});
