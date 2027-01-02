import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { game } from "@repo/db/drizzle-schema";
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
  const { deployment_id: deploymentId } = await call(
    gamesRouter.deploy,
    { files: [{ content, path: "index.html" }], slug: "race" },
    { context },
  );

  return deploymentId;
};

const publish = async (deploymentId: string, source: boolean) =>
  await call(
    gamesRouter.deploy,
    { deployment_id: deploymentId, publish: true, slug: "race", source },
    { context },
  );

const deployed = async (slug: string, paths: string[]) => {
  await call(
    gamesRouter.deploy,
    {
      files: ["index.html", ...paths].map((path) => ({ content: path, path })),
      publish: true,
      slug,
    },
    { context },
  );
};

const liveIndex = async () => {
  const live = await db.query.game.findFirst({ where: { slug: "race" } });
  const file = await bucket.get(`games/${live?.id}/${live?.currentDeploymentId}/index.html`);

  return file === null ? null : new TextDecoder().decode(await file.arrayBuffer());
};

describe("games.cover", () => {
  const video = {
    content_type: "video/mp4" as const,
    sha256: "ab".repeat(32),
    size: 1024,
    slug: "covered",
  };

  const file = "abababababababab.mp4";

  const asAdmin: ORPCContext = {
    ...context,
    session: context.session && {
      ...context.session,
      user: { ...context.session.user, role: "admin" },
    },
  };

  test("only an admin adds one, to a game that is there", async () => {
    await assert.rejects(call(gamesRouter.cover, video, { context }), { code: "FORBIDDEN" });
    await assert.rejects(call(gamesRouter.cover, video, { context: asAdmin }), {
      code: "NOT_FOUND",
    });
  });

  test("it is named by its contents, beside the deployments of anyone's game", async () => {
    await db.insert(user).values({ email: "other@vibedgames.com", id: "user-2", name: "Other" });
    await db.insert(game).values({ id: "game-2", slug: "covered", userId: "user-2" });

    const { cover_url: coverUrl, upload } = await call(gamesRouter.cover, video, {
      context: asAdmin,
    });

    assert.equal(coverUrl, `https://covered.vibedgames.com/__vg/cover/${file}`);
    assert.equal(new URL(upload.url).searchParams.get("key"), `games/game-2/cover/${file}`);
  });

  test("with a storage key the upload goes straight to the bucket", async () => {
    const s3 = {
      accessKeyId: "key",
      bucketUrl: "https://account.r2.cloudflarestorage.com/games",
      secretAccessKey: "secret",
    };

    const { upload } = await call(gamesRouter.cover, video, {
      context: { ...asAdmin, r2: { bucket, s3, siteUrl: "http://localhost:3000" } },
    });

    const { origin, pathname, searchParams } = new URL(upload.url);
    assert.equal(`${origin}${pathname}`, `${s3.bucketUrl}/games/game-2/cover/${file}`);
    assert.equal(
      searchParams.get("X-Amz-SignedHeaders"),
      "content-length;content-type;host",
      "its size and type are part of what is signed",
    );
  });
});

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

describe("games.list", () => {
  test("gives each game the cover its live deployment ships, if any", async () => {
    await deployed("with-cover", ["og.webp", "og.png"]);
    await deployed("without-cover", ["art/og.jpg"]);

    const { games } = await call(gamesRouter.list, undefined, { context });
    const coverOf = (slug: string) => games.find((item) => item.slug === slug)?.cover_url;

    assert.equal(coverOf("with-cover"), "https://with-cover.vibedgames.com/og.png");
    assert.equal(coverOf("without-cover"), null);
  });
});
