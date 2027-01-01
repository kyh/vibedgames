import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { approvalToken, blackboard, publishNowSince, requestApproval } from "../state.ts";
import { approvedBuild, markPublished, refuseBuild, releaseCandidate } from "./release.ts";
import { openReview, REVIEW_ASKED } from "./review.ts";
import { openStore } from "./store.ts";
import type { Store } from "./store.ts";
import { describeReviews, PANEL, passes } from "./verdict.ts";

const EARLIER = "2000-01-01T00:00:00.000Z";
const LATER = "2100-01-01T00:00:00.000Z";

const review = (store: Store, build: string, passed: number) =>
  PANEL.map((role) => {
    const thread = store.addThread({ build, goal: "", role, title: "Judge" });

    store.updateThread(thread, { state: "working" });
    store.addVerdict({ blockers: 0, build, passed, reason: "", scores: '{"part":7}', thread });

    return thread;
  });

const settle = (store: Store, threads: readonly number[]) => {
  for (const thread of threads) {
    store.updateThread(thread, { state: "idle" });
  }
};

test("a critic lets a build through with 8 or more in every part and no blockers", () => {
  assert.ok(passes({ feel: 8, sound: 10 }, 0));
  assert.ok(!passes({ feel: 9, sound: 7 }, 0));
  assert.ok(!passes({ feel: 9, sound: 9 }, 1));
});

test("a review starts one critic of each kind on one build, and never judges a build twice", () => {
  const store = openStore(mkdtempSync(path.join(tmpdir(), "zero-release-")));

  const ask = (build: string) => {
    store.setMeta(REVIEW_ASKED, "1");

    return openReview(store, build);
  };

  assert.equal(openReview(store, "one"), null);
  assert.equal(store.threads().length, 0);

  assert.equal(ask("one"), null);
  assert.deepEqual(
    store.threads().map(({ build, role }) => `${role} ${build}`),
    ["player one", "look one", "feel one", "qa one"],
  );

  assert.equal(ask("two"), null);
  assert.equal(store.threads().length, 4);

  for (const { id } of store.threads()) {
    store.updateThread(id, { state: id === 4 ? "failed" : "idle" });

    if (id !== 4) {
      store.addVerdict({
        blockers: 0,
        build: "one",
        passed: 1,
        reason: "",
        scores: "{}",
        thread: id,
      });
    }
  }

  assert.equal(openReview(store, "one"), null);
  assert.deepEqual(
    store
      .threads()
      .slice(4)
      .map(({ role }) => role),
    ["qa"],
  );

  store.updateThread(5, { state: "idle" });
  store.addVerdict({ blockers: 0, build: "one", passed: 0, reason: "", scores: "{}", thread: 5 });
  assert.match(ask("one") ?? "", /this very build/u);
  assert.equal(store.threads().length, 5);
  store.close();
});

test("the orchestrator sees what each critic said, and the scores before", () => {
  const store = openStore(mkdtempSync(path.join(tmpdir(), "zero-release-")));

  assert.equal(describeReviews(store), "None yet.");
  settle(store, review(store, "older00", 0));
  settle(store, review(store, "newer00", 0).slice(1));

  const said = describeReviews(store);

  assert.match(said, /^Build newer00 DID NOT PASS\. 4 of 4 critics/u);
  assert.match(said, /- look \(t6\) turned it down: part 7, 0 blockers/u);
  assert.match(said, /- older00: part 7/u);
  store.close();
});

test("a game that engineers keep changing without a review is told to call one", () => {
  const store = openStore(mkdtempSync(path.join(tmpdir(), "zero-release-")));

  store.addThread({ goal: "Build it.", role: "engineer", title: "First playable" });
  store.updateThread(1, { turns: 4 });
  assert.equal(describeReviews(store), "None yet.");

  store.updateThread(1, { turns: 5 });
  assert.match(describeReviews(store), /^None yet, after 5 turns of engineering\..* review now\./u);

  store.addThread({ build: "one", goal: "Judge this build.", role: "player", title: "Play it" });
  assert.equal(describeReviews(store), "None yet.");
  store.close();
});

test("a long fix round after a failed review is told to call the next one", () => {
  const store = openStore(mkdtempSync(path.join(tmpdir(), "zero-release-")));
  const turn = { cost: 0, detail: "", ok: true, started: "", tokens: 0 };

  settle(store, review(store, "older00", 0));

  for (let n = 0; n < 9; n += 1) {
    store.addTurn({ ...turn, role: "engineer", thread: 9 });
  }

  store.addTurn({ ...turn, role: "orchestrator", thread: 0 });
  store.addTurn({ ...turn, role: "qa", thread: 4 });
  assert.doesNotMatch(describeReviews(store), /review now/u);

  store.addTurn({ ...turn, role: "artist", thread: 8 });
  assert.match(describeReviews(store), /ended 10 turns since these verdicts\..* review now\./u);

  store.addThread({ build: "newer00", goal: "Judge.", role: "player", title: "Play it" });
  assert.doesNotMatch(describeReviews(store), /review now/u);
  store.close();
});

test("only a finished review's pass is a candidate, once, and the user's later word overrides a fail", () => {
  const root = mkdtempSync(path.join(tmpdir(), "zero-release-"));
  const store = openStore(root);
  const build = { current: "new", isolated: true, root };

  writeFileSync(path.join(root, "package.json"), "{}");
  assert.equal(approvedBuild(store, build, LATER), null);

  const first = review(store, "old", 1);

  assert.equal(releaseCandidate(store, build), null);
  settle(store, first.slice(1));
  assert.equal(releaseCandidate(store, build), null);
  settle(store, first);
  assert.equal(releaseCandidate(store, build), "old");
  assert.equal(releaseCandidate(store, { ...build, isolated: false }), null);

  markPublished(store, "old");
  assert.equal(releaseCandidate(store, build), null);

  settle(store, review(store, "new", 1).slice(0, 3));
  assert.equal(releaseCandidate(store, build), null);
  store.addVerdict({
    blockers: 1,
    build: "new",
    passed: 0,
    reason: "",
    scores: "{}",
    thread: store.threads().length,
  });
  settle(store, [store.threads().length]);
  assert.equal(releaseCandidate(store, build), null);
  assert.equal(approvedBuild(store, build, null), null);
  assert.equal(approvedBuild(store, build, EARLIER), null);
  assert.equal(approvedBuild(store, build, LATER), "new");
  store.close();
});

test("a build that failed to publish is offered again only on the user's word", () => {
  const root = mkdtempSync(path.join(tmpdir(), "zero-release-"));
  const store = openStore(root);
  const build = { current: "new", isolated: true, root };

  settle(store, review(store, "old", 1));
  refuseBuild(store, "old");

  assert.equal(releaseCandidate(store, build), null);
  assert.equal(approvedBuild(store, build, null), "old");
  store.close();
});

test("approving again while an approval waits asks for the current build as it is", () => {
  const bb = blackboard(mkdtempSync(path.join(tmpdir(), "zero-release-")));

  assert.equal(requestApproval(bb, null), false);
  assert.equal(publishNowSince(bb), null);

  assert.equal(requestApproval(bb, null), true);
  assert.ok((publishNowSince(bb) ?? "") > EARLIER);

  assert.equal(requestApproval(bb, approvalToken(bb)), false);
  assert.equal(publishNowSince(bb), null);
});
