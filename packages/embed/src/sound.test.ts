import assert from "node:assert/strict";
import { after, test } from "node:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();

after(async () => {
  await GlobalRegistrator.unregister();
});

const { connectSound } = await import("./sound.ts");
const { isSetSoundMessage, isSoundMessage } = await import("./protocol.ts");

test("standalone, the game's own switch is the toggle and it persists", () => {
  let muted = true;
  const persisted: boolean[] = [];

  const toggle = connectSound({
    follow: (next) => {
      muted = next;
    },
    get: () => muted,
    set: (next) => {
      muted = next;
      persisted.push(next);
    },
  });

  assert.ok(toggle);
  toggle.set(false);
  assert.equal(toggle.get(), false);
  assert.deepEqual(persisted, [false], "a standalone flip is remembered");
});

test("sound messages carry a real boolean", () => {
  assert.ok(isSoundMessage({ enabled: false, type: "vibedgames:sound" }));
  assert.ok(!isSoundMessage({ enabled: "false", type: "vibedgames:sound" }));
  assert.ok(!isSoundMessage({ type: "vibedgames:sound" }));
  assert.ok(isSetSoundMessage({ enabled: true, type: "vibedgames:set-sound" }));
  assert.ok(!isSetSoundMessage({ enabled: 1, type: "vibedgames:set-sound" }));
});
