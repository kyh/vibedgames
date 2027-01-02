import assert from "node:assert/strict";
import { test } from "node:test";

import { featuredGames, GAME_CATEGORIES } from "@repo/contract/games/featured-games";
import { browseOutput } from "@repo/contract/games/games-schema";

import { browseGames } from "./browse.ts";

const slugs = (input: Parameters<typeof browseGames>[0]) =>
  browseGames(input).games.map((game) => game.slug);

test("browseGames lists every featured game, in the site's order", () => {
  assert.deepStrictEqual(
    slugs({}),
    featuredGames.map((game) => game.slug),
  );
});

test("browseGames keeps games matching every query word, in any field and any case", () => {
  assert.deepStrictEqual(slugs({ query: "Webcam" }), ["flappy-dragons", "pacman", "pong"]);
  assert.deepStrictEqual(slugs({ query: "3d shooter" }), [
    "paper-rush",
    "skyreavers",
    "strikeforce",
  ]);
  assert.deepStrictEqual(slugs({ query: "  " }), slugs({}));
  assert.deepStrictEqual(slugs({ query: "no such game" }), []);
});

test("browseGames finds a game by words people use for its kind", () => {
  assert.deepStrictEqual(slugs({ query: "fps" }), ["paper-rush", "strikeforce"]);
  assert.deepStrictEqual(slugs({ query: "platformer" }), ["lunerfall"]);
  assert.deepStrictEqual(slugs({ query: "taxi" }), ["crazy-waymo"]);
  assert.deepStrictEqual(slugs({ query: "coop" }), slugs({ category: "co-op" }));
});

test("browseGames puts every category to use, and lists a game under each of its own", () => {
  for (const category of GAME_CATEGORIES) {
    assert.ok(slugs({ category }).length > 1, category);
  }

  for (const category of ["sports", "driving"] as const) {
    assert.ok(slugs({ category }).includes("turbo-tackle"), category);
  }
});

test("browseGames filters by tag, alone or with a query", () => {
  assert.ok(!slugs({ tag: "multiplayer" }).includes("paper-rush"));
  assert.deepStrictEqual(slugs({ query: "pong", tag: "3d" }), ["pong"]);
});

test("browseGames filters by category, alone or with a query", () => {
  assert.deepStrictEqual(slugs({ category: "driving" }), [
    "turbo-tackle",
    "bonk-derby",
    "crazy-waymo",
  ]);
  assert.deepStrictEqual(slugs({ query: "car soccer", tag: "multiplayer" }), ["turbo-tackle"]);
  assert.deepStrictEqual(slugs({ category: "driving", query: "san francisco" }), ["crazy-waymo"]);
  assert.deepStrictEqual(slugs({ category: "shooter", tag: "3d" }), [
    "paper-rush",
    "skyreavers",
    "strikeforce",
  ]);
});

test("browseGames returns what its output schema promises, on absolute URLs", () => {
  const result = browseOutput.parse(browseGames({}));
  const pong = result.games.find((game) => game.slug === "pong");

  assert.strictEqual(pong?.cover_url, "https://www.vibedgames.com/covers/pong.webp");
  assert.strictEqual(pong.play_url, "https://pong.vibedgames.com");
  assert.strictEqual(result.gallery_url, "https://www.vibedgames.com/discover");
});
