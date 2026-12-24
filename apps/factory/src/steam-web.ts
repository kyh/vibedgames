import type { z } from "zod";

/** Steam's public endpoints. None takes a key, so a tester can point them at a local server. */
export interface SteamHosts {
  api: string;
  community: string;
  images: string;
  videos: string;
}

const STEAM: SteamHosts = {
  api: "https://api.steampowered.com",
  community: "https://steamcommunity.com",
  images: "https://shared.akamai.steamstatic.com/store_item_assets",
  videos: "https://video.akamai.steamstatic.com/store_trailers",
};

const TIMEOUT_MS = 30_000;

/** What every Steam call takes: where Steam is, and a signal that cancels it. */
export interface SteamOptions {
  hosts?: SteamHosts;
  signal?: AbortSignal;
}

export const steamHosts = (options: SteamOptions) => options.hosts ?? STEAM;

/** Steam's answer for `url`, whatever its status. Throws on a timeout, an abort or no connection. */
export const steamRequest = async (url: string, { signal }: SteamOptions) => {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);

  return await fetch(url, {
    signal: signal === undefined ? timeout : AbortSignal.any([timeout, signal]),
  });
};

export const refusal = (status: number) =>
  new Error(`Steam answered ${status}. Try again in a few minutes.`);

/** The text at `url`. Throws on a refusal too. */
export const steamText = async (url: string, options: SteamOptions) => {
  const response = await steamRequest(url, options);

  if (!response.ok) {
    throw refusal(response.status);
  }

  return await response.text();
};

export const steamJson = async <T>(url: string, schema: z.ZodType<T>, options: SteamOptions) =>
  schema.parse(JSON.parse(await steamText(url, options)));
