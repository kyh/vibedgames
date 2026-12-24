import assert from "node:assert/strict";
import { test } from "node:test";

import { findSteamAccount } from "./steam-account.ts";
import { profileXml, startSteam, STEAM_ID } from "./steam.test-utils.ts";

test("finds a profile from its URL, SteamID or custom name", async (t) => {
  const paths: string[] = [];

  const hosts = await startSteam(t, (url) => {
    paths.push(url.pathname);

    return { text: profileXml };
  });

  for (const raw of [
    "https://steamcommunity.com/id/kestrel/",
    `steamcommunity.com/profiles/${STEAM_ID}`,
    STEAM_ID,
    " kestrel ",
  ]) {
    // oxlint-disable-next-line no-await-in-loop -- the requests are asserted in order
    assert.deepEqual(await findSteamAccount(raw, hosts), { name: "Kestrel", steamId: STEAM_ID });
  }

  assert.deepEqual(paths, [
    "/id/kestrel/",
    `/profiles/${STEAM_ID}/`,
    `/profiles/${STEAM_ID}/`,
    "/id/kestrel/",
  ]);
});

test("refuses text that is no profile, and a profile Steam does not know", async (t) => {
  const hosts = await startSteam(t, () => ({
    text: "<response><error><![CDATA[The specified profile could not be found.]]></error></response>",
  }));

  await assert.rejects(findSteamAccount("https://example.org/id/x", hosts), /not a Steam profile/u);
  await assert.rejects(findSteamAccount("../../login", hosts), /not a Steam profile/u);
  await assert.rejects(findSteamAccount("nobody", hosts), /no profile at/u);
});
