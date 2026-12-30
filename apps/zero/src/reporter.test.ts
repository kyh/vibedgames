import assert from "node:assert/strict";
import { test } from "node:test";

import { spendNote } from "./reporter.ts";

test("spend shows as dollars from Claude Code, tokens from Codex, or both", () => {
  assert.equal(spendNote({ totalCostUsd: 1.5, totalTokens: 0 }), "~$1.50");
  assert.equal(spendNote({ totalCostUsd: 0, totalTokens: 1_230_000 }), "1.23M tokens");
  assert.equal(spendNote({ totalCostUsd: 1.5, totalTokens: 1_230_000 }), "~$1.50 + 1.23M tokens");
});
