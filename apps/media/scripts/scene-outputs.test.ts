import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_PREVIEW_PICTURES } from "@repo/contract/asset/recipe-schema";

import { checkOutputs } from "../src/scene-outputs.ts";

const pictures = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ name: `${i}_1_three_quarter.png` }));

test("a preview returns as many pictures as blender-preview lets a caller ask for", () => {
  checkOutputs(pictures(MAX_PREVIEW_PICTURES));
  assert.throws(() => {
    checkOutputs(pictures(MAX_PREVIEW_PICTURES + 1));
  }, /25 files; a call can return 24/u);
});

test("a scene call never hands on its own snapshot or an odd file", () => {
  for (const name of ["session.blend", "../a.png", "run.sh"]) {
    assert.throws(() => {
      checkOutputs([{ name }]);
    }, /can't return/u);
  }
});
