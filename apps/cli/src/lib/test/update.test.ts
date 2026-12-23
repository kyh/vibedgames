import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { fetchLatestVersion, isNewerVersion } from "../update.ts";
import { makeCleanups, makeTestServer } from "../../../test/_helpers.ts";
import { stubEnv } from "../../../test/env.ts";

const { cleanups, drain } = makeCleanups();

afterEach(drain);

const LATEST = new Map([
  ["/@vibedgames/factory/latest", "0.1.1"],
  ["/vibedgames/latest", "0.8.0"],
]);

const useRegistry = async () => {
  const port = await makeTestServer(cleanups, (req, res) => {
    const version = LATEST.get(req.url ?? "");
    res.writeHead(version !== undefined && version !== "" ? 200 : 404, {
      "content-type": "application/json",
    });
    res.end(version !== undefined && version !== "" ? JSON.stringify({ version }) : "{}");
  });

  stubEnv(cleanups, { VG_REGISTRY_URL: `http://127.0.0.1:${port}` });
};

test("fetchLatestVersion asks the registry for the named package, scoped or not", async () => {
  await useRegistry();
  assert.equal(await fetchLatestVersion("vibedgames"), "0.8.0");
  assert.equal(await fetchLatestVersion("@vibedgames/factory"), "0.1.1");
});

test("fetchLatestVersion is null for a package the registry doesn't have", async () => {
  await useRegistry();
  assert.equal(await fetchLatestVersion("@vibedgames/missing"), null);
});

test("isNewerVersion compares each part numerically", () => {
  assert.equal(isNewerVersion("0.1.1", "0.1.0"), true);
  assert.equal(isNewerVersion("0.10.0", "0.9.9"), true);
  assert.equal(isNewerVersion("0.1.0", "0.1.0"), false);
  assert.equal(isNewerVersion("0.1.0", "0.2.0"), false);
});
