import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { createTestApp } from "tui";

import { defaultWorkspaceLabel } from "../config.ts";
import { openStore } from "../orchestrator/store.ts";
import type { Store } from "../orchestrator/store.ts";
import { projectView } from "../orchestrator/view.ts";
import type { ProjectView } from "../orchestrator/view.ts";
import type { RunSetup } from "../reporter.ts";
import { createApp } from "./app.ts";
import type { AppController, SetupForm } from "./controller.ts";
import { TuiSink } from "./sink.ts";
import { TuiStore } from "./store.ts";
import type { Snapshot } from "./store.ts";

const prefill: SetupForm = { dir: "", seed: { from: "description", text: "" } };

const open = (store = new TuiStore(), columns = 120, rows = 40) => {
  const calls: unknown[][] = [];

  const record =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push([name, ...args]);
    };

  const controller: AppController = {
    approve: record("approve"),
    defaultDirLabel: defaultWorkspaceLabel,
    expandPath: (raw) => path.resolve(raw),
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

const setup: RunSetup = {
  autoDeploy: false,
  contextDir: null,
  existingProject: false,
  guarded: false,
  hasContext: false,
  idea: "a fishing game",
  maxCycles: 0,
  model: "gpt-6.3-astra",
  named: true,
  noShip: false,
  repoRoot: null,
  runner: "codex",
  slug: "tide",
  workspace: "",
};

const begin = (game: Store, id: number) => {
  game.updateThread(id, { started: new Date().toISOString(), state: "working" });
};

const studio = () => {
  const { app, store } = open(undefined, 130, 40);
  const game = openStore(mkdtempSync(path.join(tmpdir(), "zero-app-")));

  game.addMessage({ author: "user", body: "a fishing game", thread: 0 });

  const sink = new TuiSink(store);

  const show = (now: Partial<Pick<ProjectView, "ready" | "thinking">> = {}) => {
    sink.projectChanged(projectView(game, { limit: 3, ready: false, thinking: false, ...now }));
    app.press("right");
  };

  return { app, game, show, sink };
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
  it("submits the folder and the description", () => {
    const { app, calls } = open();

    app.type("~/games/moon");
    app.press("tab");
    app.press("tab");
    app.type("a fishing rpg");
    app.press("enter");
    app.type("on the moon");
    app.press("tab");
    app.press("enter");

    assert.deepEqual(calls, [
      [
        "submitSetup",
        { dir: "~/games/moon", seed: { from: "description", text: "a fishing rpg\non the moon" } },
      ],
    ]);
  });

  it("switches to a wishlist link, and keeps the description for the way back", () => {
    const { app, calls } = open();
    const link = "https://store.steampowered.com/wishlist/id/kestrel";

    app.press("tab");
    app.press("tab");
    app.type("a fishing rpg");
    app.press("shift+tab");
    assert.ok(app.find("[←→] SWITCH"));
    app.press("right");
    assert.ok(app.find("● Steam wishlist"));
    assert.ok(app.find("WISHLIST LINK"));
    assert.equal(app.find("INSTRUCTIONS"), null);
    app.press("tab");
    app.type(link);
    app.press("enter");
    assert.deepEqual(calls, [["submitSetup", { dir: "", seed: { from: "wishlist", link } }]]);

    app.press("shift+tab");
    app.press("left");
    assert.ok(app.find("a fishing rpg"));
  });

  it("fits the form and a long error on a 24-row terminal", () => {
    const store = new TuiStore();

    store.set({ setupError: `${"The wishlist is private. ".repeat(8)}The end.` });

    const { app } = open(store, 80, 24);

    for (const label of ["VIBEDGAMES ZERO", "FOLDER", "START FROM", "INSTRUCTIONS", "The end."]) {
      assert.ok(app.find(label), label);
    }
  });

  it("moves between one-line fields with the arrows, but not out of INSTRUCTIONS", () => {
    const { app } = open();

    app.press("down");
    app.press("down");
    assert.ok(app.find("[ENTER] NEW LINE"));
    app.press("down");
    assert.ok(app.find("[ENTER] NEW LINE"));
    app.press("tab");
    assert.ok(app.find("[ENTER] START"));
  });

  it("shows the store's setup error", () => {
    const store = new TuiStore();

    store.set({ setupError: "That folder is empty" });

    const { app } = open(store);

    assert.ok(app.find("✘ That folder is empty"));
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

  it("shows Zero's words, who does what, and the threads, with nobody at the keyboard", () => {
    const { app, game, show, sink } = studio();

    sink.start(setup);
    show({ thinking: true });
    assert.ok(app.find("⟶ a fishing game"));
    assert.ok(app.find("🎬 zero — deciding what comes next"));

    game.addMessage({ author: "zero", body: "Building the harpoon.", thread: 0 });
    game.addThread({ goal: "", role: "engineer", title: "Harpoon" });
    game.addThread({ goal: "", role: "artist", title: "Fish" });
    game.addThread({ goal: "", role: "qa", title: "Play it" });
    begin(game, 1);
    show();
    sink.activity(1, { detail: "npm run build", kind: "tool", name: "shell" });
    show();

    for (const label of [
      "PHASE BUILD",
      "◆ Building the harpoon.",
      "▶ 🛠️ engineer — Harpoon · t1",
      "engineer t1  ⚙ shell · npm run build",
      "▸ [engineer] Harpoon",
      "○ [artist] Fish",
      "🛠️ engineer — Harpoon",
      "0:00 · 1 events",
    ]) {
      assert.ok(app.find(label), label);
    }

    begin(game, 2);
    show();
    assert.ok(app.find("PHASE BUILD + ASSETS"));
    assert.ok(app.find("2/3 agents"));

    game.updateThread(1, { state: "idle" });
    game.updateThread(2, { state: "failed" });
    show({ ready: true });

    for (const label of [
      "✔ engineer done — Harpoon",
      "✘ artist failed — Fish",
      "✓ [engineer] Harpoon",
      "1/3 DONE",
      "READY TO PUBLISH — [A] approves this build",
    ]) {
      assert.ok(app.find(label), label);
    }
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
