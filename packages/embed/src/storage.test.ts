import assert from "node:assert/strict";
import { test } from "node:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register({ url: "http://localhost/" });

const { clearStored, readStored, readStoredScore, writeStored } = await import("./storage.ts");
const { createMuteSetting } = await import("./mute-setting.ts");

test("a saved value comes back until it is cleared", () => {
  assert.equal(readStored("game:name"), null);
  assert.equal(writeStored("game:name", "Kit"), true);
  assert.equal(readStored("game:name"), "Kit");
  assert.equal(clearStored("game:name"), true);
  assert.equal(readStored("game:name"), null);
});

test("a best score is a whole number, and anything else reads as none", () => {
  for (const [saved, score] of [
    ["120", 120],
    ["12.9", 12],
    ["-4", 0],
    ["NaN", 0],
    ["Infinity", 0],
    ["high", 0],
  ] as const) {
    writeStored("game:best", saved);
    assert.equal(readStoredScore("game:best"), score, saved);
  }

  clearStored("game:best");
  assert.equal(readStoredScore("game:best"), 0);
});

test("a game starts muted and remembers sound turned on", () => {
  const first = createMuteSetting("kapow");
  assert.equal(first.get(), true, "muted until the player asks for sound");

  first.set(false);
  assert.equal(first.get(), false);
  assert.equal(createMuteSetting("kapow").get(), false, "the next visit keeps it");
  assert.equal(createMuteSetting("pong").get(), true, "another game has its own");

  first.set(true);
  assert.equal(createMuteSetting("kapow").get(), true);
});

test("a page with no storage reads as nothing saved", async () => {
  await GlobalRegistrator.unregister();
  assert.equal(readStored("farm:best"), null);
  assert.equal(readStoredScore("farm:best"), 0);
  assert.equal(writeStored("farm:best", "3"), false);
  assert.equal(clearStored("farm:best"), false);

  const mute = createMuteSetting("farm");
  assert.equal(mute.get(), true);
  mute.set(false);
  assert.equal(mute.get(), false, "the choice still lasts this visit");
});
