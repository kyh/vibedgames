import assert from "node:assert/strict";
import { test } from "node:test";
import { captureLock, readBaseline } from "../src/capture.ts";

test("overlapping captures cannot take the pending render, even during error recovery", async () => {
  const { busy, exclusive } = captureLock();
  const frame = Promise.withResolvers<number>();
  const capture = exclusive(async (render: Promise<number>) => (await render) + 1);
  const pending = capture(frame.promise);
  assert.equal(busy(), true);
  await assert.rejects(capture(Promise.resolve(1)), /in progress/u);
  assert.equal(busy(), true);
  frame.reject(new Error("Render failed"));
  await assert.rejects(pending, /Render failed/u);
  assert.equal(busy(), false);
  assert.equal(await capture(Promise.resolve(2)), 3);
  assert.equal(busy(), false);
});

test("saved evidence must contain a JPEG and report for the same clip", () => {
  const state = { character: "runner", clip: "walk" };
  const id = JSON.stringify(["lab", state.character, state.clip]);
  const image = "data:image/jpeg;base64,/9j/2Q==";
  const report = { state, findings: [] };
  const read = () => readBaseline(sessionStorage, id, state);
  assert.throws(read, /Save a baseline/u);
  sessionStorage.setItem(id, image);
  assert.throws(read, /Invalid baseline/u);
  sessionStorage.setItem(`${id}-report`, JSON.stringify(report));
  assert.deepEqual(read(), { image, report });

  for (const value of [
    "{",
    "null",
    JSON.stringify({ image: "data:,", report }),
    JSON.stringify({ image, report: { state } }),
    JSON.stringify({ image, report: { ...report, state: { ...state, clip: "run" } } }),
  ]) {
    sessionStorage.setItem(id, value);
    assert.throws(read, /Invalid baseline/u);
  }

  sessionStorage.setItem(id, JSON.stringify({ image, report }));
  assert.deepEqual(read(), { image, report });
});
