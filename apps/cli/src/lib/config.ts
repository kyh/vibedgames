import { parseJson } from "@repo/contract/json";
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

import { vgApiUrl, vgToken, xdgConfigHome } from "../env.ts";
import { isJsonNumber, isJsonObject, isJsonString } from "./types.ts";
import type { JsonValue } from "./types.ts";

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

export const getBaseUrl = () => vgApiUrl() ?? getConfig()?.baseUrl ?? "https://www.vibedgames.com";

export const getToken = () => vgToken() ?? getConfig()?.token ?? null;
