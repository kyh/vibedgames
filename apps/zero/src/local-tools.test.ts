import assert from "node:assert/strict";
import { test } from "node:test";

import { toolsBrief } from "./local-tools.ts";

test("agents hear that paid tools are refused only when signed out", () => {
  assert.match(toolsBrief(false), /signed out/u);
  assert.doesNotMatch(toolsBrief(true), /signed out/u);
  assert.match(toolsBrief(true), /blender/iu);
});
