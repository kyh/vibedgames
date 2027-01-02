import { and, count, eq, inArray, sql, sum } from "@repo/db";
import { deployment, deploymentFile, game } from "@repo/db/drizzle-schema";
import type { PresignedFile } from "@repo/contract/games/games-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { contentTypeForPath } from "@repo/contract/games/content-types";
import {
  COVER_PATH,
  coverKey,
  gameOrigin,
  OG_IMAGE_CANDIDATES,
} from "@repo/contract/games/game-origin";
import type { Db } from "@repo/db/drizzle-client";
import {
  fileSchema,
  MAX_FILE_COUNT,
  MAX_FILE_SIZE,
  MAX_TOTAL_SIZE,
} from "@repo/contract/games/games-schema";
import { ORPCError } from "@orpc/server";

import { os, requireAdmin, requireSession } from "../orpc.ts";
import type { DecodedFile } from "./inline-files.ts";
import { decodeInlineFiles, sha256Hex } from "./inline-files.ts";
import type { R2Config, UrlSigning } from "../storage/signed-urls.ts";
import { deletePrefix, signDirectUploadUrl, signUploadUrl } from "../storage/signed-urls.ts";
import type { ArtifactsConfig } from "../source/artifacts.ts";
import { deleteRepo, ensureRepo, repoName, shallowFork } from "../source/artifacts.ts";
import { browseGames } from "./browse.ts";
import { forEachBundleFile } from "./bundle-extract.ts";
import {
  canReadSource,
  commitDeploymentSource,
  requireArtifacts,
  setSourceCommit,
  sourceListing,
} from "./game-source.ts";
import { isSlugReserved } from "./reserved-slugs.ts";

const sourceKeyFor = (gameId: string, deploymentId: string) =>
  `sources/${gameId}/${deploymentId}/source.tgz`;

const bundleKeyFor = (gameId: string, deploymentId: string) =>
  `bundles/${gameId}/${deploymentId}.tgz`;

const requireR2 = (r2: R2Config | undefined) => {
  if (!r2) {
    throw new ORPCError("INTERNAL_SERVER_ERROR", {
      message: "R2 is not configured on this worker.",
    });
  }

  return r2;
};

const requireSigning = (signing: UrlSigning | undefined) => {
  if (!signing) {
    throw new ORPCError("INTERNAL_SERVER_ERROR", {
      message: "Upload URLs are not configured on this worker.",
    });
  }

  return signing;
};

const INSERT_BATCH_SIZE = 10;

const publicGameUrl = (productionURL: string | undefined, slug: string) =>
  gameOrigin(productionURL ?? "https://www.vibedgames.com", slug);

const COVER_EXTENSIONS = { "video/mp4": "mp4", "video/webm": "webm" } as const;

const claimGame = async (
  db: Db,
  userId: string,
  { create = true, name, slug }: { create?: boolean; name?: string; slug: string },
) => {
  let row = await db.query.game.findFirst({ where: { slug } });

  if (!row && !create) {
    throw new ORPCError("NOT_FOUND", { message: "Deployment not found." });
  }

  if (!row) {
    await db
      .insert(game)
      .values({ id: crypto.randomUUID(), name: name ?? null, remixable: true, slug, userId })
      .onConflictDoNothing({ target: game.slug });
    row = await db.query.game.findFirst({ where: { slug } });
  }

  if (row?.userId !== userId) {
    throw new ORPCError("FORBIDDEN", { message: `Slug "${slug}" is already taken.` });
  }

  if (name !== undefined && name !== "" && name !== row.name) {
    await db.update(game).set({ name }).where(eq(game.id, row.id));
  }

  return row;
};

