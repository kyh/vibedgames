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

/** Asks Steam for `url`, and throws on a refusal, a timeout or no connection. */
export const steamFetch = async (url: string, init: RequestInit = {}) => {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });

  if (!response.ok) {
    throw new Error(`Steam answered ${response.status}. Try again in a few minutes.`);
  }

  return response;
};

export const steamJson = async <T>(url: string, schema: z.ZodType<T>) => {
  const response = await steamFetch(url);

  return schema.parse(JSON.parse(await response.text()));
};
