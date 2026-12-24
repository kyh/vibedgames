import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { path } from "./node-path.ts";

import { z } from "zod";

import type { SteamAccount } from "./steam-account.ts";
import { STEAM, steamFetch, steamJson } from "./steam-web.ts";
import type { SteamHosts } from "./steam-web.ts";

const ASKED = 100;
const LISTED = 40;
const WITH_FILES = 12;
const SCREENSHOTS = 3;
const MAX_IMAGE_BYTES = 8_000_000;
const DOWNLOADS_AT_ONCE = 6;
const SEXUAL_CONTENT = new Set([3, 4]);

interface WishlistItem {
  appid: number;
  date_added: number;
  priority: number;
}

const wishlistItemSchema: z.ZodType<WishlistItem> = z.object({
  appid: z.number(),
  date_added: z.number().default(0),
  priority: z.number().default(0),
});

const wishlistSchema = z.object({
  response: z.object({ items: z.array(wishlistItemSchema).default([]) }),
});

const storeItemSchema = z.object({
  appid: z.number().default(0),
  assets: z
    .object({
      asset_url_format: z.string().default(""),
      header: z.string().default(""),
      library_capsule: z.string().default(""),
    })
    .default({ asset_url_format: "", header: "", library_capsule: "" }),
  basic_info: z.object({ short_description: z.string().default("") }).optional(),
  content_descriptorids: z.array(z.number()).default([]),
  name: z.string().default(""),
  screenshots: z
    .object({ all_ages_screenshots: z.array(z.object({ filename: z.string() })).default([]) })
    .optional(),
  success: z.number().default(0),
  tags: z.array(z.object({ tagid: z.number() })).default([]),
  trailers: z
    .object({
      highlights: z
        .array(
          z.object({
            microtrailer: z.array(z.object({ filename: z.string(), type: z.string() })).default([]),
          }),
        )
        .default([]),
    })
    .optional(),
  type: z.number().default(-1),
  visible: z.boolean().default(false),
});

type StoreItem = z.infer<typeof storeItemSchema>;

const storeSchema = z.object({
  response: z.object({ store_items: z.array(storeItemSchema).default([]) }),
});

const tagsSchema = z.object({
  response: z.object({
    tags: z.array(z.object({ name: z.string(), tagid: z.number() })).default([]),
  }),
});

interface WishlistGame {
  appid: number;
  name: string;
  pitch: string;
  tags: string[];
  images: { label: string; url: string }[];
  clip: string | null;
}

const rank = (priority: number) => (priority > 0 ? priority : Number.MAX_SAFE_INTEGER);

const wishlistAppIds = async (steamId: string, hosts: SteamHosts, signal?: AbortSignal) => {
  const { response } = await steamJson(
    `${hosts.api}/IWishlistService/GetWishlist/v1/?steamid=${steamId}`,
    wishlistSchema,
    signal,
  );

  const items: WishlistItem[] = [...response.items];

  return items
    .toSorted((a, b) => rank(a.priority) - rank(b.priority) || b.date_added - a.date_added)
    .map((item) => item.appid);
};

const oneLine = (value: string) => value.replaceAll(/\s+/gu, " ").trim();

const keyArt = (item: StoreItem, hosts: SteamHosts) => {
  const { asset_url_format: format, header, library_capsule: capsule } = item.assets;
  const file = capsule === "" ? header : capsule;

  return file === "" || format === ""
    ? []
    : [{ label: "art", url: `${hosts.images}/${format.replace(/\$\{FILENAME\}/u, file)}` }];
};

const gameOf = (item: StoreItem, tagNames: Map<number, string>, hosts: SteamHosts) => {
  const screenshots = item.screenshots?.all_ages_screenshots ?? [];
  const clips = item.trailers?.highlights[0]?.microtrailer ?? [];
  const clip = clips.find((entry) => entry.type === "video/mp4");

  const images = screenshots.slice(0, SCREENSHOTS).map((shot, index) => ({
    label: String(index + 1),
    url: `${hosts.images}/${shot.filename.replace(/\.jpg(?=\?|$)/u, ".1920x1080.jpg")}`,
  }));

  return {
    appid: item.appid,
    clip: clip === undefined ? null : `${hosts.videos}/${clip.filename}`,
    images: [...keyArt(item, hosts), ...images],
    name: oneLine(item.name),
    pitch: oneLine(item.basic_info?.short_description ?? ""),
    tags: item.tags.map((tag) => tagNames.get(tag.tagid) ?? "").filter(Boolean),
  } satisfies WishlistGame;
};

const usable = (item: StoreItem) =>
  item.success === 1 &&
  item.visible &&
  item.type === 0 &&
  !item.content_descriptorids.some((id) => SEXUAL_CONTENT.has(id));

