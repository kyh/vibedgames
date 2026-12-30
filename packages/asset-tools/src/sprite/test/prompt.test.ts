import assert from "node:assert/strict";
import { test } from "node:test";

import {
  canPaintLegs,
  getDirection,
  renderPoseBoardPrompt,
  renderRepairPrompt,
  resolvePoseBoardPreset,
  withStyle,
} from "../prompt.ts";
import { ACTIONS } from "../presets.ts";

const PROMPT_LIMIT = 5000;

const east = getDirection("e");

const frameLines = (prompt: string) =>
  prompt.split("\n").filter((line) => /^- Frame \d+:/u.test(line));

test("every action names a real pose for each frame, in a prompt generate_image accepts", () => {
  for (const action of Object.keys(ACTIONS)) {
    for (const [frames, preset] of [
      [6, "six"],
      [8, "eight"],
      [12, "standard"],
    ] as const) {
      for (const direction of ["e", "n", "se"]) {
        const facing = getDirection(direction);

        const prompt = withStyle(
          renderPoseBoardPrompt(action, facing, frames, {
            paintLegs: canPaintLegs(action, facing),
            poseBoard: resolvePoseBoardPreset(preset),
          }),
          "lobit-v1",
        );

        assert.equal(frameLines(prompt).length, frames, action);
        assert.doesNotMatch(prompt, new RegExp(`${action} pose \\d`, "u"));
        assert.ok(
          prompt.length <= PROMPT_LIMIT,
          `${action} ${direction} ${frames} frames: ${prompt.length} characters`,
        );
      }
    }
  }
});

test("a walk's second half is its first with the legs swapped", () => {
  const lines = frameLines(renderPoseBoardPrompt("walk", east, 8)).map((line) =>
    line.replace(/^- Frame \d+: /u, ""),
  );

  const swapped = lines
    .slice(0, 4)
    .map((line) => line.replaceAll(/NEAR|FAR/gu, (limb) => (limb === "NEAR" ? "FAR" : "NEAR")));

  assert.deepEqual(lines.slice(4), swapped);
});

test("a six-frame run keeps its airborne pose in both halves", () => {
  const airborne = frameLines(renderPoseBoardPrompt("run", east, 6)).flatMap((line, i) =>
    line.includes("airborne") ? [i + 1] : [],
  );

  assert.deepEqual(airborne, [3, 6]);
});

test("painted legs go by colour alone, and facing away by the character's own sides", () => {
  const painted = frameLines(renderPoseBoardPrompt("run", east, 6, { paintLegs: true })).join("\n");
  const away = renderPoseBoardPrompt("walk", getDirection("n"), 8);

  assert.doesNotMatch(painted, /(?:NEAR|FAR) (?!arm)/u);
  assert.match(painted, /RED foot lands/u);
  assert.doesNotMatch(away, /NEAR|FAR/u);
  assert.match(away, /LEFT leg reaches forward/u);
});

test("a repair names the frame's cell, pose and neighbours", () => {
  const options = { poseBoard: resolvePoseBoardPreset("eight") };
  const wrong = "the legs are the wrong way round";
  const prompt = renderRepairPrompt("walk", east, 8, { frame: 6, wrong }, options);
  const last = renderRepairPrompt("attack", east, 6, { frame: 6, wrong }, options);

  assert.match(prompt, /frame 6 \(row 2, column 2\)/u);
  assert.match(prompt, /continues the motion out of frame 5 and leads into frame 7/u);
  assert.ok(prompt.includes(wrong));
  assert.match(last, /continues the motion out of frame 5\./u);
});
