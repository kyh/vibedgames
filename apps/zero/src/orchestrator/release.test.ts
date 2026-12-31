import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { approvedBuild, markPublished, refuseBuild, releaseCandidate } from "./release.ts";
import { openStore } from "./store.ts";
import { passes } from "./verdict.ts";

const scores = { core: 4, feel: 4, look: 5, sound: 4, stability: 5, start: 4 };

test("a build passes with 4 or more in every part and no blockers", () => {
  assert.ok(passes(scores, 0));
  assert.ok(!passes({ ...scores, sound: 3 }, 0));
  assert.ok(!passes(scores, 1));
});

test("only a finished playtest's pass is a candidate, once, and the user's word overrides a fail", () => {
  const root = mkdtempSync(path.join(tmpdir(), "zero-release-"));
  const store = openStore(root);
  const build = { current: "new", isolated: true, root };

  const playtest = (commit: string, passed: number) => {
    const thread = store.addThread({ goal: "", role: "qa", title: "Play" });

    store.updateThread(thread, { state: "working" });
    store.addVerdict({ blockers: 0, build: commit, passed, reason: "", scores: "{}", thread });

    return thread;
  };

  writeFileSync(path.join(root, "package.json"), "{}");
  assert.equal(approvedBuild(store, build), null);

  const first = playtest("old", 1);

  assert.equal(releaseCandidate(store, build), null);
  store.updateThread(first, { state: "idle" });
  assert.equal(releaseCandidate(store, build), "old");
  assert.equal(releaseCandidate(store, { ...build, isolated: false }), null);

  markPublished(store, "old");
  assert.equal(releaseCandidate(store, build), null);

  store.updateThread(playtest("new", 0), { state: "idle" });
  assert.equal(releaseCandidate(store, build), null);
  assert.equal(approvedBuild(store, build), "new");
  store.close();
});

test("a build that failed to publish is offered again only on the user's word", () => {
  const root = mkdtempSync(path.join(tmpdir(), "zero-release-"));
  const store = openStore(root);
  const build = { current: "new", isolated: true, root };
  const thread = store.addThread({ goal: "", role: "qa", title: "Play" });

  store.addVerdict({ blockers: 0, build: "old", passed: 1, reason: "", scores: "{}", thread });
  store.updateThread(thread, { state: "idle" });
  refuseBuild(store, "old");

  assert.equal(releaseCandidate(store, build), null);
  assert.equal(approvedBuild(store, build), "old");
  store.close();
});
