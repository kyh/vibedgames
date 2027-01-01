import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { game } from "@repo/db/drizzle-schema";
import { user } from "@repo/db/drizzle-schema-auth";
import { call, ORPCError } from "@orpc/server";

import { startD1 } from "../d1.test-utils.ts";
import { createAuth } from "../identity/auth.ts";
import type { ORPCContext, R2BucketLike } from "../orpc.ts";
import { gamesRouter } from "./games-router.ts";

const d1 = await startD1();

after(d1.close);

const { bucket, db } = d1;

await db.insert(user).values({ email: "user@vibedgames.com", id: "user-1", name: "User" });

const auth = createAuth({ baseURL: "http://localhost:3000", db, secret: "test-secret" });
const now = new Date();

const context: ORPCContext = {
  ai: undefined,
  artifacts: undefined,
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

const SOURCE = new TextEncoder().encode("src");

const sha256 = async (bytes: Uint8Array<ArrayBuffer>) =>
  Buffer.from(await crypto.subtle.digest("SHA-256", bytes)).toString("hex");

const stage = async (content: string, withSource: boolean) => {
  const { deploymentId, gameId } = await call(
    gamesRouter.deploy,
    {
      files: [{ content, path: "index.html" }],
      slug: "race",
      sourceArchive: withSource
        ? { bytes: SOURCE.byteLength, sha256: await sha256(SOURCE) }
        : undefined,
    },
    { context },
  );

  if (withSource) {
    await bucket.put(`sources/${gameId}/${deploymentId}/source.tgz`, SOURCE);
  }

  return deploymentId;
};

const heldSourceBucket = (until: Promise<unknown>) =>
  ({
    delete: async (key) => {
      await bucket.delete(key);
    },
    get: async (key) => await bucket.get(key),
    head: async (key) => {
      const found = await bucket.head(key);

      if (key.startsWith("sources/")) {
        await until.catch(() => null);
      }

      return found;
    },
    list: async (options) => await bucket.list(options),
    put: async (key, value, options) => await bucket.put(key, value, options),
  }) satisfies R2BucketLike;

const publish = async (deploymentId: string, r2Bucket: R2BucketLike = bucket) =>
  await call(
    gamesRouter.deploy,
    { deploymentId, publish: true, slug: "race" },
    { context: { ...context, r2: { bucket: r2Bucket, siteUrl: "http://localhost:3000" } } },
  );

const deployTo = async (slug: string, remixable?: boolean) => {
  const { deploymentId } = await call(
    gamesRouter.deploy,
    { files: [{ content: "<p>", path: "index.html" }], slug },
    { context },
  );

  return await call(
    gamesRouter.deploy,
    { deploymentId, publish: true, remixable, slug },
    { context },
  );
};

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
    contentType: "video/mp4" as const,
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

    const { coverUrl, upload } = await call(gamesRouter.cover, video, { context: asAdmin });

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
    const slower = await stage("slower", true);
    const quicker = await stage("quicker", false);
    const quickerDone = Promise.withResolvers<null>();

    const held = publish(slower, heldSourceBucket(quickerDone.promise));
    await publish(quicker);
    quickerDone.resolve(null);

    await assert.rejects(held, (error) => error instanceof ORPCError && error.code === "CONFLICT");
    assert.equal(await liveIndex(), "quicker");
  });

  test("starts a new game remixable, and keeps it private when publish says so", async () => {
    const fresh = await deployTo("shared-game");
    const kept = await deployTo("kept-game", false);
    const again = await deployTo("kept-game");

    assert.equal(fresh.remixable, true);
    assert.equal(kept.remixable, false);
    assert.equal(again.remixable, false);
  });
});

describe("games.list", () => {
  test("gives each game the cover its live deployment ships, if any", async () => {
    await deployed("with-cover", ["og.webp", "og.png"]);
    await deployed("without-cover", ["art/og.jpg"]);

    const { games } = await call(gamesRouter.list, undefined, { context });
    const coverOf = (slug: string) => games.find((item) => item.slug === slug)?.coverUrl;

    assert.equal(coverOf("with-cover"), "https://with-cover.vibedgames.com/og.png");
    assert.equal(coverOf("without-cover"), null);
  });
});
