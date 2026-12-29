import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanView } from "../src/viewer.ts";
import { layoutStore, panelVisibility, setPanel, sizes } from "../src/layout.ts";

test("reset clears saved panel sizes for only the selected game", () => {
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
  const prefs = setPanel(new URLSearchParams(), false, "left", false);
  prefs.set("section:Stage", "collapsed");
  game().saveVisibility(prefs);
  other.saveVisibility(prefs);
  assert.deepEqual(game().visibility().toString(), prefs.toString());
  game().write("left", 340);
  game().write("right", 9000);
  game().write("bottom", 180);
  other.write("left", 340);
  entries.set("baseline", "keep");
  assert.equal(game().read("left"), 340);
  assert.equal(game().read("right"), sizes.right.max);
  assert.equal(game().read("bottom"), 180);
  assert.equal(game().reset(), true);
  assert.equal(game().read("left"), sizes.left.initial);
  assert.equal(game().read("right"), sizes.right.initial);
  assert.equal(game().read("bottom"), sizes.bottom.initial);
  assert.equal(other.read("left"), 340);
  assert.equal(entries.get("baseline"), "keep");
  assert.equal(game().visibility().size, 0);
  assert.equal(other.visibility().toString(), prefs.toString());
  assert.equal(entries.size, 3);
});

test("blocked browser storage leaves the default layout available", () => {
  const game = layoutStore("/play", "One", () => {
    throw new Error("Blocked");
  });

  assert.equal(game.read("bottom"), sizes.bottom.initial);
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
