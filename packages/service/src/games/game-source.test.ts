import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { JsonValue } from "@repo/contract/json";
import { eq } from "@repo/db";
import { game } from "@repo/db/drizzle-schema";
import { user } from "@repo/db/drizzle-schema-auth";
import { call } from "@orpc/server";

import { startD1 } from "../d1.test-utils.ts";
import { createAuth } from "../identity/auth.ts";
import { OAUTH_SESSION_PREFIX } from "../identity/oauth-token.ts";
import type { ORPCContext } from "../orpc.ts";
import type { ArtifactsConfig } from "../source/artifacts.ts";
import { startUpstream } from "../upstream.test-utils.ts";
import type { UpstreamRequest } from "../upstream.test-utils.ts";
import { serveSourceFile } from "./game-source.ts";
import { gamesRouter } from "./games-router.ts";

const d1 = await startD1();

after(d1.close);

const { db } = d1;

const SHARED = "a".repeat(40);
const OLDER = "b".repeat(40);
const FORKED = "c".repeat(40);

const FILES = new Map([
  ["art/logo.png", "png-bytes"],
  ["art/logo.svg", "<svg onload=alert(1)>"],
  ["index.html", "<script>alert(1)</script>"],
  ["src/main.ts", "export const x = 1;\n"],
]);

const treeEntries = [
  { hash: "1".repeat(40), path: "art", type: "tree" },
  ...[...FILES].map(([path, text], index) => ({
    hash: String(index + 2).repeat(40),
    path,
    size: text.length,
    type: "blob",
  })),
  { hash: "9".repeat(40), path: "src", type: "tree" },
];

const envelope = (result: JsonValue) => ({
  json: { errors: [], messages: [], result, success: true },
});

const reply = (request: UpstreamRequest) => {
  const route = request.url.pathname.replace("/accounts/acct/artifacts/namespaces/games", "");

  if (route.endsWith("/tree")) {
    return envelope({ entries: treeEntries, tree_hash: "0".repeat(40), truncated: false });
  }

  if (route.endsWith("/file")) {
    const text = FILES.get(request.url.searchParams.get("path") ?? "");

    return text === undefined
      ? { json: { errors: [{ message: "no such file" }], success: false }, status: 404 }
      : { text };
  }

  if (route.endsWith("/shallow-fork")) {
    return envelope({ head: FORKED });
  }

  if (route === "/repos" && request.method === "POST") {
    return envelope({ name: "repo" });
  }

  return { json: { errors: [{ message: "no route" }], success: false }, status: 404 };
};

const upstream = await startUpstream(reply);

after(upstream.close);

const artifacts: ArtifactsConfig = {
  accountId: "acct",
  apiBaseUrl: upstream.origin,
  apiToken: "artifacts-token",
  namespace: "games",
};

const signing = { baseUrl: "https://vibedgames.test", secret: "signing-secret" };

const auth = createAuth({ baseURL: "http://localhost:3000", db, secret: "test-secret" });

const now = new Date();

const contextAs = (
  userId: string | null,
  { oauthScopes = null }: { oauthScopes?: readonly string[] | null } = {},
) =>
  ({
    ai: undefined,
    artifacts,
    auth,
    billing: undefined,
    db,
    decision: undefined,
    headers: new Headers(),
    issueTracker: undefined,
    media: undefined,
    mediaJobs: undefined,
    oauthScopes,
    productionURL: undefined,
    r2: undefined,
    sendsEmail: false,
    session:
      userId === null
        ? null
        : {
            session: {
              createdAt: now,
              expiresAt: now,
              id: `session-${userId}`,
              ipAddress: null,
              token: oauthScopes === null ? `token-${userId}` : `${OAUTH_SESSION_PREFIX}${userId}`,
              updatedAt: now,
              userAgent: null,
              userId,
            },
            user: {
              banned: false,
              createdAt: now,
              email: `${userId}@vibedgames.com`,
              emailVerified: true,
              id: userId,
              name: userId,
              role: "user",
              updatedAt: now,
            },
          },
    signing,
  }) satisfies ORPCContext;

