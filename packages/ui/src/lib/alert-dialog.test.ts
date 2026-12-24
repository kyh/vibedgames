import assert from "node:assert/strict";
import { once } from "node:events";
import { describe, it } from "node:test";

import { alertDialog, alertDialogStore } from "./alert-dialog.ts";

const shown = () => {
  const { open, pending, title } = alertDialogStore.getSnapshot();

  return { open, pending, title };
};

describe("alertDialog", () => {
  it("stays open while its action runs, then closes", async () => {
    const work = new EventTarget();

    alertDialog.open("Delete one?", {
      action: {
        onClick: async () => {
          await once(work, "done");
        },
      },
    });

    const chosen = alertDialogStore.choose("action");
    assert.deepEqual(shown(), { open: true, pending: "action", title: "Delete one?" });

    work.dispatchEvent(new Event("done"));
    await chosen;
    assert.deepEqual(shown(), { open: false, pending: null, title: "Delete one?" });
  });

  it("leaves a newer dialog open and locked when an older one's action finishes late", async () => {
    const first = new EventTarget();
    const second = new EventTarget();

    alertDialog.open("Delete one?", {
      action: {
        onClick: async () => {
          await once(first, "done");
        },
      },
    });
    const older = alertDialogStore.choose("action");

    alertDialog.open("Delete two?", {
      action: {
        onClick: async () => {
          await once(second, "done");
        },
      },
    });
    assert.deepEqual(shown(), { open: true, pending: null, title: "Delete two?" });
    const newer = alertDialogStore.choose("action");

    first.dispatchEvent(new Event("done"));
    await older;
    assert.deepEqual(shown(), { open: true, pending: "action", title: "Delete two?" });

    second.dispatchEvent(new Event("done"));
    await newer;
    assert.deepEqual(shown(), { open: false, pending: null, title: "Delete two?" });
  });

  it("runs one button's work once, however often either is pressed", async () => {
    const work = new EventTarget();
    const ran: string[] = [];

    alertDialog.open("Delete one?", {
      action: {
        onClick: async () => {
          ran.push("action");
          await once(work, "done");
        },
      },
      cancel: {
        onClick: () => {
          ran.push("cancel");
        },
      },
    });

    const chosen = alertDialogStore.choose("action");
    await alertDialogStore.choose("action");
    await alertDialogStore.choose("cancel");
    work.dispatchEvent(new Event("done"));
    await chosen;
    await alertDialogStore.choose("action");

    assert.deepEqual(ran, ["action"]);
  });
});
