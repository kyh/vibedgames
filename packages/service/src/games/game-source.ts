import { eq } from "@repo/db";
import { game } from "@repo/db/drizzle-schema";
import type { Db } from "@repo/db/drizzle-client";
import { contentTypeForPath } from "@repo/contract/games/content-types";
import { fileSchema, MAX_SOURCE_FILE_SIZE } from "@repo/contract/games/games-schema";
import { ORPCError } from "@orpc/server";

import type { ArtifactsConfig } from "../source/artifacts.ts";
import {
  ensureRepo,
  listTree,
  objectsAt,
  readFile,
  repoName,
  repoRemote,
} from "../source/artifacts.ts";
import type { SourceFile } from "../source/commit-source.ts";
import { commitSource } from "../source/commit-source.ts";
import type { R2Config, UrlSigning } from "../storage/signed-urls.ts";
import { signSourceQuery, verifySourceQuery } from "../storage/signed-urls.ts";
import { forEachBundleFile } from "./bundle-extract.ts";

const COMMIT_RE = /^[0-9a-f]{40}$/u;

type GameRow = typeof game.$inferSelect;

// WARNING: never name the person here; their email would ride along into every public fork.
const AUTHOR = { email: "deploy@vibedgames.com", name: "Vibedgames" };

export const requireArtifacts = (artifacts: ArtifactsConfig | undefined) => {
  if (!artifacts) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "Game source is not configured on this server.",
    });
  }

  return artifacts;
};

const isSourcePath = (path: string) =>
  fileSchema.shape.path.safeParse(path).success && path !== ".git" && !path.startsWith(".git/");

/**
 * Commits a publish's source to the game's repo and returns the commit: the
 * archive at `archiveKey` when the caller sent one, else the deployed files.
 */
