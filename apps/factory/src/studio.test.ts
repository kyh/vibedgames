import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { ROLES } from "./agents.ts";
import { roleForPhase } from "./roles.ts";
import { blackboard } from "./state.ts";
import { assignmentForTurn, verifyHandoff } from "./studio.ts";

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

test("each specialist points at real published skills", () => {
  for (const role of Object.values(ROLES)) {
    assert.match(role.system, /vg skills <name>/u);
    assert.match(role.system, /skill:\/\//u);
    const skillsDir = path.resolve(import.meta.dirname, "../../../skills");
    const paths = role.system.match(/[a-z-]+\/SKILL\.md/gu) ?? [];
    assert.ok(paths.length);

    for (const file of paths) {
      assert.ok(readFileSync(path.join(skillsDir, file), "utf-8").length);
    }
  }

  assert.match(ROLES.creative.system, /showdown\.vibedgames\.com/u);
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