const storeGames = async (appIds: number[], hosts: SteamHosts, signal?: AbortSignal) => {
  const request = JSON.stringify({
    context: { country_code: "US", language: "english" },
    data_request: {
      include_assets: true,
      include_basic_info: true,
      include_screenshots: true,
      include_tag_count: 8,
      include_trailers: true,
    },
    ids: appIds.map((appid) => ({ appid })),
  });

  const [store, tags] = await Promise.all([
    steamJson(
      `${hosts.api}/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(request)}`,
      storeSchema,
      signal,
    ),
    steamJson(`${hosts.api}/IStoreService/GetTagList/v1/?language=english`, tagsSchema, signal),
  ]);

  const names = new Map(tags.response.tags.map((tag) => [tag.tagid, tag.name]));
  const byId = new Map(store.response.store_items.map((item) => [item.appid, item]));

  return appIds
    .flatMap((appid) => {
      const item = byId.get(appid);

      return item !== undefined && usable(item) ? [gameOf(item, names, hosts)] : [];
    })
    .slice(0, LISTED);
};

const download = async (url: string, file: string, signal?: AbortSignal) => {
  try {
    const response = await steamFetch(url, { signal });
    const bytes = new Uint8Array(await response.arrayBuffer());

    if (
      !(response.headers.get("content-type") ?? "").startsWith("image/jpeg") ||
      bytes.length === 0 ||
      bytes.length > MAX_IMAGE_BYTES
    ) {
      return false;
    }

    writeFileSync(file, bytes);

    return true;
  } catch {
    return false;
  }
};

const downloadImages = async (games: WishlistGame[], dir: string, signal?: AbortSignal) => {
  const queue = games
    .slice(0, WITH_FILES)
    .flatMap((game) =>
      game.images.map((image) => ({ file: `${game.appid}-${image.label}.jpg`, url: image.url })),
    );

  const saved = new Map<string, string>();

  const worker = async () => {
    const next = queue.shift();

    if (next === undefined) {
      return;
    }

    if (await download(next.url, path.join(dir, next.file), signal)) {
      saved.set(next.url, next.file);
    }

    await worker();
  };

  await Promise.all(Array.from({ length: DOWNLOADS_AT_ONCE }, worker));

  return saved;
};

const commonTags = (games: WishlistGame[]) => {
  const counts = new Map<string, number>();

  for (const tag of games.flatMap((game) => game.tags)) {
    counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }

  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([tag, count]) => `${tag} (${count})`)
    .join(", ");
};

const wishlistPage = (games: WishlistGame[], saved: Map<string, string>, name: string) => {
  const sections = games.map((game) =>
    [
      `## ${game.name}`,
      "",
      `https://store.steampowered.com/app/${game.appid}`,
      game.tags.length > 0 ? `Tags: ${game.tags.join(", ")}` : null,
      game.pitch === "" ? null : `Pitch: ${game.pitch}`,
      ...game.images.map(({ label, url }) => {
        const kind = label === "art" ? "Key art" : "Screenshot";

        return `${kind}: ${saved.get(url) ?? url}`;
      }),
      game.clip === null ? null : `Motion clip: ${game.clip}`,
    ]
      .filter((line) => line !== null)
      .join("\n"),
  );

  return `# Steam wishlist of ${oneLine(name)}

The operator's wishlist, most wanted first. Filenames are beside this file. URLs were not downloaded.

Recurring tags: ${commonTags(games) || "none"}

${sections.join("\n\n")}
`;
};

/**
 * Writes the account's most wanted games to `dir`: `wishlist.md` with tags, pitches and media,
 * and image files for the first of them. Returns how many games it lists. Zero means that the
 * wishlist is empty or private, which Steam reports the same way. Aborting `signal` drops the
 * downloads in flight and throws. `dir` changes only once a pull is complete.
 */
export const pullWishlist = async (
  account: SteamAccount,
  dir: string,
  { hosts = STEAM, signal }: { hosts?: SteamHosts; signal?: AbortSignal } = {},
) => {
  const appIds = await wishlistAppIds(account.steamId, hosts, signal);
  const games = appIds.length > 0 ? await storeGames(appIds.slice(0, ASKED), hosts, signal) : [];

  if (games.length === 0) {
    rmSync(dir, { force: true, recursive: true });

    return 0;
  }

  const staged = `${dir}.partial`;

  rmSync(staged, { force: true, recursive: true });
  mkdirSync(staged, { recursive: true });

  try {
    const saved = await downloadImages(games, staged, signal);

    signal?.throwIfAborted();
    writeFileSync(path.join(staged, "wishlist.md"), wishlistPage(games, saved, account.name));
    rmSync(dir, { force: true, recursive: true });
    renameSync(staged, dir);
  } finally {
    rmSync(staged, { force: true, recursive: true });
  }

  return games.length;
};

/** How many games the account's wishlist shows. Zero also means a private one. */
export const countWishlist = async (account: SteamAccount, hosts = STEAM) => {
  const appIds = await wishlistAppIds(account.steamId, hosts);

  return appIds.length;
};

export const PRIVATE_WISHLIST =
  'Steam shows no wishlist games: it is empty or private. To share it, set "Game details" to Public at https://steamcommunity.com/my/edit/settings.';
