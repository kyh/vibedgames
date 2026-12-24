import type { z } from "zod";

/** Steam's public endpoints. None takes a key, so a tester can point them at a local server. */
export interface SteamHosts {
  api: string;
  community: string;
  images: string;
  videos: string;
}

export const STEAM: SteamHosts = {
  api: "https://api.steampowered.com",
  community: "https://steamcommunity.com",
  images: "https://shared.akamai.steamstatic.com/store_item_assets",
  videos: "https://video.akamai.steamstatic.com/store_trailers",
};

const TIMEOUT_MS = 20_000;

/** Asks Steam for `url`, and throws on a refusal, a timeout, an abort or no connection. */
export const steamFetch = async (url: string, init: RequestInit = {}) => {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([timeout, init.signal]) : timeout;
  const response = await fetch(url, { ...init, signal });

  if (!response.ok) {
    throw new Error(`Steam answered ${response.status}. Try again in a few minutes.`);
  }

  return response;
};

export const steamJson = async <T>(url: string, schema: z.ZodType<T>, signal?: AbortSignal) => {
  const response = await steamFetch(url, { signal });

  return schema.parse(JSON.parse(await response.text()));
};