const anonymous = contextAs(null);
const owner = contextAs("owner");
const stranger = contextAs("stranger");

const source = async (slug: string, context: ORPCContext) =>
  await call(gamesRouter.source, { slug }, { context });

const serve = async (slug: string, commit: string, path: string, query = "") =>
  await serveSourceFile({
    artifacts,
    commit,
    db,
    path,
    query: new URLSearchParams(query),
    secret: signing.secret,
    slug,
  });

const shallowForks = () =>
  upstream.requests.filter((request) => request.url.pathname.endsWith("/shallow-fork")).length;

const statusOf = async (slug: string, commit: string, path: string, query = "") => {
  const res = await serve(slug, commit, path, query);

  return res.status;
};

before(async () => {
  await db.insert(user).values([
    { email: "owner@vibedgames.com", id: "owner", name: "Owner" },
    { email: "stranger@vibedgames.com", id: "stranger", name: "Stranger" },
  ]);
  await db.insert(game).values([
    {
      id: "game-pong",
      name: "Pong",
      remixable: true,
      slug: "pong",
      sourceCommit: SHARED,
      userId: "owner",
    },
    { id: "game-secret", name: "Secret", slug: "secret", sourceCommit: SHARED, userId: "owner" },
  ]);
});

describe("games.source", () => {
  test("lists a remixable game's files to anyone, with plain URLs at its shared commit", async () => {
    const listing = await source("pong", anonymous);

    assert.equal(listing.commit, SHARED);
    assert.equal(listing.owned, false);
    assert.equal(listing.files[3]?.executable, false);
    assert.deepEqual(
      listing.files.map((file) => file.path),
      ["art/logo.png", "art/logo.svg", "index.html", "src/main.ts"],
    );
    assert.equal(
      listing.files[3]?.url,
      `https://vibedgames.test/api/games/pong/source/${SHARED}/src/main.ts`,
    );
    assert.equal(
      listing.totalBytes,
      [...FILES.values()].reduce((acc, text) => acc + text.length, 0),
    );
  });

  test("keeps a private game's source from everyone but its owner", async () => {
    await assert.rejects(source("secret", anonymous), { code: "NOT_FOUND" });
    await assert.rejects(source("secret", stranger), { code: "NOT_FOUND" });
    await assert.rejects(source("secret", contextAs("owner", { oauthScopes: [] })), {
      code: "NOT_FOUND",
    });

    const listing = await source("secret", owner);
    const scoped = await source("secret", contextAs("owner", { oauthScopes: ["games:read"] }));

    assert.equal(listing.owned, true);
    assert.match(listing.files[0]?.url ?? "", /\?exp=\d+&sig=/u);
    assert.equal(scoped.files.length, 4);
  });
});

