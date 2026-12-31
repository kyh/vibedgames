const KEY =
  /^(?:[a-z0-9][a-z0-9-]*\/)+[a-z0-9][a-z0-9-]*\.\d{8}(?:-\d+)?\.(?:jpg|mp4|png|webm|webp)$/u;

const SITE_MEDIA_PATH = "/media/";

/**
 * Whether `key` can name a file of the site's own media, such as a game's cover:
 * `{folder}/{name}.{YYYYMMDD}.{ext}`, with `-2` after the date for a second one
 * that day. Browsers keep a file for a year, so a new version is a new key.
 */
export const isSiteMediaKey = (key: string) => KEY.test(key);

/** Where the site at `origin` serves the file stored under `key`. */
export const siteMediaUrl = (origin: string, key: string) =>
  new URL(`${SITE_MEDIA_PATH}${key}`, origin).href;
