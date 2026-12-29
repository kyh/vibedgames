import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanView } from "../src/viewer.ts";
import { layoutStore, panelVisibility, setPanel } from "../src/layout.ts";

test("reset clears all three saved positions and widths for only the selected game", () => {
  const entries = new Map<string, string>();

  const storage = () => ({
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
  });

  const game = () => layoutStore("/play", "One", storage);
  const other = layoutStore("/play", "Two", storage);
  const moved = { x: 45, y: -23, width: 340 };
  const prefs = setPanel(new URLSearchParams(), false, "left", false);
  prefs.set("section:Stage", "collapsed");
  game().saveVisibility(prefs);
  other.saveVisibility(prefs);
  assert.deepEqual(game().visibility().toString(), prefs.toString());
  game().write("left", moved);
  game().write("right", moved);
  game().write("bottom", { x: 23, y: -60, width: 910 });
  other.write("left", moved);
  entries.set("baseline", "keep");
  assert.deepEqual(game().read("left"), moved);
  assert.equal(game().read("bottom").width, 910);
  assert.equal(game().reset(), true);
  assert.deepEqual(game().read("left"), { x: 0, y: 0 });
  assert.deepEqual(game().read("right"), { x: 0, y: 0 });
  assert.deepEqual(game().read("bottom"), { x: 0, y: 0 });
  assert.deepEqual(other.read("left"), moved);
  assert.equal(entries.get("baseline"), "keep");
  assert.equal(game().visibility().size, 0);
  assert.equal(other.visibility().toString(), prefs.toString());
  assert.equal(entries.size, 3);
});

test("blocked browser storage leaves the default layout available", () => {
  const game = layoutStore("/play", "One", () => {
    throw new Error("Blocked");
  });

  assert.deepEqual(game.read("bottom"), { x: 0, y: 0 });
  assert.equal(game.reset(), false);
});

test("desktop panels and mobile drawers retain independent visibility", () => {
  const defaults = new URLSearchParams();
  assert.deepEqual(panelVisibility(defaults, false), { left: true, right: true, bottom: true });
  assert.deepEqual(panelVisibility(defaults, true), { left: false, right: false, bottom: true });
  const desktop = setPanel(setPanel(defaults, false, "left", false), false, "bottom", false);
  const mobile = setPanel(setPanel(desktop, true, "right", true), true, "left", true);
  assert.deepEqual(panelVisibility(mobile, true), { left: true, right: false, bottom: true });
  assert.deepEqual(panelVisibility(mobile, false), { left: false, right: true, bottom: false });
  assert.equal(setPanel(mobile, true, "left", false).toString(), desktop.toString());
});

test("automated viewers omit controls unless the URL explicitly requests them", () => {
  assert.equal(cleanView(new URLSearchParams(), false), false);
  assert.equal(cleanView(new URLSearchParams(), true), true);
  assert.equal(cleanView(new URLSearchParams("ui=0"), false), true);
  assert.equal(cleanView(new URLSearchParams("ui=1"), true), false);
});
