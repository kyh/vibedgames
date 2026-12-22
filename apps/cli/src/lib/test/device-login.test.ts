import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { makeCleanups, makeTestServer } from "../../../test/_helpers.ts";
import { awaitDeviceLogin } from "../device-login.ts";
import { OAuthError } from "../oauth.ts";

const { cleanups, drain } = makeCleanups();

afterEach(drain);

const serving = async (answers: readonly string[]) => {
  const polledAt: number[] = [];

  const port = await makeTestServer(cleanups, (_req, res) => {
    const answer = answers.at(polledAt.length) ?? "authorization_pending";
    polledAt.push(Date.now());
    res.writeHead(answer === "granted" ? 200 : 400, { "content-type": "application/json" });
    res.end(
      JSON.stringify(answer === "granted" ? { access_token: "vg-token" } : { error: answer }),
    );
  });

  return { baseUrl: `http://127.0.0.1:${port}`, polledAt };
};

describe("awaitDeviceLogin", () => {
  it("polls until the person approves", async () => {
    const { baseUrl, polledAt } = await serving(["authorization_pending", "granted"]);

    const login = await awaitDeviceLogin(baseUrl, {
      deviceCode: "device-1",
      expiresIn: 60,
      interval: 0.02,
    });

    assert.equal(login?.token, "vg-token");
    assert.equal(polledAt.length, 2);
  });

  it("never polls a code that expires before the next poll is due", async () => {
    const { baseUrl, polledAt } = await serving(["granted"]);

    const login = await awaitDeviceLogin(baseUrl, {
      deviceCode: "device-1",
      expiresIn: 1,
      interval: 2,
    });

    assert.equal(login, null);
    assert.deepEqual(polledAt, []);
  });

  it("stops when a slow-down pushes the next poll past the expiry", async () => {
    const { baseUrl, polledAt } = await serving(["slow_down", "granted"]);

    const login = await awaitDeviceLogin(baseUrl, {
      deviceCode: "device-1",
      expiresIn: 4,
      interval: 0.02,
    });

    assert.equal(login, null);
    assert.equal(polledAt.length, 1);
  });

  it("throws a denial", async () => {
    const { baseUrl } = await serving(["access_denied"]);

    await assert.rejects(
      awaitDeviceLogin(baseUrl, { deviceCode: "device-1", expiresIn: 60, interval: 0.02 }),
      (error) => error instanceof OAuthError && error.code === "access_denied",
    );
  });
});
