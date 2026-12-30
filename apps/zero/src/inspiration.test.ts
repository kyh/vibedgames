import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { prepareInspiration } from "./inspiration.ts";
import { createConsoleReporter } from "./reporter.ts";
import { blackboard, initWorkspace, loadState } from "./state.ts";
import { newGame } from "./state.test-utils.ts";
import { libraryDir } from "./steam-library.ts";
import { startSteam, storeItem, tempDir } from "./steam.test-utils.ts";

const wishlist = "https://store.steampowered.com/wishlist/profiles/76561190000000001";

const game = (t: TestContext) => {
  const bb = blackboard(tempDir(t));

  return { bb, reporter: createConsoleReporter(), state: initWorkspace(bb, newGame({ wishlist })) };
};

test("a picked game's media is downloaded once for every game Zero makes", async (t) => {
  const library = tempDir(t);

  const { hosts, requests } = await startSteam(t, [storeItem(10, "Ten")]);
  const first = game(t);

  assert.equal(await prepareInspiration(first, { hosts, library }), null);
  assert.deepEqual(loadState(first.bb).inspiration, { appid: 10, name: "Ten" });

  const dir = libraryDir(10, library);
  const page = readFileSync(path.join(dir, "game.md"), "utf-8");

  assert.deepEqual(readdirSync(dir).toSorted(), [
    "art.jpg",
    "game.md",
    "screenshot-1.jpg",
    "screenshot-2.jpg",
    "trailer-1.mp4",
    "trailer-2.mp4",
  ]);
  assert.match(page, /Pitch: Play Ten\nTags: Cozy, Roguelike/u);
  assert.match(page, /trailer-1\.mp4: the full trailer "Gameplay", with sound, 6 seconds/u);

  const downloads = () => requests.filter((url) => /^\/(?:images|videos)\//u.test(url)).length;

  const once = downloads();

  assert.equal(await prepareInspiration(game(t), { hosts, library }), null);
  assert.equal(downloads(), once);
});

test("a resume keeps its game and needs no Steam", async (t) => {
  const library = tempDir(t);

  const first = game(t);
  const { hosts } = await startSteam(t, [storeItem(10, "Ten")]);
  const down = await startSteam(t, [], () => ({ status: 503, text: "" }));

  await prepareInspiration(first, { hosts, library });

  const resumed = { ...first, state: loadState(first.bb) };

  assert.equal(await prepareInspiration(resumed, { hosts: down.hosts, library }), null);
  assert.equal(resumed.state.inspiration?.name, "Ten");
  assert.match((await prepareInspiration(game(t), { hosts: down.hosts, library })) ?? "", /503/u);
});

test("a stop or a failure during the download leaves nothing in the library", async (t) => {
  const library = tempDir(t);

  const stop = new AbortController();

  const stopped = await startSteam(t, [storeItem(10, "Ten")], (url) => {
    if (url.pathname.startsWith("/images/")) {
      stop.abort();
    }

    return null;
  });

  const broken = await startSteam(t, [storeItem(10, "Ten")], (url) =>
    url.pathname.endsWith("ss_2.1920x1080.jpg") ? { status: 500, text: "" } : null,
  );

  const { hosts } = stopped;

  assert.equal(await prepareInspiration(game(t), { hosts, signal: stop.signal, library }), null);
  assert.match((await prepareInspiration(game(t), { hosts: broken.hosts, library })) ?? "", /500/u);
  assert.equal(existsSync(libraryDir(10, library)), false);
  assert.deepEqual(readdirSync(library), []);
});

test("a file that Steam no longer has is left out", async (t) => {
  const library = tempDir(t);

  const { hosts } = await startSteam(t, [storeItem(10, "Ten")], (url) =>
    url.pathname.endsWith("ss_2.1920x1080.jpg") ? { status: 404, text: "" } : null,
  );

  assert.equal(await prepareInspiration(game(t), { hosts, library }), null);
  assert.doesNotMatch(
    readFileSync(path.join(libraryDir(10, library), "game.md"), "utf-8"),
    /screenshot-2/u,
  );
});
