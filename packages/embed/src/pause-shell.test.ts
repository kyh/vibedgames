import assert from "node:assert/strict";
import { after, mock, test } from "node:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register({
  settings: { device: { prefersReducedMotion: "reduce" } },
});

after(async () => {
  await GlobalRegistrator.unregister();
});

const frames = mock.method(window, "requestAnimationFrame");
const cancels = mock.method(window, "cancelAnimationFrame");

const lastFrameCancelled = () =>
  cancels.mock.calls.at(-1)?.arguments[0] === frames.mock.calls.at(-1)?.result;

const { createPauseShell } = await import("./pause-shell.ts");

const { isPausable, notifyGameStarted, pauseGame, resumeGame, setPauseHandlers } =
  await import("./game.ts");

const render = (root: HTMLElement) => {
  root.append(document.createElement("p"));
};

const key = (type: "keydown" | "keyup", code: string, repeat = false) => {
  window.dispatchEvent(
    new KeyboardEvent(type, {
      cancelable: true,
      code,
      key: code === "Escape" ? "Escape" : code.slice(3).toLowerCase(),
      repeat,
    }),
  );
};

const keyBlocked = (type: "keydown" | "keyup") => {
  let reached = false;

  const listener = () => {
    reached = true;
  };

  document.body.addEventListener(type, listener);
  document.body.dispatchEvent(new KeyboardEvent(type, { bubbles: true }));
  document.body.removeEventListener(type, listener);

  return !reached;
};

test("a pause is owned by the key that made it, a modal and Escape", () => {
  let modal = false;
  let resumes = 0;
  const shell = createPauseShell({ fadeMs: 0, modalOpen: () => modal, render });

  setPauseHandlers({
    onPause: shell.show,
    onResume: () => {
      resumes += 1;
      shell.hide();
    },
  });

  notifyGameStarted();

  key("keydown", "KeyD");
  key("keydown", "Escape");
  key("keyup", "Escape");
  assert.equal(isPausable(), false);

  key("keydown", "KeyD", true);
  key("keyup", "KeyD");
  assert.equal(isPausable(), false, "releasing movement held before pause cannot dismiss it");
  assert.equal(resumes, 0);

  key("keydown", "KeyJ");
  assert.equal(isPausable(), false, "fresh keydown stays gated");
  key("keyup", "KeyJ");
  assert.equal(isPausable(), true);
  assert.equal(resumes, 1);

  for (const cycle of [1, 2, 3]) {
    pauseGame();
    shell.show();
    key("keyup", "KeyJ");
    assert.equal(isPausable(), false, `${cycle}: prior pause key cannot carry into the next pause`);
    modal = true;
    key("keydown", "KeyI");
    modal = false;
    key("keyup", "KeyI");
    assert.equal(isPausable(), false, `${cycle}: modal-owned key cannot resume after modal closes`);
    key("keydown", "KeyK");
    modal = true;
    key("keyup", "KeyK");
    modal = false;
    assert.equal(isPausable(), false);
    key("keyup", "KeyK");
    assert.equal(isPausable(), false, `${cycle}: release consumed inside modal stays consumed`);
    key("keydown", "Escape");
    key("keyup", "Escape");
    assert.equal(isPausable(), true, `${cycle}: Escape remains one toggle`);
    assert.ok(lastFrameCancelled(), `${cycle}: hide releases pad polling`);
  }

  shell.hide();
  assert.equal(resumes, 4);
});

test("canResume gates resuming and keeps the keys gated", () => {
  let available = false;
  let guardedResumes = 0;

  setPauseHandlers({
    canResume: () => available,
    onResume: () => {
      guardedResumes += 1;
    },
  });

  notifyGameStarted();
  pauseGame();
  resumeGame();
  key("keydown", "Escape");
  key("keyup", "Escape");
  assert.equal(guardedResumes, 0, "unavailable game cannot resume through API or Escape");
  assert.equal(isPausable(), false);
  assert.equal(keyBlocked("keydown"), true, "keys stay gated through a denied resume");

  available = true;
  resumeGame();
  assert.equal(guardedResumes, 1);
  assert.equal(isPausable(), true);
  assert.equal(keyBlocked("keyup"), false);

  pauseGame();

  let newResumes = 0;

  setPauseHandlers({
    onResume: () => {
      newResumes += 1;
    },
  });

  resumeGame();
  assert.equal(newResumes, 1, "a replacement owner resumes by default");
  assert.equal(isPausable(), true);
});

test("the sound toggle answers a tap without resuming, and M is not a mute key", () => {
  let muted = true;
  let soundResumes = 0;

  const soundShell = createPauseShell({
    fadeMs: 0,
    mute: {
      get: () => muted,
      set: (next) => {
        muted = next;
      },
    },
    render,
  });

  setPauseHandlers({
    onPause: soundShell.show,
    onResume: () => {
      soundResumes += 1;
      soundShell.hide();
    },
  });

  pauseGame();

  const toggle = document.querySelector<HTMLButtonElement>(".vg-pause-sound");

  assert.equal(toggle?.textContent, "sound off", "toggle reflects the accessor on show");
  assert.ok(toggle.querySelector("svg"), "toggle shows the speaker icon");

  toggle.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
  assert.equal(muted, false, "tapping the toggle flips sound");
  assert.equal(toggle.textContent, "sound on", "toggle redraws after a tap");
  assert.equal(isPausable(), false, "tapping the toggle does not resume");
  assert.equal(soundResumes, 0);

  key("keydown", "KeyM");
  key("keyup", "KeyM");
  assert.equal(muted, false, "M leaves sound alone");
  assert.equal(soundResumes, 1, "M resumes like any other key");
});

test("a button held from before the pause cannot dismiss it", () => {
  let tapResumes = 0;

  const tapShell = createPauseShell({ className: "tap-shell", fadeMs: 0, render });

  setPauseHandlers({
    onPause: tapShell.show,
    onResume: () => {
      tapResumes += 1;
      tapShell.hide();
    },
  });

  pauseGame();

  const overlay = document.querySelector(".tap-shell");
  overlay?.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 }));
  assert.equal(tapResumes, 0, "letting go of an attack held through the pause changes nothing");
  overlay?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1 }));
  overlay?.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 }));
  assert.equal(tapResumes, 1, "a fresh click resumes");
});

const nextFrame = () => {
  frames.mock.calls.at(-1)?.arguments[0]?.(0);
};

test("a controller walks the overlay's buttons, and any other press resumes", () => {
  const down = new Set<number>();
  let left = 0;
  let padResumes = 0;

  Object.defineProperty(navigator, "getGamepads", {
    configurable: true,
    value: () => [
      {
        buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.has(i) })),
        connected: true,
      },
    ],
  });

  const padShell = createPauseShell({
    fadeMs: 0,
    render: (root) => {
      for (const act of [resumeGame, () => (left += 1)]) {
        const button = document.createElement("button");
        button.addEventListener("click", act);
        root.append(button);
      }
    },
  });

  setPauseHandlers({
    onPause: padShell.show,
    onResume: () => {
      padResumes += 1;
      padShell.hide();
    },
  });

  const press = (button: number) => {
    down.add(button);
    nextFrame();
    down.delete(button);
    nextFrame();
  };

  pauseGame();
  nextFrame();
  press(15);
  press(15);
  assert.equal(padResumes, 0, "the D-pad moves between buttons");
  press(0);
  assert.equal(left, 1, "A presses the button in focus");
  assert.equal(padResumes, 0);
  press(9);
  assert.equal(padResumes, 1, "Start resumes");
  assert.equal(isPausable(), true);
});
