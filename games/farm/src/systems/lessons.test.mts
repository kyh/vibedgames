import { test } from "node:test";
import assert from "node:assert/strict";
import { Lessons } from "./lessons.ts";

test("One heart plus a meeting at the right stop unlocks a permanent skill", () => {
  const lessons = new Lessons();

  for (const [id, stop] of [
    ["finn", "pine"],
    ["willow", "mill"],
    ["hazel", "forge"],
  ] as const) {
    assert.equal(lessons.learn(id, "porch", 500), null);
    assert.equal(lessons.learn(id, stop, 49), null);
    assert.ok(Boolean(lessons.learn(id, stop, 50)));
    const resumed = new Lessons(lessons.toJSON());
    assert.ok(resumed.has(id));
    assert.equal(resumed.learn(id, stop, 50), null);

    for (const tier of [4, 7, 10] as const) {
      assert.equal(resumed.learn(id, undefined, 50 * tier - 1), null);
      assert.ok(Boolean(resumed.learn(id, undefined, 50 * tier)));
      assert.ok(new Lessons(resumed.toJSON()).has(id, tier));
      assert.equal(resumed.learn(id, undefined, 50 * tier), null);
    }
  }
});

test("A daily gift stays available until it fits and survives a same-day reload", () => {
  const lessons = new Lessons(["finn", "finn-4", "finn-7", "finn-10"]);
  const received = new Set<string>();
  const first = lessons.dailyGift("finn", "fall", received);
  assert.deepEqual(first, { fish: "sardine", kind: "fish" });
  assert.deepEqual(lessons.dailyGift("finn", "fall", received), first);
  received.add("finn");
  assert.equal(new Lessons(lessons.toJSON()).dailyGift("finn", "fall", new Set(received)), null);
});
