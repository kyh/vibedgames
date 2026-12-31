import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { createTestApp } from "tui";

import { openStore } from "../orchestrator/store.ts";
import { projectView } from "../orchestrator/view.ts";
import { createApp } from "./app.ts";
import type { AppController } from "./controller.ts";
import { TuiStore } from "./store.ts";

const open = (columns = 130, rows = 36) => {
  const calls: unknown[][] = [];

  const record =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push([name, ...args]);
    };

  const controller: AppController = {
    approve: record("approve"),
    continueNow: record("continueNow"),
    defaultDirLabel: () => "",
    expandPath: (raw) => raw,
    quit: record("quit"),
    redirect: record("redirect"),
    resume: record("resume"),
    say: record("say"),
    stop: record("stop"),
    stopAtRelease: record("stopAtRelease"),
    submitSetup: record("submitSetup"),
    togglePause: record("togglePause"),
  };

  const game = openStore(mkdtempSync(path.join(tmpdir(), "zero-screen-")));

  game.addMessage({ author: "user", body: "a fishing game", thread: 0 });
  game.addMessage({ author: "zero", body: "On it.", thread: 0 });

  for (const title of ["Harpoon", "Fish"]) {
    game.addThread({ goal: `Make the ${title} good.`, role: "engineer", title });
  }

  game.updateThread(1, { started: new Date().toISOString(), state: "working" });

  const store = new TuiStore();

  store.set({
    project: projectView(game, { limit: 3, ready: true, thinking: false }),
    running: true,
    screen: "dashboard",
  });
  store.pushActivity(1, "tool", "⚙ shell · npm run build");
  game.close();

  const app = createTestApp({
    ...createApp({
      controller,
      prefill: { dir: "", seed: { from: "description", text: "" } },
      store,
    }),
    columns,
    rows,
  });

  app.settle();

  return { app, calls, store };
};

describe("project screen", () => {
  it("shows the conversation and what each thread is doing", () => {
    const { app } = open();

    for (const label of [
      "a fishing game",
      "On it.",
      "WORKING 1",
      "WAITING 1",
      "engineer · 0:00 · ⚙ shell",
      "1 agent working",
      "READY TO PUBLISH",
    ]) {
      assert.ok(app.find(label), label);
    }
  });

  it("sends what is typed to Zero, letters that are keys elsewhere included", () => {
    const { app, calls } = open();

    app.type("apqs");
    app.press("enter");
    app.press("enter");
    assert.deepEqual(calls, [["say", "apqs", 0]]);
  });

  it("opens threads with TAB, writes to the open one, and goes back with ESC", () => {
    const { app, calls } = open();

    app.press("tab");
    assert.ok(app.find("Make the Harpoon good."));
    app.type("slower");
    app.press("enter");
    app.press("tab");
    assert.ok(app.find("Make the Fish good."));
    app.press("escape");
    assert.ok(app.find("On it."));
    assert.deepEqual(calls, [["say", "slower", 1]]);
  });

  it("publishes and stops from the message box, and resumes a stopped game", () => {
    const { app, calls, store } = open();

    app.press("ctrl+p");
    app.press("ctrl+c");
    store.set({ running: false });
    app.press("enter");
    assert.deepEqual(calls, [["approve"], ["quit"], ["resume"]]);
  });

  it("asks again before it publishes a build that did not pass", () => {
    const { app, calls, store } = open();
    const { project } = store.getSnapshot();

    assert.ok(project);
    store.set({ project: { ...project, ready: false } });
    app.press("ctrl+p");
    assert.ok(app.find("^P again publishes anyway"));
    assert.deepEqual(calls, []);
    app.press("ctrl+p");
    assert.deepEqual(calls, [["approve"]]);
  });

  it("keeps the threads in sight on an 80-column terminal", () => {
    const { app } = open(80, 24);

    assert.ok(app.find("t1 Harpoon"));
    assert.ok(app.find("a fishing game"));
    assert.ok(app.find("[^P] PUBLISH"));
  });
});
