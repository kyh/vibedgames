import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { user } from "@repo/db/drizzle-schema-auth";
import { call } from "@orpc/server";

import { startD1 } from "../d1.test-utils.ts";
import { createAuth } from "../identity/auth.ts";
import type { ORPCContext } from "../orpc.ts";
import type { R2BucketLike } from "../storage/signed-urls.ts";
import { gamesRouter } from "./games-router.ts";

const d1 = await startD1();

after(d1.close);

const { bucket, db } = d1;

await db.insert(user).values({ email: "user@vibedgames.com", id: "user-1", name: "User" });

const auth = createAuth({ baseURL: "http://localhost:3000", db, secret: "test-secret" });
const now = new Date();

const contextOver: (storage: R2BucketLike) => ORPCContext = (storage) => ({
  auth,
  billing: undefined,
  db,
  decision: undefined,
  headers: new Headers(),
  media: undefined,
  mediaJobs: undefined,
  oauthScopes: null,
  productionURL: undefined,
  r2: { bucket: storage },
  sendsEmail: false,
  session: {
    session: {
      createdAt: now,
      expiresAt: now,
      id: "session-1",
      ipAddress: null,
      token: "session-token",
      updatedAt: now,
      userAgent: null,
      userId: "user-1",
    },
    user: {
      banned: false,
      createdAt: now,
      email: "user@vibedgames.com",
      emailVerified: true,
      id: "user-1",
      name: "User",
      role: "user",
      updatedAt: now,
    },
  },
  signing: { baseUrl: "http://localhost:3000", secret: "test-secret" },
});

const deploy = async (content: string, storage: R2BucketLike = bucket) =>
  await call(
    gamesRouter.deploy,
    { files: [{ content, path: "index.html" }], publish: true, slug: "race" },
    { context: contextOver(storage) },
  );

const liveIndex = async () => {
  const live = await db.query.game.findFirst({ where: { slug: "race" } });
  const file = await bucket.get(`games/${live?.id}/${live?.currentDeploymentId}/index.html`);

  return file === null ? null : new TextDecoder().decode(await file.arrayBuffer());
};

describe("games.deploy", () => {
  test("refuses a deploy that another one replaced while it was publishing", async () => {
    await deploy("first");

    const overtaken: R2BucketLike = {
      delete: async (key) => {
        await bucket.delete(key);
      },
      get: async (key) => await bucket.get(key),
      head: async (key) => await bucket.head(key),
      list: async (options) => {
        await deploy("second");

        return await bucket.list(options);
      },
      put: async (key, value, options) => await bucket.put(key, value, options),
    };

    await assert.rejects(deploy("third", overtaken), { code: "CONFLICT" });
    assert.equal(await liveIndex(), "second");
  });
});
