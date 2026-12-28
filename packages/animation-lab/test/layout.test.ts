import assert from "node:assert/strict";
import { test } from "node:test";
import { layoutStore } from "../src/layout.ts";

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
  assert.equal(entries.size, 2);
});

test("blocked browser storage leaves the default layout available", () => {
  const game = layoutStore("/play", "One", () => {
    throw new Error("Blocked");
  });

  assert.deepEqual(game.read("bottom"), { x: 0, y: 0 });
  assert.equal(game.reset(), false);
});
