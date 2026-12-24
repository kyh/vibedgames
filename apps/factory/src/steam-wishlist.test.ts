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

import type { JsonObject, JsonValue } from "./json.ts";
import { countWishlist, pullWishlist } from "./steam-wishlist.ts";
import { startSteam, STEAM_ID } from "./steam.test-utils.ts";
import type { SteamReply } from "./steam.test-utils.ts";

const account = { name: "Kestrel", steamId: STEAM_ID };

const item = (appid: number, name: string, extra: JsonObject = {}) => ({
  appid,
  assets: {
    asset_url_format: `steam/apps/${appid}/\${FILENAME}?t=1`,
    library_capsule: "abc/library_capsule.jpg",
  },
  basic_info: { short_description: `Play\n${name}` },
  name,
  screenshots: {
    all_ages_screenshots: [1, 2, 3, 4].map((n) => ({
      filename: `steam/apps/${appid}/ss_${n}.jpg?t=1`,
    })),
    mature_content_screenshots: [{ filename: `steam/apps/${appid}/ss_mature.jpg?t=1` }],
  },
  success: 1,
  tags: [{ tagid: 1 }, { tagid: 2 }],
  trailers: {
    highlights: [
      {
        microtrailer: [
          { filename: "7/micro.webm", type: "video/webm" },
          { filename: "7/micro.mp4", type: "video/mp4" },
        ],
      },
    ],
  },
  type: 0,
  visible: true,
  ...extra,
});

const setup = async (t: TestContext, wishlist: JsonValue[], store: JsonValue[]) => {
  const root = mkdtempSync(path.join(tmpdir(), "steam-"));

  t.after(() => {
    rmSync(root, { force: true, recursive: true });
  });

  const answers = new Map<string, JsonObject>([
    ["/api/IStoreBrowseService/GetItems/v1/", { store_items: store }],
    [
      "/api/IStoreService/GetTagList/v1/",
      {
        tags: [
          { name: "Roguelike", tagid: 1 },
          { name: "Cozy", tagid: 2 },
        ],
      },
    ],
    ["/api/IWishlistService/GetWishlist/v1/", wishlist.length > 0 ? { items: wishlist } : {}],
  ]);

  const reply: (url: URL) => SteamReply = (url) => {
    const response = answers.get(url.pathname);

    if (response !== undefined) {
      return { json: { response } };
    }

    return url.pathname.includes("/images/steam/apps/20/ss_2")
      ? { status: 404, text: "gone" }
      : { jpeg: url.pathname };
  };

  return { dir: path.join(root, "steam"), hosts: await startSteam(t, reply) };
};

test("lists the most wanted games first with their media, and leaves out what is no fit", async (t) => {
  const { dir, hosts } = await setup(
    t,
    [
      { appid: 10, date_added: 5, priority: 0 },
      { appid: 20, date_added: 1, priority: 2 },
      { appid: 30, date_added: 9, priority: 0 },
      { appid: 40, date_added: 1, priority: 1 },
      { appid: 50, date_added: 1, priority: 3 },
      { appid: 60, date_added: 1, priority: 4 },
    ],
    [
      item(10, "Ten"),
      item(20, "Twenty"),
      item(30, "Thirty"),
      item(40, "Forty"),
      item(50, "Soundtrack", { type: 4 }),
      item(60, "Adults", { content_descriptorids: [3] }),
    ],
  );

  mkdirSync(dir);
  writeFileSync(path.join(dir, "stale.jpg"), "old");
  assert.equal(await pullWishlist(account, dir, { hosts }), 4);

  const list = readFileSync(path.join(dir, "wishlist.md"), "utf-8");

  assert.deepEqual(
    [...list.matchAll(/^## (?<name>.*)$/gmu)].map((match) => match.groups?.name),
    ["Forty", "Twenty", "Thirty", "Ten"],
  );
  assert.match(list, /Recurring tags: Roguelike \(4\), Cozy \(4\)/u);
  assert.match(list, /Pitch: Play Forty/u);
  assert.match(list, /Key art: 40-art\.jpg/u);
  assert.match(list, /Screenshot: 40-3\.jpg/u);
  assert.match(list, /Screenshot: http.*\/steam\/apps\/20\/ss_2\.1920x1080\.jpg\?t=1/u);
  assert.match(list, /Motion clip: http.*\/videos\/7\/micro\.mp4/u);
  assert.doesNotMatch(list, /mature|40-4/u);
  assert.equal(
    readFileSync(path.join(dir, "40-art.jpg"), "utf-8"),
    "/images/steam/apps/40/abc/library_capsule.jpg",
  );
  assert.equal(readdirSync(dir).length, 1 + 4 * 4 - 1);
});

test("an empty or private wishlist leaves nothing behind", async (t) => {
  const { dir, hosts } = await setup(t, [], []);

  assert.equal(await countWishlist(account, hosts), 0);
  assert.equal(await pullWishlist(account, dir, { hosts }), 0);
  assert.equal(existsSync(dir), false);
});

test("Steam being down keeps the references from the last pull", async (t) => {
  const { dir } = await setup(t, [], []);
  const hosts = await startSteam(t, () => ({ status: 503, text: "" }));

  mkdirSync(dir);
  writeFileSync(path.join(dir, "wishlist.md"), "kept");
  await assert.rejects(pullWishlist(account, dir, { hosts }), /Steam answered 503/u);
  assert.equal(readFileSync(path.join(dir, "wishlist.md"), "utf-8"), "kept");
});
