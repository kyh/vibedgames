import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import nodePath from "node:path";
import { test } from "node:test";
import { animationScript, saveEvidence } from "./animation.ts";

const clip = { character: "hero", clip: "run" };

test("reject bad values before touching the browser, naming the flag", () => {
  for (const [flag, options] of [
    ["--seconds", { seconds: "31" }],
    ["--seconds", { seconds: "" }],
    ["--at", { at: "-1" }],
    ["--at", { at: "Infinity" }],
    ["--at", { at: " " }],
    ["--params", { params: '{"speed":"fast"}' }],
    ["--params", { params: "{" }],
    ["--views", { views: "Front,,Side" }],
    ["--out", { out: " " }],
  ] as const) {
    assert.throws(() => animationScript("frame", { ...clip, ...options }), {
      message: new RegExp(`^${flag}: `, "u"),
    });
  }
});

test("serialize user input as data and keep output paths local", () => {
  const id = 'slash"\n()';

  const script = animationScript("frame", {
    at: "0.2",
    character: "hero",
    clip: id,
    out: "local.png",
    params: '{"scale":1.2}',
  });

  assert.ok(script.includes(JSON.stringify(id)));
  assert.ok(script.includes('"scale":1.2'));
  assert.ok(script.includes('"at":0.2'));
  assert.ok(!script.includes("local.png"));
});

test("record leaves the selection to the recorder, so the clip starts on camera", () => {
  assert.ok(animationScript("frame", clip).includes("lab.select("));
  assert.ok(!animationScript("record", clip).includes("lab.select("));
  assert.ok(!animationScript("test", {}).includes("lab.select("));
});

test("comparison exports both sheets with separate reports and no inline media", (t) => {
  const dir = mkdtempSync(nodePath.join(tmpdir(), "animation-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const path = nodePath.join(dir, "run.test.jpg");
  const before = nodePath.join(dir, "run.test.before.jpg");
  const report = { findings: [] };

  const result = saveEvidence(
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
  assert.throws(() => saveEvidence("frame", "data:text/plain;base64,YQ==", path));
  assert.equal(readFileSync(path, "utf-8"), "b");
});
