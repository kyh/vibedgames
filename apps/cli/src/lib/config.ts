import { parseJson } from "@repo/contract/json";
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

import { isJsonNumber, isJsonObject, isJsonString } from "./types.ts";
import type { JsonValue } from "./types.ts";
import { apiToken, apiUrl, xdgConfigHome } from "../env.ts";

/**
 * A saved login. `vg login` saves an OAuth access token with its refresh
 * token and expiry (ms since epoch); logins from before it saved a session
 * token alone, which keeps working until its session ends.
 */
export interface Config {
  baseUrl: string;
  expiresAt?: number;
  refreshToken?: string;
  token: string;
}

export const getConfigDir = () => {
  const base = xdgConfigHome() ?? path.join(homedir(), ".config");

  return path.join(base, "vg");
};

const getConfigPath = () => path.join(getConfigDir(), "auth.json");

export const getConfig = () => {
  const file = getConfigPath();

  if (!existsSync(file)) {
    return null;
  }

  let raw: JsonValue;

  try {
    raw = parseJson(readFileSync(file, "utf-8"));
  } catch {
    return null;
  }

  if (!isJsonObject(raw)) {
    return null;
  }

  const { baseUrl, expiresAt, refreshToken, token } = raw;

  if (!isJsonString(token) || !isJsonString(baseUrl)) {
    return null;
  }

  return {
    baseUrl,
    expiresAt: isJsonNumber(expiresAt) ? expiresAt : undefined,
    refreshToken: isJsonString(refreshToken) ? refreshToken : undefined,
    token,
  };
};

export const saveConfig = (config: Config) => {
  const dir = getConfigDir();

  if (!existsSync(dir)) {
    mkdirSync(dir, { mode: 0o700, recursive: true });
  }

  writeFileSync(getConfigPath(), JSON.stringify(config, null, 2), {
    mode: 0o600,
  });
};

export const clearConfig = () => {
  const file = getConfigPath();

  if (existsSync(file)) {
    unlinkSync(file);
  }
};

export const getBaseUrl = () => apiUrl() ?? getConfig()?.baseUrl ?? "https://www.vibedgames.com";

const originOf = (url: string) => (URL.canParse(url) ? new URL(url).origin : null);

/** The saved login, when it was made on `baseUrl`, the server about to be called. */
export const getLogin = (baseUrl = getBaseUrl()) => {
  const config = getConfig();

  return config !== null && originOf(config.baseUrl) === originOf(baseUrl) ? config : null;
};

export const getToken = () => apiToken() ?? getLogin()?.token ?? null;

/** What to tell someone a command can't act for, naming the server when their login is for another. */
export const notLoggedIn = () => {
  const saved = getConfig();

  return saved === null || getLogin() !== null
    ? "Not logged in. Run `vg login` to authenticate."
    : `Not logged in to ${getBaseUrl()}: your saved login is for ${saved.baseUrl}. Unset VG_API_URL to use it, set VG_TOKEN, or run \`vg login\` to replace it.`;
};