const stageDeployment = async (db: Db, gameId: string, deploymentId: string | undefined) => {
  if (deploymentId === undefined) {
    const id = crypto.randomUUID();
    await db
      .insert(deployment)
      .values({ fileCount: 0, gameId, id, status: "pending", totalBytes: 0 });

    return id;
  }

  const staged = await db.query.deployment.findFirst({ where: { gameId, id: deploymentId } });

  if (!staged) {
    throw new ORPCError("NOT_FOUND", {
      message: "Deployment not found: start a new upload without a deploymentId.",
    });
  }

  if (staged.status !== "pending") {
    throw new ORPCError("BAD_REQUEST", { message: `Deployment already ${staged.status}.` });
  }

  return staged.id;
};

const deploymentTotals = async (db: Db, deploymentId: string) => {
  const [row] = await db
    .select({ bytes: sum(deploymentFile.size), files: count() })
    .from(deploymentFile)
    .where(eq(deploymentFile.deploymentId, deploymentId));

  return { bytes: Number(row?.bytes ?? 0), files: row?.files ?? 0 };
};

const assertDistinctPaths = (files: DecodedFile[], presign: PresignedFile[]) => {
  const seen = new Set(files.map((f) => f.path));

  for (const f of presign) {
    if (seen.has(f.path)) {
      throw new ORPCError("BAD_REQUEST", { message: `Duplicate path "${f.path}" in upload.` });
    }

    seen.add(f.path);
  }
};

const assertUploadBudget = (
  staged: { bytes: number; files: number },
  files: DecodedFile[],
  presign: PresignedFile[],
) => {
  const incoming =
    files.reduce((acc, f) => acc + f.bytes.byteLength, 0) +
    presign.reduce((acc, f) => acc + f.size, 0);

  if (staged.bytes + incoming > MAX_TOTAL_SIZE) {
    throw new ORPCError("BAD_REQUEST", {
      message: `Deployment would exceed the ${MAX_TOTAL_SIZE}-byte limit.`,
    });
  }

  if (staged.files + files.length + presign.length > MAX_FILE_COUNT) {
    throw new ORPCError("BAD_REQUEST", {
      message: `Deployment would exceed ${MAX_FILE_COUNT} files.`,
    });
  }
};

type FileRow = typeof deploymentFile.$inferInsert;

