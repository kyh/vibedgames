import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { path } from "./node-path.ts";

import { z } from "zod";

import { xdgConfigHome } from "./env.ts";
import { STEAM, steamFetch } from "./steam-web.ts";

/** The Steam profile whose wishlist seeds new games. It holds no credential. */
export interface SteamAccount {
  steamId: string;
  name: string;
}

const accountSchema: z.ZodType<SteamAccount> = z.object({
  name: z.string(),
  steamId: z.string().regex(/^\d{17}$/u),
});

const accountFile = () =>
  path.join(xdgConfigHome() ?? path.join(homedir(), ".config"), "vg", "steam.json");

/** The connected profile, or null when there is none or its file is unreadable. */
export const savedSteamAccount = () => {
  try {
    return accountSchema.parse(JSON.parse(readFileSync(accountFile(), "utf-8")));
  } catch {
    return null;
  }
};

export const saveSteamAccount = (account: SteamAccount) => {
  const file = accountFile();

  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(account, null, 2)}\n`, { mode: 0o600 });
};

/** Forgets the connected profile. False when none was connected. */
export const forgetSteamAccount = () => {
  const file = accountFile();
  const connected = existsSync(file);

  rmSync(file, { force: true });

  return connected;
};

const profilePath = (raw: string) => {
  const value = raw.trim();

  const linked =
    /^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(?<kind>id|profiles)\/(?<key>[\w-]+)/iu.exec(
      value,
    )?.groups;

  if (linked?.kind !== undefined && linked.key !== undefined) {
    return `${linked.kind.toLowerCase()}/${linked.key}`;
  }

  if (/^\d{17}$/u.test(value)) {
    return `profiles/${value}`;
  }

  return /^[\w-]{2,32}$/u.test(value) ? `id/${value}` : null;
};

const PROFILE_ID = /<steamID64>(?<value>\d{17})<\/steamID64>/u;
const PROFILE_NAME = /<steamID><!\[CDATA\[(?<value>.*?)\]\]><\/steamID>/u;

/** Looks up a profile from its URL, its 17-digit SteamID or its custom URL name. */
export const findSteamAccount = async (raw: string, hosts = STEAM) => {
  const profile = profilePath(raw);

  if (profile === null) {
    throw new Error(
      `"${raw}" is not a Steam profile. Pass its URL (https://steamcommunity.com/id/…), its 17-digit SteamID or its custom URL name.`,
    );
  }

  const response = await steamFetch(`${hosts.community}/${profile}/?xml=1`);
  const xml = await response.text();
  const steamId = PROFILE_ID.exec(xml)?.groups?.value;

  if (steamId === undefined) {
    throw new Error(`Steam has no profile at ${STEAM.community}/${profile}.`);
  }

  const name = PROFILE_NAME.exec(xml)?.groups?.value?.trim() ?? "";

  return { name: name === "" ? steamId : name, steamId } satisfies SteamAccount;
};
