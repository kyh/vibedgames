import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import type { JsonObject } from "./json.ts";
import { createConsoleReporter } from "./reporter.ts";
import { blackboard, initWorkspace, loadState } from "./state.ts";
import type { AgentState } from "./state.ts";
import { refreshSteamReferences } from "./steam-references.ts";
import { startSteam, STEAM_ID } from "./steam.test-utils.ts";
import type { SteamReply } from "./steam.test-utils.ts";

const kestrel = { name: "Kestrel", steamId: STEAM_ID };
const heron = { name: "Heron", steamId: "76561190000000002" };

const newGame: AgentState = {
  built: false,
  contextDir: null,
  createdAt: "",
  cycle: 0,
  deployUrl: null,
  existingProject: false,
  idea: "",
  iteration: 0,
  lastApproval: null,
  lastPlaytestHead: null,
  model: "",
  phase: "concept",
  phaseFailures: 0,
  runner: "claude",
  shipped: false,
  slug: "game",
  steamId: null,
  totalCostUsd: 0,
  updatedAt: "",
  useSteam: true,
};

const setup = (t: TestContext, seed: Partial<AgentState> = {}) => {
  const root = mkdtempSync(path.join(tmpdir(), "steam-references-"));

  t.after(() => {
    rmSync(root, { force: true, recursive: true });
  });

  const bb = blackboard(root);
  const state = initWorkspace(bb, { ...newGame, ...seed });

  return { bb, game: { bb, reporter: createConsoleReporter(), state } };
};

const store = new Map<string, JsonObject>([
  [
    "/api/IStoreBrowseService/GetItems/v1/",
    {
      store_items: [
        {
          appid: 10,
          assets: { asset_url_format: "apps/10/art.jpg", library_capsule: "art.jpg" },
          name: "Ten",
          success: 1,
          type: 0,
          visible: true,
        },
      ],
    },
  ],
  ["/api/IStoreService/GetTagList/v1/", {}],
  ["/api/IWishlistService/GetWishlist/v1/", { items: [{ appid: 10 }] }],
]);

const open: (url: URL) => SteamReply = (url) => {
  const response = store.get(url.pathname);

  return response === undefined ? { jpeg: "art" } : { json: { response } };
};

const down = () => ({ status: 503, text: "" });

test("with Steam down, a profile keeps its own references and drops another profile's", async (t) => {
  const { bb, game } = setup(t);

  assert.equal(
    await refreshSteamReferences(game, kestrel, { hosts: await startSteam(t, open) }),
    null,
  );

  const hosts = await startSteam(t, down);
  const pulled = readFileSync(bb.wishlist, "utf-8");

  assert.match(pulled, /wishlist of Kestrel/u);
  assert.match((await refreshSteamReferences(game, kestrel, { hosts })) ?? "", /503/u);
  assert.equal(readFileSync(bb.wishlist, "utf-8"), pulled);

  const resumed = { ...game, state: loadState(bb) };

  assert.match((await refreshSteamReferences(resumed, heron, { hosts })) ?? "", /503/u);
  assert.equal(existsSync(bb.wishlist), false);
});

test("a game that left the wishlist out stays without it", async (t) => {
  const { bb, game } = setup(t, { useSteam: false });

  mkdirSync(bb.steam);
  writeFileSync(bb.wishlist, "old");

  const resumed = { ...game, state: loadState(bb) };

  await refreshSteamReferences(resumed, kestrel, { hosts: await startSteam(t, open) });
  assert.equal(existsSync(bb.steam), false);
});

test("a stop during the pull asks Steam for nothing more and keeps the last whole one", async (t) => {
  const { bb, game } = setup(t, { steamId: STEAM_ID });
  const stop = new AbortController();
  const images: string[] = [];

  mkdirSync(bb.steam);
  writeFileSync(bb.wishlist, "whole");

  const hosts = await startSteam(t, (url) => {
    if (url.pathname.startsWith("/images/")) {
      images.push(url.pathname);
      stop.abort();
    }

    return open(url);
  });

  assert.equal(await refreshSteamReferences(game, kestrel, { hosts, signal: stop.signal }), null);
  assert.equal(images.length, 1);
  assert.equal(readFileSync(bb.wishlist, "utf-8"), "whole");
  assert.deepEqual(readdirSync(bb.steam), ["wishlist.md"]);
  assert.equal(existsSync(`${bb.steam}.partial`), false);
});