describe("source files", () => {
  test("serves a remixable game's shared commit and no other", async () => {
    const shared = await serve("pong", SHARED, "src/main.ts");

    assert.equal(shared.status, 200);
    assert.equal(shared.headers.get("cache-control"), "public, max-age=300");
    assert.equal(await shared.text(), FILES.get("src/main.ts"));
    assert.equal(await statusOf("pong", OLDER, "src/main.ts"), 404);
    assert.equal(await statusOf("pong", SHARED, "missing.ts"), 404);
  });

  test("serves a private game's file only on the URL its listing signed", async () => {
    const listing = await source("secret", owner);
    const signed = new URL(listing.files[3]?.url ?? "");
    const query = signed.search.slice(1);

    assert.equal(await statusOf("secret", SHARED, "src/main.ts"), 404);
    assert.equal(await statusOf("secret", SHARED, "src/main.ts", query), 200);
    assert.equal(await statusOf("secret", OLDER, "src/main.ts", query), 404);
    assert.equal(await statusOf("pong", SHARED, "src/main.ts", query), 200);
    const sig = signed.searchParams.get("sig") ?? "";
    const forged = new URLSearchParams(query);
    forged.set("sig", `${sig.startsWith("0") ? "1" : "0"}${sig.slice(1)}`);
    assert.equal(await statusOf("secret", SHARED, "src/main.ts", forged.toString()), 404);
  });

  test("never lets the web host render a game's markup", async () => {
    for (const path of ["index.html", "art/logo.svg"]) {
      // oxlint-disable-next-line no-await-in-loop -- two requests, checked in turn
      const res = await serve("pong", SHARED, path);

      assert.equal(res.headers.get("content-type"), "application/octet-stream");
      assert.equal(res.headers.get("content-disposition"), "attachment");
      assert.equal(res.headers.get("content-security-policy"), "sandbox; default-src 'none'");
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    }

    const image = await serve("pong", SHARED, "art/logo.png");

    assert.equal(image.headers.get("content-type"), "image/png");
    assert.equal(image.headers.get("content-disposition"), "inline");
  });

  test("refuses a path that climbs or a commit that is not one", async () => {
    assert.equal(await statusOf("pong", SHARED, "../secret/index.html"), 404);
    assert.equal(await statusOf("pong", "main", "index.html"), 404);
  });
});

describe("games.fork", () => {
  test("copies the shared commit, without history, into a new game as remixable as the original", async () => {
    const forked = await call(
      gamesRouter.fork,
      { slug: "pong", target: "pong-remix" },
      { context: stranger },
    );

    const forkRequest = upstream.requests.find((request) =>
      request.url.pathname.endsWith("/shallow-fork"),
    );

    const row = await db.query.game.findFirst({ where: { slug: "pong-remix" } });

    assert.equal(forked.commit, FORKED);
    assert.equal(forked.forkedFrom, "pong");
    assert.equal(forked.owned, true);
    assert.equal(forked.remixable, true);
    assert.deepEqual(JSON.parse(forkRequest?.body ?? "null"), {
      commit: SHARED,
      message: "Fork of pong",
      source: { name: "game-game-pong", namespace: "games" },
    });
    assert.equal(row?.userId, "stranger");
    assert.equal(row?.forkedFromId, "game-pong");
    assert.equal(row?.sourceCommit, FORKED);
    assert.equal(row?.currentDeploymentId, null);
  });

  test("keeps a fork of a private game private", async () => {
    const forked = await call(
      gamesRouter.fork,
      { slug: "secret", target: "secret-copy" },
      { context: owner },
    );

    assert.equal(forked.remixable, false);
  });

  test("answers a retry of a finished fork without copying again", async () => {
    const forksBefore = shallowForks();

    const again = await call(
      gamesRouter.fork,
      { slug: "pong", target: "pong-remix" },
      { context: stranger },
    );

    assert.equal(again.commit, FORKED);
    assert.equal(shallowForks(), forksBefore);
  });

  test("answers a retry of a finished fork after the original goes private", async () => {
    await db.update(game).set({ remixable: false }).where(eq(game.id, "game-pong"));

    try {
      const again = await call(
        gamesRouter.fork,
        { slug: "pong", target: "pong-remix" },
        { context: stranger },
      );

      assert.equal(again.commit, FORKED);
      await assert.rejects(
        call(gamesRouter.fork, { slug: "pong", target: "pong-other" }, { context: stranger }),
        { code: "NOT_FOUND" },
      );
    } finally {
      await db.update(game).set({ remixable: true }).where(eq(game.id, "game-pong"));
    }
  });

  test("refuses a slug someone else holds and a private game of someone else's", async () => {
    await assert.rejects(
      call(gamesRouter.fork, { slug: "pong", target: "pong-remix" }, { context: owner }),
      { code: "CONFLICT" },
    );
    await assert.rejects(
      call(gamesRouter.fork, { slug: "secret", target: "my-secret" }, { context: stranger }),
      { code: "NOT_FOUND" },
    );
  });
});
