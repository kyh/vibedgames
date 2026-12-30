import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { user } from "@repo/db/drizzle-schema-auth";
import { call, ORPCError } from "@orpc/server";
import { repeatWhile, runInOrder } from "@repo/contract/run-in-order";

import { startD1 } from "../d1.test-utils.ts";
import { createAuth } from "../identity/auth.ts";
import type { ORPCContext } from "../orpc.ts";
import { gamesRouter } from "./games-router.ts";

const d1 = await startD1();

after(d1.close);

const { bucket, db } = d1;

await db.insert(user).values({ email: "user@vibedgames.com", id: "user-1", name: "User" });

const auth = createAuth({ baseURL: "http://localhost:3000", db, secret: "test-secret" });
const now = new Date();

const context: ORPCContext = {
  ai: undefined,
  auth,
  billing: undefined,
  db,
  decision: undefined,
  issueTracker: undefined,
  headers: new Headers(),
  media: undefined,
  mediaJobs: undefined,
  oauthScopes: null,
  productionURL: undefined,
  r2: { bucket, siteUrl: "http://localhost:3000" },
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
};

const stage = async (content: string) => {
  const { deploymentId } = await call(
    gamesRouter.deploy,
    { files: [{ content, path: "index.html" }], slug: "race" },
    { context },
  );

  return deploymentId;
};

const publish = async (deploymentId: string, source: boolean) =>
  await call(
    gamesRouter.deploy,
    { deploymentId, publish: true, slug: "race", source },
    { context },
  );

const liveIndex = async () => {
  const live = await db.query.game.findFirst({ where: { slug: "race" } });
  const file = await bucket.get(`games/${live?.id}/${live?.currentDeploymentId}/index.html`);

  return file === null ? null : new TextDecoder().decode(await file.arrayBuffer());
};

describe("games.deploy", () => {
  test("refuses a deploy that another one removed while it was publishing", async () => {
    let refused = false;

    await repeatWhile(async (round) => {
      const builds = [`slower ${round}`, `quicker ${round}`];
      const [slower = "", quicker = ""] = await runInOrder(builds, stage);

      const outcomes = await Promise.allSettled([publish(slower, true), publish(quicker, false)]);

      const published = builds.filter((_, index) => outcomes[index]?.status === "fulfilled");
      const live = await liveIndex();
      assert.ok(live !== null && published.includes(live), `the game serves ${live}`);
      refused = outcomes.some(
        (outcome) =>
          outcome.status === "rejected" &&
          outcome.reason instanceof ORPCError &&
          outcome.reason.code === "CONFLICT",
      );

      return !refused && round < 20;
    });

    assert.ok(refused, "a deploy removed as it published was told so");
  });
});
