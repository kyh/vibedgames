import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { CLI_OAUTH_CLIENT_ID } from "@repo/contract/cli";

import { getConfig, getToken, notLoggedIn, saveConfig } from "../config.ts";
import { getAccessToken, needsRefresh, revokeLogin } from "../oauth.ts";
import { stubEnv } from "../../../test/env.ts";
import { makeCleanups, makeTestServer, makeTmpDir } from "../../../test/_helpers.ts";

const { cleanups, drain } = makeCleanups();

afterEach(drain);

const readForm = async (req: AsyncIterable<Buffer>) => {
  let body = "";

  for await (const chunk of req) {
    body += chunk.toString();
  }

  return new URLSearchParams(body);
};

test("needsRefresh only for a login with a refresh token inside the expiry margin", () => {
  const now = 1_000_000;
  const base = { baseUrl: "https://vibedgames.com", token: "t" };
  assert.equal(needsRefresh(base, now), false);
  assert.equal(needsRefresh({ ...base, expiresAt: now - 1 }, now), false);
  assert.equal(needsRefresh({ ...base, expiresAt: now + 600_000, refreshToken: "r" }, now), false);
  assert.equal(needsRefresh({ ...base, expiresAt: now + 30_000, refreshToken: "r" }, now), true);
});

test("getAccessToken refreshes an expiring login once and saves the rotated pair", async () => {
  stubEnv(cleanups, {
    VG_API_URL: undefined,
    VG_TOKEN: undefined,
    XDG_CONFIG_HOME: makeTmpDir(cleanups, "vg-oauth-"),
  });
  const seen: URLSearchParams[] = [];

  const port = await makeTestServer(cleanups, async (req, res) => {
    const form = await readForm(req).catch(() => null);

    if (!form) {
      res.end();

      return;
    }

    seen.push(form);
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ access_token: "fresh", expires_in: 3600, refresh_token: "rotated" }));
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  saveConfig({ baseUrl, expiresAt: Date.now() + 1000, refreshToken: "old", token: "stale" });

  const tokens = await Promise.all([getAccessToken(), getAccessToken()]);

  assert.deepEqual(tokens, ["fresh", "fresh"]);
  assert.equal(seen.length, 1);
  assert.equal(seen[0]?.get("grant_type"), "refresh_token");
  assert.equal(seen[0]?.get("refresh_token"), "old");
  assert.equal(seen[0]?.get("client_id"), CLI_OAUTH_CLIENT_ID);
  assert.equal(seen[0]?.get("resource"), `${baseUrl}/api`);
  const saved = getConfig();
  assert.equal(saved?.token, "fresh");
  assert.equal(saved?.refreshToken, "rotated");
  assert.ok((saved?.expiresAt ?? 0) > Date.now() + 3_000_000);
  assert.equal(await getAccessToken(), "fresh");
  assert.equal(seen.length, 1);
});

test("a refused refresh tells the person to log in again", async () => {
  stubEnv(cleanups, {
    VG_API_URL: undefined,
    VG_TOKEN: undefined,
    XDG_CONFIG_HOME: makeTmpDir(cleanups, "vg-oauth-"),
  });

  const port = await makeTestServer(cleanups, (_req, res) => {
    res.statusCode = 400;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: "invalid_grant", error_description: "invalid refresh token" }));
  });

  saveConfig({
    baseUrl: `http://127.0.0.1:${port}`,
    expiresAt: Date.now(),
    refreshToken: "revoked",
    token: "stale",
  });

  await assert.rejects(getAccessToken(), /Run `vg login` again/u);
});

test("VG_TOKEN wins over a saved login", async () => {
  stubEnv(cleanups, { VG_TOKEN: "vg_key", XDG_CONFIG_HOME: makeTmpDir(cleanups, "vg-oauth-") });
  saveConfig({ baseUrl: "https://vibedgames.com", token: "saved" });
  assert.equal(await getAccessToken(), "vg_key");
});

test("a blank VG_TOKEN signs the command out rather than using the saved login", () => {
  stubEnv(cleanups, { VG_TOKEN: "", XDG_CONFIG_HOME: makeTmpDir(cleanups, "vg-oauth-") });
  saveConfig({ baseUrl: "https://vibedgames.com", token: "saved" });
  assert.equal(getToken(), "");
});

test("a saved login is never sent to another server VG_API_URL names", async () => {
  stubEnv(cleanups, {
    VG_API_URL: "https://preview.example",
    VG_TOKEN: undefined,
    XDG_CONFIG_HOME: makeTmpDir(cleanups, "vg-oauth-"),
  });

  saveConfig({ baseUrl: "https://www.vibedgames.com", token: "saved" });
  assert.equal(getToken(), null);
  assert.equal(await getAccessToken(), null);
  assert.match(
    notLoggedIn(),
    /preview\.example.*saved login is for https:\/\/www\.vibedgames\.com/u,
  );
});

test("a login replaced by another server's is not sent to the first", async () => {
  stubEnv(cleanups, {
    VG_API_URL: undefined,
    VG_TOKEN: undefined,
    XDG_CONFIG_HOME: makeTmpDir(cleanups, "vg-oauth-"),
  });

  saveConfig({ baseUrl: "https://preview.example", token: "for-preview" });
  assert.equal(await getAccessToken("https://www.vibedgames.com"), null);
  assert.equal(await getAccessToken("https://preview.example"), "for-preview");
});

test("a saved login is sent when VG_API_URL names its own server", async () => {
  stubEnv(cleanups, {
    VG_API_URL: "https://www.vibedgames.com/",
    VG_TOKEN: undefined,
    XDG_CONFIG_HOME: makeTmpDir(cleanups, "vg-oauth-"),
  });

  saveConfig({ baseUrl: "https://www.vibedgames.com", token: "saved" });
  assert.equal(await getAccessToken(), "saved");
});

test("revokeLogin ends the refresh token, and says when the server didn't", async () => {
  const seen: URLSearchParams[] = [];
  let status = 200;

  const port = await makeTestServer(cleanups, async (req, res) => {
    const form = await readForm(req).catch(() => null);

    if (form) {
      seen.push(form);
    }

    res.statusCode = status;
    res.setHeader("content-type", "application/json");
    res.end("null");
  });

  const login = { baseUrl: `http://127.0.0.1:${port}`, refreshToken: "r", token: "t" };

  assert.equal(await revokeLogin(login), true);
  assert.equal(seen[0]?.get("token"), "r");
  assert.equal(seen[0]?.get("token_type_hint"), "refresh_token");
  assert.equal(seen[0]?.get("client_id"), CLI_OAUTH_CLIENT_ID);

  status = 500;
  assert.equal(await revokeLogin(login), false);
  assert.equal(await revokeLogin({ ...login, baseUrl: "http://127.0.0.1:1" }), false);
});
