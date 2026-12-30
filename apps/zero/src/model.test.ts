import assert from "node:assert/strict";
import { test } from "node:test";

import { parseModel } from "./model.ts";

test("the provider picks the CLI, and the model takes that CLI's spelling", () => {
  assert.deepEqual(parseModel("openai/gpt-6.3-astra"), { name: "gpt-6.3-astra", runner: "codex" });
  assert.deepEqual(parseModel("anthropic/claude-opus-5.6"), {
    name: "claude-opus-5-6",
    runner: "claude",
  });
});

test("refuses what neither CLI can run", () => {
  for (const raw of [
    "",
    "opus",
    "claude-opus-5-6",
    "google/gemini-3-pro",
    "anthropic/claude-opus-5.5-fast",
    "openai/",
  ]) {
    assert.equal(parseModel(raw), null, raw);
  }
});
