import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { MultiplayerClient } from "../src/client.ts";
import { defaultHost, isOfflineRequested } from "../src/server.ts";

const openPage = (search: string) => {
  Object.defineProperty(globalThis, "location", { configurable: true, value: { search } });
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "location");
  Reflect.deleteProperty(globalThis, "ytgame");
});

test("a game that names no server gets the Vibedgames one", () => {
  assert.equal(defaultHost(), "https://party.vibedgames.com");
});

test("?offline keeps a page off the server, and only an explicit 0 lets it dial", () => {
  assert.equal(isOfflineRequested(), false, "no page at all");

  for (const [search, offline] of [
    ["", false],
    ["?offline", true],
    ["?offline=1", true],
    ["?offline=0", false],
  ] as const) {
    openPage(search);
    assert.equal(isOfflineRequested(), offline, search);
  }
});

test("a client on an offline page never dials, whatever the game passed", () => {
  openPage("?offline=1");
  const client = new MultiplayerClient({ offline: false, room: "offline-page" });
  assert.equal(client.connectionStatus, "offline");
  client.destroy();
});

test("a YouTube Playables page never dials", () => {
  Object.defineProperty(globalThis, "ytgame", {
    configurable: true,
    value: { IN_PLAYABLES_ENV: true },
  });
  assert.equal(isOfflineRequested(), true);
});
