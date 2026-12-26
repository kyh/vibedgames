import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { CATALOG, ROLES } from "./agents.ts";
import { roleForPhase } from "./roles.ts";
import { blackboard } from "./state.ts";
import { assignmentForTurn, readVerdict, verifyHandoff } from "./studio.ts";

const setup = (t: TestContext) => {
  const root = mkdtempSync(path.join(tmpdir(), "studio-"));
  t.after(() => {
    rmSync(root, { force: true, recursive: true });
  });
  const bb = blackboard(root);
  mkdirSync(bb.dir);

  return bb;
};

test("bootstrap and producer assignments route to the studio specialists", (t) => {
  const bb = setup(t);
  assert.equal(roleForPhase("concept", bb), "creative");
  assert.equal(roleForPhase("spec", bb), "designer");
  assert.equal(roleForPhase("visual", bb), "visual");
  assert.equal(roleForPhase("playtest", bb), "qa");

  for (const role of ["creative", "visual", "designer", "qa"]) {
    writeFileSync(bb.next, JSON.stringify({ role, task: "review" }));
    assert.equal(roleForPhase("work", bb), role);
    assert.notEqual(verifyHandoff(bb, roleForPhase("work", bb)), null);
  }
});

test("the creative director knows the sample games", () => {
  assert.ok(ROLES.creative.system.includes(CATALOG));
  assert.match(readFileSync(CATALOG, "utf-8"), /showdown\.vibedgames\.com/u);
});

test("board escapes text, previews local images and clips and rejects broken or external media", (t) => {
  const bb = setup(t);

  const save = (file: string, text: string) => {
    writeFileSync(path.join(bb.dir, file), text);
  };

  save("concept.md", "Pitch");

  const board = (...files: string[]) => {
    save(
      "board.json",
      JSON.stringify({
        pitch: "<script>",
        samples: files.map((file) => ({ file, lesson: "Framing", source: "Operator" })),
        title: "A&B",
      }),
    );

    return verifyHandoff(bb, "creative");
  };

  for (const file of ["../bad.png", "https://example.org/a.png", "missing.png", "unsafe.svg"]) {
    assert.notEqual(board(file), null);
  }

  save("frame.png", "frame");
  save("clip.webm", "clip");
  assert.equal(board("frame.png", "clip.webm"), null);
  const html = readFileSync(path.join(bb.dir, "preview.html"), "utf-8");
  assert.match(html, /&lt;script&gt;/u);
  assert.match(html, /<video controls/u);
  assert.match(html, /<img src="frame.png"/u);
});

test("an earlier playtest report cannot satisfy a new QA turn", (t) => {
  const bb = setup(t);
  writeFileSync(bb.playtest, "Old findings");
  assert.notEqual(verifyHandoff(bb, "qa", Date.now() + 1000), null);
});

test("only the same resumed assignment accepts a report from the interrupted turn", (t) => {
  const bb = setup(t);
  const previous = { ...assignmentForTurn("playtest", "qa", Date.now() - 1000), sessionId: "qa-1" };
  writeFileSync(bb.playtest, "Findings before interruption");
  writeFileSync(bb.verdict, '{"release": false, "reason": "The boss cannot be hit."}');
  const now = Date.now() + 1000;
  const resumed = assignmentForTurn("playtest", "qa", now, previous);
  assert.equal(resumed.sessionId, "qa-1");
  assert.equal(verifyHandoff(bb, "qa", resumed.startedAt), null);

  for (const next of [
    assignmentForTurn("playtest", "qa", now),
    assignmentForTurn("work", "qa", now, previous),
    assignmentForTurn("playtest", "designer", now, previous),
  ]) {
    assert.equal(next.sessionId, undefined);
    assert.notEqual(verifyHandoff(bb, "qa", next.startedAt), null);
  }
});

test("a QA turn has to say whether the build may be released", (t) => {
  const bb = setup(t);
  writeFileSync(bb.playtest, "QA verdict: FAIL");
  assert.notEqual(verifyHandoff(bb, "qa"), null);

  for (const unusable of ["", "fail", "{}", '{"release": "no"}', "null"]) {
    writeFileSync(bb.verdict, unusable);
    assert.equal(readVerdict(bb), null);
    assert.notEqual(verifyHandoff(bb, "qa"), null);
  }

  writeFileSync(bb.verdict, '{"release": false, "reason": "Three majors."}');
  assert.equal(verifyHandoff(bb, "qa"), null);
  assert.deepEqual(readVerdict(bb), { reason: "Three majors.", release: false });
});

test("an earlier verdict cannot satisfy a new QA turn", (t) => {
  const bb = setup(t);
  writeFileSync(bb.verdict, '{"release": true, "reason": "Clean."}');
  const past = new Date(Date.now() - 60_000);
  utimesSync(bb.verdict, past, past);
  const startedAt = Date.now() - 1000;
  writeFileSync(bb.playtest, "New findings");
  assert.notEqual(verifyHandoff(bb, "qa", startedAt), null);
});