export const commitDeploymentSource = async ({
  archiveKey,
  artifacts,
  deployedFiles,
  gameId,
  r2,
  slug,
}: {
  archiveKey: string | null;
  artifacts: ArtifactsConfig;
  deployedFiles: readonly { path: string; r2Key: string }[];
  gameId: string;
  r2: R2Config;
  slug: string;
}) => {
  const name = repoName(gameId);
  await ensureRepo(artifacts, name, `Source of ${slug}.vibedgames.com`);
  const remote = await repoRemote(artifacts, name, "write");

  const files = async (add: (file: SourceFile) => Promise<void>) => {
    const archive = archiveKey === null ? null : await r2.bucket.get(archiveKey);

    if (archive) {
      await forEachBundleFile(
        archive.body,
        { maxFileBytes: MAX_SOURCE_FILE_SIZE },
        async (file) => {
          if (isSourcePath(file.path)) {
            await add({
              bytes: file.bytes,
              mode: file.executable ? "100755" : "100644",
              path: file.path,
            });
          }
        },
      );

      return;
    }

    for (const row of deployedFiles) {
      // oxlint-disable-next-line no-await-in-loop -- one file in memory at a time (128 MB Worker limit)
      const object = await r2.bucket.get(row.r2Key);

      if (!object) {
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: `"${row.path}" is missing from storage.`,
        });
      }

      // oxlint-disable-next-line no-await-in-loop -- one file in memory at a time (128 MB Worker limit)
      await add({ bytes: new Uint8Array(await object.arrayBuffer()), path: row.path });
    }
  };

  try {
    const { commit } = await commitSource({
      author: { ...AUTHOR, time: Math.floor(Date.now() / 1000) },
      existingObjects: async (head) => await objectsAt(artifacts, name, head),
      files,
      message: `Deploy ${slug}`,
      remote,
    });

    return commit;
  } catch (error) {
    if (error instanceof ORPCError) {
      throw error;
    }

    throw new ORPCError("BAD_GATEWAY", {
      cause: error,
      message: `Could not save the source: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
};

const forkedFromSlug = async (db: Db, row: GameRow) => {
  if (row.forkedFromId === null) {
    return null;
  }

  const origin = await db.query.game.findFirst({ where: { id: row.forkedFromId } });

  return origin?.slug ?? null;
};

/** Whether `userId` may read the game's source: its owner always, anyone once it is remixable. */
export const canReadSource = (row: GameRow, userId: string | undefined) =>
  row.userId === userId || row.remixable;

/** The game's files at its source commit, each with a URL to fetch it from this host. */
export const sourceListing = async ({
  artifacts,
  db,
  row,
  signing,
  userId,
}: {
  artifacts: ArtifactsConfig;
  db: Db;
  row: GameRow;
  signing: UrlSigning;
  userId: string | undefined;
}) => {
  const commit = row.sourceCommit;

  if (commit === null) {
    throw new ORPCError("NOT_FOUND", {
      message: `"${row.slug}" has no source yet: deploy it first.`,
    });
  }

  const { entries } = await listTree(artifacts, repoName(row.id), commit);

  const signedQuery = row.remixable
    ? null
    : await signSourceQuery({ commit, gameId: row.id, signing });

  const query = signedQuery === null ? "" : `?${signedQuery.toString()}`;

  const base = new URL(`/api/games/${row.slug}/source/${commit}/`, signing.baseUrl).toString();

  const files = entries
    .filter((entry) => entry.type === "blob" || entry.type === "exec")
    .map((entry) => ({
      executable: entry.type === "exec",
      path: entry.path,
      size: entry.size,
      url: `${base}${entry.path.split("/").map(encodeURIComponent).join("/")}${query}`,
    }))
    .toSorted((a, b) => (a.path < b.path ? -1 : 1));

  return {
    commit,
    files,
    forkedFrom: await forkedFromSlug(db, row),
    name: row.name,
    owned: row.userId === userId,
    remixable: row.remixable,
    slug: row.slug,
    totalBytes: files.reduce((acc, file) => acc + file.size, 0),
  };
};

const INLINE_TYPES = new Set(["image/avif", "image/gif", "image/jpeg", "image/png", "image/webp"]);

const notFound = () =>
  Response.json({ error: { code: "NOT_FOUND", message: "not found" } }, { status: 404 });

/**
 * Serves one file of a game's source at `commit`: to anyone when the game is
 * remixable and `commit` is the one it shares, else only on a signed query
 * {@link sourceListing} minted. Backs `/api/games/{slug}/source/{commit}/{path}`.
 */
export const serveSourceFile = async ({
  artifacts,
  commit,
  db,
  path,
  query,
  secret,
  slug,
}: {
  artifacts: ArtifactsConfig | undefined;
  commit: string;
  db: Db;
  path: string;
  query: URLSearchParams;
  secret: string | undefined;
  slug: string;
}) => {
  if (!artifacts || !COMMIT_RE.test(commit) || !isSourcePath(path)) {
    return notFound();
  }

  const row = await db.query.game.findFirst({ where: { slug } });

  if (!row) {
    return notFound();
  }

  const shared = row.remixable && row.sourceCommit === commit;

  const signed =
    !shared &&
    secret !== undefined &&
    (await verifySourceQuery(query, { commit, gameId: row.id, secret }));

  if (!shared && !signed) {
    return notFound();
  }

  const file = await readFile(artifacts, repoName(row.id), commit, path);

  if (!file) {
    return notFound();
  }

  const type = contentTypeForPath(path);
  const inline = INLINE_TYPES.has(type);

  // WARNING: this is user code on the web host; anything but a raster image must never render here.
  return new Response(file.body, {
    headers: {
      "cache-control": shared ? "public, max-age=300" : "private, no-store",
      "content-disposition": inline ? "inline" : "attachment",
      "content-security-policy": "sandbox; default-src 'none'",
      "content-type": inline ? type : "application/octet-stream",
      "x-content-type-options": "nosniff",
    },
  });
};

/** Points the game at `commit` as its source. */
export const setSourceCommit = async (db: Db, gameId: string, commit: string) => {
  await db.update(game).set({ sourceCommit: commit }).where(eq(game.id, gameId));
};