const batchesOf = <T>(items: readonly T[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );

const upsertFileRows = async (db: Db, rows: FileRow[]) => {
  await runInOrder(batchesOf(rows, INSERT_BATCH_SIZE), async (batch) => {
    await db
      .insert(deploymentFile)
      .values(batch)
      .onConflictDoUpdate({
        set: {
          contentType: sql`excluded.content_type`,
          sha256: sql`excluded.sha256`,
          size: sql`excluded.size`,
        },
        target: [deploymentFile.deploymentId, deploymentFile.path],
      });
  });
};

const writeUploadedFiles = async (
  db: Db,
  r2: R2Config,
  { deploymentId, files, gameId }: { deploymentId: string; files: DecodedFile[]; gameId: string },
) => {
  const rows = await Promise.all(
    files.map(async (f) => {
      const r2Key = `games/${gameId}/${deploymentId}/${f.path}`;
      await r2.bucket.put(r2Key, f.bytes, { httpMetadata: { contentType: f.contentType } });

      return {
        contentType: f.contentType,
        deploymentId,
        path: f.path,
        r2Key,
        sha256: await sha256Hex(f.bytes),
        size: f.bytes.byteLength,
      };
    }),
  );

  await upsertFileRows(db, rows);
};

const presignUploads = async (
  db: Db,
  signing: UrlSigning,
  { deploymentId, files, gameId }: { deploymentId: string; files: PresignedFile[]; gameId: string },
) => {
  const rows = files.map((f) => ({
    contentType: f.contentType ?? contentTypeForPath(f.path),
    deploymentId,
    path: f.path,
    r2Key: `games/${gameId}/${deploymentId}/${f.path}`,
    sha256: f.sha256,
    size: f.size,
  }));

  await upsertFileRows(db, rows);

  return await Promise.all(
    rows.map(async (row) => ({
      headers: { "content-type": row.contentType },
      path: row.path,
      url: await signUploadUrl({
        contentType: row.contentType,
        signing,
        key: row.r2Key,
      }),
    })),
  );
};

const presignSourceArchive = async (
  db: Db,
  signing: UrlSigning,
  { bytes, deploymentId, gameId }: { bytes: number; deploymentId: string; gameId: string },
) => {
  const sourceKey = sourceKeyFor(gameId, deploymentId);
  await db.update(deployment).set({ sourceBytes: bytes }).where(eq(deployment.id, deploymentId));

  return {
    headers: { "content-type": "application/gzip" },
    url: await signUploadUrl({
      contentType: "application/gzip",
      signing,
      key: sourceKey,
    }),
  };
};

const assertFilesStored = async (
  db: Db,
  r2: R2Config,
  { deploymentId, gameId }: { deploymentId: string; gameId: string },
) => {
  const stored = new Map<string, number>();

  const listFrom: (cursor: string | undefined) => Promise<void> = async (cursor) => {
    const listed = await r2.bucket.list({
      cursor,
      limit: 1000,
      prefix: `games/${gameId}/${deploymentId}/`,
    });

    for (const object of listed.objects) {
      stored.set(object.key, object.size);
    }

    if (listed.truncated && listed.cursor !== undefined) {
      await listFrom(listed.cursor);
    }
  };

  await listFrom(undefined);

  const rows = await db.query.deploymentFile.findMany({ where: { deploymentId } });
  const missing = rows.filter((row) => stored.get(row.r2Key) !== row.size).map((row) => row.path);

  if (missing.length > 0) {
    const shown = missing.slice(0, 10).map((path) => `"${path}"`);
    const more = missing.length > shown.length ? ` and ${missing.length - shown.length} more` : "";
    throw new ORPCError("BAD_REQUEST", {
      message: `Not uploaded at its declared size: ${shown.join(", ")}${more}. PUT each to its URL from \`uploads\`; an expired URL is renewed by calling again with the file in \`presign\`.`,
    });
  }
};

const extractBundle = async (
  db: Db,
  r2: R2Config,
  { deploymentId, gameId }: { deploymentId: string; gameId: string },
) => {
  const bundleKey = bundleKeyFor(gameId, deploymentId);
  const object = await r2.bucket.get(bundleKey);

  if (!object) {
    return;
  }

  let { bytes, files: fileCount } = await deploymentTotals(db, deploymentId);
  const rows: FileRow[] = [];
  const seen = new Set<string>();
  await forEachBundleFile(object.body, { maxFileBytes: MAX_FILE_SIZE }, async (file) => {
    if (!fileSchema.shape.path.safeParse(file.path).success) {
      throw new ORPCError("BAD_REQUEST", {
        message: `Bundle: "${file.path}" is not a valid path.`,
      });
    }

    if (seen.has(file.path)) {
      throw new ORPCError("BAD_REQUEST", { message: `Bundle: "${file.path}" appears twice.` });
    }

    seen.add(file.path);
    bytes += file.bytes.byteLength;
    fileCount += 1;

    if (bytes > MAX_TOTAL_SIZE || fileCount > MAX_FILE_COUNT) {
      throw new ORPCError("BAD_REQUEST", {
        message: `Bundle: a deployment holds at most ${MAX_FILE_COUNT} files and ${MAX_TOTAL_SIZE} bytes.`,
      });
    }

    const contentType = contentTypeForPath(file.path);
    const r2Key = `games/${gameId}/${deploymentId}/${file.path}`;
    await r2.bucket.put(r2Key, file.bytes, { httpMetadata: { contentType } });
    rows.push({
      contentType,
      deploymentId,
      path: file.path,
      r2Key,
      sha256: await sha256Hex(file.bytes),
      size: file.bytes.byteLength,
    });
  });
  await upsertFileRows(db, rows);
  await r2.bucket.delete(bundleKey);
};

const storedSourceArchive = async (
  db: Db,
  r2: R2Config,
  { deploymentId, gameId }: { deploymentId: string; gameId: string },
) => {
  const staged = await db.query.deployment.findFirst({ where: { id: deploymentId } });

  if (staged?.sourceBytes === undefined || staged.sourceBytes === null) {
    return null;
  }

  const key = sourceKeyFor(gameId, deploymentId);
  const object = await r2.bucket.head(key);

  if (object?.size !== staged.sourceBytes) {
    throw new ORPCError("BAD_REQUEST", {
      message:
        "The source archive is not uploaded at its declared size. PUT it to `sourceUpload`; an expired URL is renewed by calling again with `sourceArchive`.",
    });
  }

  return key;
};

const publishDeployment = async (
  context: { artifacts?: ArtifactsConfig; db: Db; r2: R2Config },
  {
    deploymentId,
    gameId,
    remixable,
    slug,
  }: { deploymentId: string; gameId: string; remixable: boolean | undefined; slug: string },
) => {
  const { artifacts, db, r2 } = context;

  const index = await db.query.deploymentFile.findFirst({
    where: { deploymentId, path: "index.html" },
  });

  if (!index) {
    throw new ORPCError("BAD_REQUEST", {
      message:
        "Deployment must contain index.html at the root before it can publish. A bundle puts it there when made from inside the build folder: `tar -czf game.tgz -C dist .`.",
    });
  }

  await assertFilesStored(db, r2, { deploymentId, gameId });
  const archiveKey = await storedSourceArchive(db, r2, { deploymentId, gameId });

  const sourceCommit = artifacts
    ? await commitDeploymentSource({
        archiveKey,
        artifacts,
        deployedFiles: await db.query.deploymentFile.findMany({ where: { deploymentId } }),
        gameId,
        r2,
        slug,
      })
    : null;

  const current = await db.query.game.findFirst({ where: { id: gameId } });

  const live: Partial<Pick<GameRow, "currentDeploymentId" | "remixable" | "sourceCommit">> = {
    currentDeploymentId: deploymentId,
  };

  if (sourceCommit !== null) {
    live.sourceCommit = sourceCommit;
  }

  if (remixable !== undefined) {
    live.remixable = remixable;
  }

  await db.update(deployment).set({ status: "ready" }).where(eq(deployment.id, deploymentId));

  const pointed = await db
    .update(game)
    .set(live)
    .where(
      and(
        eq(game.id, gameId),
        sql`EXISTS (SELECT 1 FROM ${deployment} WHERE ${deployment.id} = ${deploymentId})`,
      ),
    )
    .returning({ id: game.id });

  if (pointed.length === 0) {
    throw new ORPCError("CONFLICT", {
      message:
        "This deployment was removed while it was publishing: another deploy of the game went live first, or the game was deleted. Deploy again to put this one up.",
    });
  }

  if (archiveKey !== null) {
    await r2.bucket.delete(archiveKey);
  }

  const stale = await db
    .delete(deployment)
    .where(
      and(
        eq(deployment.gameId, gameId),
        sql`${deployment.id} <> (select ${game.currentDeploymentId} from ${game} where ${game.id} = ${gameId})`,
      ),
    )
    .returning({ id: deployment.id });

  await runInOrder(stale, async ({ id }) => {
    await deletePrefix({ prefix: `games/${gameId}/${id}/`, r2 });
    await deletePrefix({ prefix: `sources/${gameId}/${id}/`, r2 });
    await r2.bucket.delete(bundleKeyFor(gameId, id));
  });

  return { remixable: live.remixable ?? current?.remixable ?? false, sourceCommit };
};

const forkedFromSlugs = async (db: Db, ids: readonly string[]) => {
  const origins =
    ids.length > 0
      ? await db
          .select({ id: game.id, slug: game.slug })
          .from(game)
          .where(inArray(game.id, [...ids]))
      : [];

  return new Map(origins.map((origin) => [origin.id, origin.slug]));
};

type GameRow = typeof game.$inferSelect;

const summarize = async (db: Db, productionURL: string | undefined, games: GameRow[]) => {
  const currentIds = games.flatMap((g) =>
    g.currentDeploymentId === null ? [] : [g.currentDeploymentId],
  );

  const deployments =
    currentIds.length > 0
      ? await db
          .select({
            createdAt: deployment.createdAt,
            fileCount: deployment.fileCount,
            id: deployment.id,
            status: deployment.status,
            totalBytes: deployment.totalBytes,
          })
          .from(deployment)
          .where(inArray(deployment.id, currentIds))
      : [];

  const byId = new Map(deployments.map((d) => [d.id, d]));

  const origins = await forkedFromSlugs(
    db,
    games.flatMap((g) => (g.forkedFromId === null ? [] : [g.forkedFromId])),
  );

  const covers =
    currentIds.length > 0
      ? await db
          .select({ deploymentId: deploymentFile.deploymentId, path: deploymentFile.path })
          .from(deploymentFile)
          .where(
            and(
              inArray(deploymentFile.deploymentId, currentIds),
              inArray(deploymentFile.path, OG_IMAGE_CANDIDATES),
            ),
          )
      : [];

  const coverUrl = ({ currentDeploymentId, slug }: GameRow) => {
    const file = OG_IMAGE_CANDIDATES.find((path) =>
      covers.some((cover) => cover.deploymentId === currentDeploymentId && cover.path === path),
    );

    return file === undefined ? null : `${publicGameUrl(productionURL, slug)}/${file}`;
  };

  return games.map((g) => ({
    coverUrl: coverUrl(g),
    createdAt: g.createdAt,
    currentDeploymentId: g.currentDeploymentId,
    deployment: g.currentDeploymentId === null ? null : (byId.get(g.currentDeploymentId) ?? null),
    forkedFrom: g.forkedFromId === null ? null : (origins.get(g.forkedFromId) ?? null),
    id: g.id,
    name: g.name,
    remixable: g.remixable,
    slug: g.slug,
    sourceCommit: g.sourceCommit,
    updatedAt: g.updatedAt,
    userId: g.userId,
  }));
};

const readableGame = async (db: Db, slug: string, userId: string | undefined) => {
  const row = await db.query.game.findFirst({ where: { slug } });

  if (!row || !canReadSource(row, userId)) {
    throw new ORPCError("NOT_FOUND", {
      message: `No source to read for "${slug}": it isn't yours and its owner hasn't made it remixable.`,
    });
  }

  return row;
};

const claimFork = async (
  db: Db,
  userId: string,
  { name, origin, target }: { name: string | null; origin: GameRow; target: string },
) => {
  await db
    .insert(game)
    .values({
      forkedFromId: origin.id,
      id: crypto.randomUUID(),
      name,
      remixable: origin.remixable,
      slug: target,
      userId,
    })
    .onConflictDoNothing({ target: game.slug });
  const row = await db.query.game.findFirst({ where: { slug: target } });

  if (
    row?.userId !== userId ||
    row.forkedFromId !== origin.id ||
    row.currentDeploymentId !== null
  ) {
    throw new ORPCError("CONFLICT", {
      message: `Slug "${target}" is already taken; pick another.`,
    });
  }

  return row;
};

const authed = os.games.use(requireSession);
const admin = authed.use(requireAdmin);

export const gamesRouter = {
  /** The site's featured games, filtered by `query` words (all must match) and `tag`. */
  browse: os.games.browse.handler(({ input }) => browseGames(input)),

  /**
   * Signs the upload of a cover video, named by its contents and kept beside the game's deployments.
   * It goes straight to R2 where the Worker holds a storage key, else through `/api/upload`.
   */
  cover: admin.cover.handler(async ({ context, input: { contentType, sha256, size, slug } }) => {
    const { s3 } = requireR2(context.r2);
    const row = await context.db.query.game.findFirst({ where: { slug } });

    if (!row) {
      throw new ORPCError("NOT_FOUND", { message: `No game "${slug}" yet: deploy it first.` });
    }

    const file = `${sha256.slice(0, 16)}.${COVER_EXTENSIONS[contentType]}`;
    const key = coverKey(row.id, file);

    const url =
      s3 === undefined
        ? await signUploadUrl({ contentType, key, signing: requireSigning(context.signing) })
        : await signDirectUploadUrl({ contentType, key, s3, size });

    return {
      coverUrl: `${publicGameUrl(context.productionURL, slug)}${COVER_PATH}${file}`,
      upload: { headers: { "content-type": contentType }, url },
    };
  }),

  /**
   * Hard-delete a game: drop the game row (cascades to deployment +
   * deploymentFile) and clear its R2 prefix.
   */
  delete: authed.delete.handler(async ({ context, input }) => {
    const r2 = requireR2(context.r2);
    const userId = context.session.user.id;

    const g = await context.db.query.game.findFirst({
      where: { slug: input.slug, userId },
    });

    if (!g) {
      throw new ORPCError("NOT_FOUND", { message: `You have no game "${input.slug}".` });
    }

    if (context.artifacts) {
      await deleteRepo(context.artifacts, repoName(g.id));
    }

    await deletePrefix({ prefix: `games/${g.id}/`, r2 });
    await deletePrefix({ prefix: `sources/${g.id}/`, r2 });
    await deletePrefix({ prefix: `bundles/${g.id}/`, r2 });

    await context.db.update(game).set({ forkedFromId: null }).where(eq(game.forkedFromId, g.id));
    await context.db.delete(game).where(eq(game.id, g.id));

    return { success: true as const };
  }),

  /** A game's files at its source commit: its owner's always, anyone's once remixable. */
  source: os.games.source.handler(async ({ context, input }) => {
    const readsOwn = context.oauthScopes?.includes("games:read") ?? true;

    const userId = readsOwn ? context.session?.user.id : undefined;
    const row = await readableGame(context.db, input.slug, userId);

    return await sourceListing({
      artifacts: requireArtifacts(context.artifacts),
      db: context.db,
      row,
      signing: requireSigning(context.signing),
      userId,
    });
  }),

  /** Copies a readable game's shared source into a new game of the caller's. */
  fork: authed.fork.handler(async ({ context, input }) => {
    const artifacts = requireArtifacts(context.artifacts);
    const signing = requireSigning(context.signing);
    const userId = context.session.user.id;
    const named = await context.db.query.game.findFirst({ where: { slug: input.slug } });

    const done = await context.db.query.game.findFirst({
      where: { slug: input.target, userId },
    });

    if (
      done !== undefined &&
      done.sourceCommit !== null &&
      done.currentDeploymentId === null &&
      done.forkedFromId === (named?.id ?? null)
    ) {
      return await sourceListing({ artifacts, db: context.db, row: done, signing, userId });
    }

    const origin = await readableGame(context.db, input.slug, userId);

    if (origin.sourceCommit === null) {
      throw new ORPCError("NOT_FOUND", { message: `"${input.slug}" has no source yet.` });
    }

    if (isSlugReserved(input.target)) {
      throw new ORPCError("BAD_REQUEST", { message: `Slug "${input.target}" is reserved.` });
    }

    const row = await claimFork(context.db, userId, {
      name: input.name ?? origin.name,
      origin,
      target: input.target,
    });

    if (row.sourceCommit !== null) {
      return await sourceListing({ artifacts, db: context.db, row, signing, userId });
    }

    const target = repoName(row.id);

    await ensureRepo(
      artifacts,
      target,
      `Source of ${input.target}.vibedgames.com, forked from ${origin.slug}`,
    );

    const head = await shallowFork(artifacts, {
      commit: origin.sourceCommit,
      message: `Fork of ${origin.slug}`,
      source: repoName(origin.id),
      target,
    });

    await setSourceCommit(context.db, row.id, head);

    return await sourceListing({
      artifacts,
      db: context.db,
      row: { ...row, sourceCommit: head },
      signing,
      userId,
    });
  }),

  /** Renames one of the caller's games or changes who may read its source. */
  update: authed.update.handler(async ({ context, input }) => {
    const row = await context.db.query.game.findFirst({
      where: { slug: input.slug, userId: context.session.user.id },
    });

    if (!row) {
      throw new ORPCError("NOT_FOUND", { message: `You have no game "${input.slug}".` });
    }

    const changes: Partial<Pick<GameRow, "name" | "remixable">> = {};

    if (input.name !== undefined) {
      changes.name = input.name;
    }

    if (input.remixable !== undefined) {
      changes.remixable = input.remixable;
    }

    if (Object.keys(changes).length > 0) {
      await context.db.update(game).set(changes).where(eq(game.id, row.id));
    }

    const [summary] = await summarize(context.db, context.productionURL, [{ ...row, ...changes }]);

    if (!summary) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "The game vanished." });
    }

    return summary;
  }),

  /**
   * List the authenticated user's games.
   */
  list: authed.list.handler(async ({ context }) => {
    const games = await context.db.query.game.findMany({
      orderBy: { updatedAt: "desc" },
      where: { userId: context.session.user.id },
    });

    return { games: await summarize(context.db, context.productionURL, games) };
  }),

  /**
   * Deploy from files carried in the request. The live deployment stays up
   * while a new one is staged beside it (call after call), and is removed only
   * once `publish` has pointed the game at the new one.
   */
  deploy: authed.deploy.handler(async ({ context, input }) => {
    const r2 = requireR2(context.r2);
    const signing = requireSigning(context.signing);

    if (isSlugReserved(input.slug)) {
      throw new ORPCError("BAD_REQUEST", { message: `Slug "${input.slug}" is reserved.` });
    }

    if (input.remixable !== undefined && !input.publish) {
      throw new ORPCError("BAD_REQUEST", {
        message:
          "Pass `remixable` on the call with `publish: true`: it changes who may read the source once the deploy is live.",
      });
    }

    const files = await decodeInlineFiles(context, input.files);
    assertDistinctPaths(files, input.presign);

    const { id: gameId, remixable } = await claimGame(context.db, context.session.user.id, {
      create: input.deploymentId === undefined,
      name: input.name,
      slug: input.slug,
    });

    const deploymentId = await stageDeployment(context.db, gameId, input.deploymentId);

    assertUploadBudget(await deploymentTotals(context.db, deploymentId), files, input.presign);
    await writeUploadedFiles(context.db, r2, { deploymentId, files, gameId });

    const uploads = await presignUploads(context.db, signing, {
      deploymentId,
      files: input.presign,
      gameId,
    });

    const sourceUpload = input.sourceArchive
      ? await presignSourceArchive(context.db, signing, {
          bytes: input.sourceArchive.bytes,
          deploymentId,
          gameId,
        })
      : null;

    const bundleUpload = input.bundle
      ? {
          headers: { "content-type": "application/gzip" },
          url: await signUploadUrl({
            contentType: "application/gzip",
            signing,
            key: bundleKeyFor(gameId, deploymentId),
          }),
        }
      : null;

    if (input.publish) {
      await extractBundle(context.db, r2, { deploymentId, gameId });
    }

    const totals = await deploymentTotals(context.db, deploymentId);
    await context.db
      .update(deployment)
      .set({ fileCount: totals.files, totalBytes: totals.bytes })
      .where(eq(deployment.id, deploymentId));

    const summary = {
      bundleUpload,
      deploymentId,
      fileCount: totals.files,
      gameId,
      remixable: input.remixable ?? remixable,
      sourceUpload,
      totalBytes: totals.bytes,
      uploads,
    };

    if (!input.publish) {
      return { ...summary, published: false, sourceCommit: null, url: null };
    }

    const published = await publishDeployment(
      { artifacts: context.artifacts, db: context.db, r2 },
      { deploymentId, gameId, remixable: input.remixable, slug: input.slug },
    );

    return {
      ...summary,
      published: true,
      remixable: published.remixable,
      sourceCommit: published.sourceCommit,
      url: publicGameUrl(context.productionURL, input.slug),
    };
  }),
};
