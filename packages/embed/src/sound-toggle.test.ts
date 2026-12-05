import assert from "node:assert/strict";
import { after, test } from "node:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();

after(async () => {
  await GlobalRegistrator.unregister();
});

const { createSoundToggle } = await import("./sound-toggle.ts");

test("the speaker button flips the game's sound and says which way it is", () => {
  let muted = true;

  const toggle = createSoundToggle(document.body, {
    mute: {
      get: () => muted,
      set: (next) => {
        muted = next;
      },
    },
  });

  assert.equal(toggle.button.getAttribute("aria-label"), "Sound");
  assert.equal(toggle.button.getAttribute("aria-pressed"), "false", "muted reads as not pressed");
  assert.equal(toggle.button.title, "Sound off (M)");

  toggle.button.click();
  assert.equal(muted, false, "a click unmutes");
  assert.equal(toggle.button.getAttribute("aria-pressed"), "true");
  assert.equal(toggle.button.title, "Sound on (M)");
  toggle.destroy();
  assert.equal(toggle.button.isConnected, false);
});

test("taps and keys on the button never reach the game behind it", () => {
  let reached = 0;

  const count = () => {
    reached += 1;
  };

  window.addEventListener("pointerdown", count);
  window.addEventListener("keydown", count);

  let flips = 0;

  const toggle = createSoundToggle(document.body, {
    keyHint: "",
    mute: {
      get: () => false,
      set: () => {
        flips += 1;
      },
    },
  });

  toggle.button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  toggle.button.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: " " }));
  assert.equal(reached, 0);
  assert.equal(flips, 0);
  assert.equal(toggle.button.title, "Sound on", "no key named when the game has none");

  toggle.destroy();
  window.removeEventListener("pointerdown", count);
  window.removeEventListener("keydown", count);
});
