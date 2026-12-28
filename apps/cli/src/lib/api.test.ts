import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { createPublicClient } from "./api.ts";
import { saveConfig } from "./config.ts";
import { makeCleanups, makeTestServer, makeTmpDir } from "../../test/_helpers.ts";
import { stubEnv } from "../../test/env.ts";

const { cleanups, drain } = makeCleanups();

afterEach(drain);

test("a report is sent signed out when the saved login cannot be refreshed", async () => {
  const calls: { authorization: string | undefined; path: string | undefined }[] = [];

  const port = await makeTestServer(cleanups, (req, res) => {
    calls.push({ authorization: req.headers.authorization, path: req.url });
    const refused = req.url?.endsWith("/oauth2/token") === true;
    res.writeHead(refused ? 400 : 200, { "content-type": "application/json" });
    res.end(JSON.stringify(refused ? { error: "invalid_grant" } : { json: { number: 7 } }));
  });

  const baseUrl = `http://127.0.0.1:${port}`;

  stubEnv(cleanups, {
    VG_API_URL: baseUrl,
    VG_TOKEN: undefined,
    XDG_CONFIG_HOME: makeTmpDir(cleanups),
  });
  saveConfig({ baseUrl, expiresAt: 1, refreshToken: "revoked", token: "expired" });

  const { number } = await createPublicClient().report.issue({
    problem: "Sign-in answers 500.",
    title: "vg login fails",
  });

  assert.equal(number, 7);
  assert.deepEqual(
    calls.map(({ authorization, path }) => [path, authorization]),
    [
      ["/api/auth/oauth2/token", undefined],
      ["/api/orpc/report/issue", undefined],
    ],
  );
});
