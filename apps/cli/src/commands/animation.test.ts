import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import nodePath from "node:path";
import { test } from "node:test";
import { animationRequest, evidenceOutput } from "./animation.ts";

test("reject ambiguous animation evidence requests before touching the browser", () => {
  const frame = ["frame", "hero", "run"];

  for (const args of [
    { _: ["test"] },
    { _: ["record", "hero", "run"] },
    { _: ["record", "hero", "run"], output: "run.webm", seconds: "31" },
    { _: frame, at: "-1" },
    { _: frame, at: "Infinity" },
    { _: frame, views: "Front,Side" },
    { _: frame, params: '{"speed":"fast"}' },
    { _: ["capture", "hero", "run"], at: "1" },
    { _: ["describe"], output: "ignored" },
  ]) {
    assert.throws(() => animationRequest(args));
  }
});

test("serialize user input as data and keep output paths local", () => {
  const clip = 'slash"\n()';

  const { script } = animationRequest({
    _: ["frame", "hero", clip],
    params: '{"scale":1.2}',
    at: "0.2",
    output: "local.png",
  });

  assert.ok(script.includes(JSON.stringify(clip)));
  assert.ok(script.includes('"scale":1.2'));
  assert.ok(script.includes('"at":0.2'));
  assert.ok(!script.includes("local.png"));
});

test("comparison exports both sheets with separate reports and no inline media", (t) => {
  const dir = mkdtempSync(nodePath.join(tmpdir(), "animation-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const path = nodePath.join(dir, "run.test.jpg");
  const before = nodePath.join(dir, "run.test.before.jpg");
  const report = { findings: [] };

  const result = evidenceOutput(
    "compare",
    {
      before: { image: "data:image/jpeg;base64,YQ==", report },
      after: { image: "data:image/jpeg;base64,Yg==", ...report },
    },
    path,
  );

  assert.deepEqual(result, { before: { path: before, report }, after: { path, ...report } });
  assert.equal(readFileSync(before, "utf-8"), "a");
  assert.equal(readFileSync(path, "utf-8"), "b");
  assert.throws(() => evidenceOutput("frame", "data:text/plain;base64,YQ==", path));
  assert.equal(readFileSync(path, "utf-8"), "b");
});
