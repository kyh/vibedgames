import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";

import { createTestApp } from "tui";

import { defaultWorkspaceLabel, deriveSlug } from "../config.ts";
import { PRIVATE_WISHLIST } from "../steam-wishlist.ts";
import { createApp } from "./app.ts";
import type { AppController, SetupForm } from "./controller.ts";
import { TuiStore } from "./store.ts";
import type { Snapshot } from "./store.ts";

const prefill: SetupForm = {
  dir: "",
  idea: "",
  model: "claude-fable-5",
  runner: "claude",
  slug: "",
  useSteam: true,
};

const open = (store = new TuiStore(), columns = 120, rows = 40) => {
  const calls: unknown[][] = [];

  const record =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push([name, ...args]);
    };

  const controller: AppController = {
    approve: record("approve"),
    connectSteam: record("connectSteam"),
    continueNow: record("continueNow"),
    defaultDirLabel: defaultWorkspaceLabel,
    expandPath: (raw) => path.resolve(raw),
    previewSlug: (form) =>
      deriveSlug({
        dir: form.dir || undefined,
        idea: form.idea || undefined,
        slug: form.slug || undefined,
      }),
    quit: record("quit"),
    redirect: record("redirect"),
    resume: record("resume"),
    stop: record("stop"),
    stopAtRelease: record("stopAtRelease"),
    submitSetup: record("submitSetup"),
    togglePause: record("togglePause"),
  };

  const app = createTestApp({ ...createApp({ controller, prefill, store }), columns, rows });

  app.settle();

  return { app, calls, store };
};

const dashboard = (patch: Partial<Snapshot> = {}) => {
  const store = new TuiStore();

  store.set({ directive: "go faster", running: true, screen: "dashboard", ...patch });

  for (let i = 0; i < 80; i += 1) {
    store.push("info", `line ${i}`);
  }

  return open(store, 130, 40);
};

describe("setup screen", () => {
  it("submits what was typed, from ENTER in a one-line field", () => {
    const { app, calls } = open();

    app.type("~/games/moon");
    app.press("tab");
    app.type("a fishing rpg");
    app.press("enter");
    app.type("on the moon");
    app.press("tab");
    app.type("moon-fish");
    app.press("enter");

    assert.deepEqual(calls, [
      [
        "submitSetup",
        {
          dir: "~/games/moon",
          idea: "a fishing rpg\non the moon",
          model: "claude-fable-5",
          runner: "claude",
          slug: "moon-fish",
          useSteam: true,
        },
      ],
    ]);
  });

  it("cycles the model with the arrows on the MODEL field and submits it with ENTER", () => {
    const { app, calls } = open();

    app.press("shift+tab");
    app.press("shift+tab");
    assert.ok(app.find("fable"));
    app.press("down");
    assert.ok(app.find("claude-opus-4-8"));
    app.press("enter");

    assert.deepEqual(calls, [
      [
        "submitSetup",
        {
          dir: "",
          idea: "",
          model: "claude-opus-4-8",
          runner: "claude",
          slug: "",
          useSteam: true,
        },
      ],
    ]);
  });

  it("signs in from the STEAM WISHLIST field, then turns the wishlist off for one game", () => {
    const { app, calls, store } = open();

    app.press("shift+tab");
    assert.ok(app.find("not connected"));
    assert.ok(app.find("[ENTER] SIGN IN WITH STEAM"));
    app.press("enter");
    assert.deepEqual(calls, [["connectSteam"]]);

    store.set({ steam: { status: "signing-in", url: "http://127.0.0.1:4000" } });
    app.advance(100);
    assert.ok(app.find("or open http://127.0.0.1:4000"));

    store.set({
      steam: { account: { name: "Kestrel", steamId: "76561190000000001" }, status: "connected" },
    });
    app.advance(100);
    assert.ok(app.find("✓ Kestrel's wishlist"));
    assert.ok(app.find("empty: your wishlist decides"));
    app.press("down");
    assert.ok(app.find("not used for this game"));
    app.press("enter");

    assert.deepEqual(calls.at(-1), [
      "submitSetup",
      {
        dir: "",
        idea: "",
        model: "claude-fable-5",
        runner: "claude",
        slug: "",
        useSteam: false,
      },
    ]);
  });

  it("says why a Steam sign-in failed", () => {
    const store = new TuiStore();

    store.set({ steam: { error: "Steam sign-in was cancelled.", status: "off" } });

    const { app } = open(store);

    assert.ok(app.find("Steam sign-in was cancelled."));
  });

  it("shows every field on a 24-row terminal", () => {
    const { app } = open(new TuiStore(), 80, 24);

    for (const label of [
      "FOLDER",
      "INSTRUCTIONS",
      "SLUG",
      "MODEL",
      "STEAM WISHLIST",
      "use your Steam wishlist",
    ]) {
      assert.ok(app.find(label), label);
    }
  });

  it("moves between one-line fields with the arrows, but not out of INSTRUCTIONS", () => {
    const { app } = open();

    app.press("down");
    assert.ok(app.find("[ENTER] NEW LINE"));
    app.press("down");
    assert.ok(app.find("[ENTER] NEW LINE"));
    app.press("tab");
    assert.ok(app.find("[ENTER] START"));
  });

  it("shows the slug the form resolves to", () => {
    const { app } = open();

    app.press("tab");
    app.type("neon samurai slasher");
    assert.ok(app.find("auto: neon-samurai-slasher.vibedgames.com"));
  });

  it("shows the store's setup error", () => {
    const store = new TuiStore();

    store.set({ setupError: "That folder is empty" });

    const { app } = open(store);

    assert.ok(app.find("✘ That folder is empty"));
  });

  it("fits a failed wishlist's error on a 24-row terminal", () => {
    const store = new TuiStore();

    store.set({ setupError: `Describe the game in INSTRUCTIONS. ${PRIVATE_WISHLIST}` });

    const { app } = open(store, 80, 24);

    for (const label of [
      "INSTRUCTIONS",
      "STEAM WISHLIST",
      "✘ Describe the game",
      "edit/settings.",
    ]) {
      assert.ok(app.find(label), label);
    }
  });

  it("quits on ESC and on Ctrl+C", () => {
    const { app, calls } = open();

    app.press("escape");
    app.press("ctrl+c");
    assert.deepEqual(calls, [["quit"], ["quit"]]);
  });
});

