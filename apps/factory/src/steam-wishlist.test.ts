import assert from "node:assert/strict";
import { test } from "node:test";

import { pickWishlistGame, wishlistLinkProblem } from "./steam-wishlist.ts";
import { startSteam, storeItem } from "./steam.test-utils.ts";

const LINK = "https://store.steampowered.com/wishlist/id/kestrel/";

test("takes a wishlist link or a profile link, and nothing else", () => {
  for (const link of [
    LINK,
    "store.steampowered.com/wishlist/profiles/76561190000000001/#sort=order",
    " https://steamcommunity.com/id/kestrel/wishlist ",
  ]) {
    assert.equal(wishlistLinkProblem(link), null, link);
  }

  for (const link of ["", "kestrel", "https://store.steampowered.com/app/10", "https://a.b/id/c"]) {
    assert.match(wishlistLinkProblem(link) ?? "", /Paste a Steam wishlist link/u, link);
  }
});

test("picks among the games that can inspire one, and reaches every one of them", async (t) => {
  const { hosts } = await startSteam(t, [
    storeItem(10, "Ten"),
    storeItem(20, "Twenty"),
    storeItem(30, "Soundtrack", { type: 4 }),
    storeItem(40, "Adults", { content_descriptorids: [3] }),
    storeItem(50, "Unseen", { screenshots: {} }),
  ]);

  const picks = await Promise.all(
    Array.from({ length: 60 }, async () => await pickWishlistGame(LINK, { hosts })),
  );

  assert.deepEqual([...new Set(picks.map((game) => game.name))].toSorted(), ["Ten", "Twenty"]);
});

test("says when a wishlist is empty or private, has no usable game, or has no owner", async (t) => {
  const none = await startSteam(t, []);
  const unusable = await startSteam(t, [storeItem(30, "Soundtrack", { type: 4 })]);
  const stranger = "https://store.steampowered.com/wishlist/id/nobody";

  await assert.rejects(pickWishlistGame(LINK, none), /empty or private/u);
  await assert.rejects(pickWishlistGame(LINK, unusable), /No game on this wishlist/u);
  await assert.rejects(pickWishlistGame(stranger, none), /no profile named "nobody"/u);
});
