import { z } from "zod";

import { storeGames } from "./steam-store.ts";
import type { StoreGame } from "./steam-store.ts";
import { steamHosts, steamJson, steamText } from "./steam-web.ts";
import type { SteamOptions } from "./steam-web.ts";

const LOOKED_UP_AT_ONCE = 50;

const wishlistSchema = z.object({
  response: z.object({ items: z.array(z.object({ appid: z.number() })).default([]) }),
});

export const WISHLIST_EXAMPLE = "https://store.steampowered.com/wishlist/id/<name>";

const EMPTY_WISHLIST =
  'Steam shows no games on this wishlist: it is empty or private. To share it, set "Game details" to Public at https://steamcommunity.com/my/edit/settings.';

const STORE_LINK =
  /^(?:https?:\/\/)?store\.steampowered\.com\/wishlist\/(?<kind>id|profiles)\/(?<key>[\w-]+)/iu;

const PROFILE_LINK =
  /^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(?<kind>id|profiles)\/(?<key>[\w-]+)/iu;

const PROFILE_ID = /<steamID64>(?<value>\d{17})<\/steamID64>/u;

const ownerIn = (link: string) => {
  const found = STORE_LINK.exec(link.trim())?.groups ?? PROFILE_LINK.exec(link.trim())?.groups;

  return found?.kind === undefined || found.key === undefined
    ? null
    : { key: found.key, kind: found.kind.toLowerCase() };
};

/** Why `link` can't lead to a wishlist, or null when it can. A profile link counts too. */
export const wishlistLinkProblem = (link: string) =>
  ownerIn(link) === null ? `Paste a Steam wishlist link, like ${WISHLIST_EXAMPLE}.` : null;

const ownerId = async (link: string, options: SteamOptions) => {
  const owner = ownerIn(link);

  if (owner === null) {
    throw new Error(`"${link}" is not a Steam wishlist link, like ${WISHLIST_EXAMPLE}.`);
  }

  if (owner.kind === "profiles") {
    return owner.key;
  }

  const xml = await steamText(`${steamHosts(options).community}/id/${owner.key}/?xml=1`, options);
  const steamId = PROFILE_ID.exec(xml)?.groups?.value;

  if (steamId === undefined) {
    throw new Error(`Steam has no profile named "${owner.key}". Check the wishlist link.`);
  }

  return steamId;
};

const shuffled = (appIds: number[]) => {
  const pool = [...appIds];

  for (let last = pool.length - 1; last > 0; last -= 1) {
    const other = Math.floor(Math.random() * (last + 1));
    const kept = pool[last] ?? 0;

    pool[last] = pool[other] ?? 0;
    pool[other] = kept;
  }

  return pool;
};

const firstUsable: (appIds: number[], options: SteamOptions) => Promise<StoreGame | null> = async (
  appIds,
  options,
) => {
  if (appIds.length === 0) {
    return null;
  }

  const [game] = await storeGames(appIds.slice(0, LOOKED_UP_AT_ONCE), options);

  return game ?? (await firstUsable(appIds.slice(LOOKED_UP_AT_ONCE), options));
};

/** One game at random from the wishlist at `link`. Throws, saying why, when there is none. */
export const pickWishlistGame = async (link: string, options: SteamOptions = {}) => {
  const steamId = await ownerId(link, options);

  const { response } = await steamJson(
    `${steamHosts(options).api}/IWishlistService/GetWishlist/v1/?steamid=${steamId}`,
    wishlistSchema,
    options,
  );

  if (response.items.length === 0) {
    throw new Error(EMPTY_WISHLIST);
  }

  const game = await firstUsable(shuffled(response.items.map((item) => item.appid)), options);

  if (game === null) {
    throw new Error("No game on this wishlist has screenshots to work from.");
  }

  return { appid: game.appid, name: game.name };
};