describe("dashboard", () => {
  it("maps each key to its action", () => {
    const { app, calls } = dashboard();

    for (const key of ["a", "s", "S", "p", "enter", "q", "ctrl+c"]) {
      app.press(key);
    }

    assert.deepEqual(calls, [
      ["approve"],
      ["stop"],
      ["stopAtRelease"],
      ["togglePause"],
      ["resume"],
      ["quit"],
      ["quit"],
    ]);
  });

  it("continues an open checkpoint on ENTER", () => {
    const { app, calls } = dashboard({
      checkpoint: { deadline: Date.now() + 30_000, message: "Is the dash too floaty?" },
    });

    assert.ok(app.find("CHECKPOINT Is the dash too floaty?"));
    app.press("enter");
    assert.deepEqual(calls, [["continueNow"]]);
  });

  it("steers from the current directive, and keys type into it while it's open", () => {
    const { app, calls } = dashboard();

    app.press("i");
    assert.ok(app.find("STEER THE AGENT"));
    app.type(" and quit");
    app.press("ctrl+c");
    app.press("enter");

    assert.deepEqual(calls, [["redirect", "go faster and quit"]]);
    assert.equal(app.find("STEER THE AGENT"), null);
  });

  it("closes the steering box on ESC without redirecting", () => {
    const { app, calls } = dashboard();

    app.press("i");
    app.press("escape");
    assert.equal(app.find("STEER THE AGENT"), null);
    assert.deepEqual(calls, []);
  });

  it("follows the feed's end, and scrolls back with the arrows and page keys", () => {
    const { app } = dashboard();

    assert.ok(app.find("line 79"));
    app.press("pageup");
    assert.equal(app.find("line 79"), null);
    app.press("pagedown");
    assert.ok(app.find("line 79"));
    app.press("up");
    assert.equal(app.find("line 79"), null);
    app.press("down");
    assert.ok(app.find("line 79"));
  });
});
