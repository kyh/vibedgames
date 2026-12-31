import { z } from "zod";

import { steamHosts, steamJson } from "./steam-web.ts";
import type { SteamHosts, SteamOptions } from "./steam-web.ts";

const SCREENSHOTS = 10;
const TRAILERS = 3;
const GAMEPLAY_TRAILER = 1;
const SEXUAL_CONTENT = new Set([3, 4]);

const trailerSchema = z.object({
  adaptive_trailers: z.array(z.object({ cdn_path: z.string(), encoding: z.string() })).default([]),
  trailer_category: z.number().default(0),
  trailer_name: z.string().default(""),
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
  trailers: z.object({ highlights: z.array(trailerSchema).default([]) }).optional(),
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

/** One file of a game's store page, under the name it is saved as. */
export interface StoreMedia {
  file: string;
  url: string;
  about: string;
}

/** A game as its store page shows it. */
export interface StoreGame {
  appid: number;
  name: string;
  pitch: string;
  tagIds: number[];
  media: StoreMedia[];
  /** Full trailers, gameplay first. Each `url` is an HLS playlist, and `about` its name. */
  trailers: StoreMedia[];
}

const oneLine = (value: string) => value.replaceAll(/\s+/gu, " ").trim();

const keyArt = (item: StoreItem, hosts: SteamHosts) => {
  const { asset_url_format: format, header, library_capsule: capsule } = item.assets;
  const file = capsule === "" ? header : capsule;

  return file === "" || format === ""
    ? []
    : [
        {
          about: "key art",
          file: "art.jpg",
          url: `${hosts.images}/${format.replace(/\$\{FILENAME\}/u, file)}`,
        },
      ];
};

const screenshots = (item: StoreItem, hosts: SteamHosts) =>
  (item.screenshots?.all_ages_screenshots ?? []).slice(0, SCREENSHOTS).map((shot, index) => ({
    about: "screenshot",
    file: `screenshot-${index + 1}.jpg`,
    url: `${hosts.images}/${shot.filename.replace(/\.jpg(?=\?|$)/u, ".1920x1080.jpg")}`,
  }));

const trailersOf = (item: StoreItem, hosts: SteamHosts) => {
  const all = item.trailers?.highlights ?? [];
  const gameplay = all.filter((trailer) => trailer.trailer_category === GAMEPLAY_TRAILER);
  const rest = all.filter((trailer) => trailer.trailer_category !== GAMEPLAY_TRAILER);

  return [...gameplay, ...rest]
    .flatMap((trailer) => {
      const hls = trailer.adaptive_trailers.find((entry) => entry.encoding === "hls_h264");

      return hls === undefined
        ? []
        : [{ name: oneLine(trailer.trailer_name), url: `${hosts.videos}/${hls.cdn_path}` }];
    })
    .slice(0, TRAILERS)
    .map(({ name, url }, index) => ({ about: name, file: `trailer-${index + 1}.mp4`, url }));
};

const usable = (item: StoreItem) =>
  item.success === 1 &&
  item.visible &&
  item.type === 0 &&
  (item.screenshots?.all_ages_screenshots ?? []).length > 0 &&
  !item.content_descriptorids.some((id) => SEXUAL_CONTENT.has(id));

/**
 * The games among `appIds` that can inspire one, in that order. It leaves out DLC, soundtracks,
 * adult games, and games with no screenshots.
 */
export const storeGames = async (appIds: number[], options: SteamOptions) => {
  const hosts = steamHosts(options);

  const request = JSON.stringify({
    context: { country_code: "US", language: "english" },
    data_request: {
      include_assets: true,
      include_basic_info: true,
      include_screenshots: true,
      include_tag_count: 12,
      include_trailers: true,
    },
    ids: appIds.map((appid) => ({ appid })),
  });

  const { response } = await steamJson(
    `${hosts.api}/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(request)}`,
    storeSchema,
    options,
  );

  const byId = new Map(response.store_items.map((item) => [item.appid, item]));

  return appIds.flatMap((appid) => {
    const item = byId.get(appid);

    return item !== undefined && usable(item)
      ? [
          {
            appid,
            media: [...keyArt(item, hosts), ...screenshots(item, hosts)],
            name: oneLine(item.name),
            pitch: oneLine(item.basic_info?.short_description ?? ""),
            tagIds: item.tags.map((tag) => tag.tagid),
            trailers: trailersOf(item, hosts),
          } satisfies StoreGame,
        ]
      : [];
  });
};

/** The names of Steam's tags, in the order of `tagIds`. */
export const tagNames = async (tagIds: number[], options: SteamOptions) => {
  const { response } = await steamJson(
    `${steamHosts(options).api}/IStoreService/GetTagList/v1/?language=english`,
    tagsSchema,
    options,
  );

  const names = new Map(response.tags.map((tag) => [tag.tagid, tag.name]));

  return tagIds.flatMap((id) => names.get(id) ?? []);
};
