import type { ManagedClip, ReferenceDetail } from "@repo/contract/references/references-schema";
import type { referenceClip } from "@repo/db/drizzle-schema";
import {
  MAX_RECIPE_OUTPUT_BYTES,
  REFERENCE_CLIP_FILES,
  referenceClipResult,
} from "@repo/contract/asset/recipe-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { referenceClip as clips } from "@repo/db/drizzle-schema";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";

import type { ORPCContext } from "../orpc.ts";
import { recipeStatus, submitRecipe } from "../asset/recipe-jobs.ts";
import { fetchProviderResponse, readBytesBounded } from "../generate/provider-io.ts";
import { deletePrefix } from "../storage/signed-urls.ts";
import { CLIP_MEDIA_PATH, clipPrefix } from "./clip-media.ts";
import { draftText } from "./draft-text.ts";

export type ClipRow = typeof referenceClip.$inferSelect;

type ClipDetail = Extract<ReferenceDetail, { type: "clip" }>;

/** The absolute URL of a path on this site. */
export const siteUrl = (context: ORPCContext, path: string) =>
  new URL(
    path,
    context.signing?.baseUrl ?? context.productionURL ?? "https://www.vibedgames.com",
  ).toString();

const mediaUrl = (context: ORPCContext, row: { cutId: string; id: string }, file: string) =>
  siteUrl(context, `${CLIP_MEDIA_PATH}/${row.id}/${row.cutId}/${file}`);

/** A clip as references get returns it, or null before its first cut is done. */
export const clipDetail: (
  context: ORPCContext,
  row: ClipRow,
) => Omit<ClipDetail, "guidance"> | null = (context, row) => {
  const { cut, cutId } = row;

  if (cut === null || cutId === null) {
    return null;
  }

  const at = (file: string) => mediaUrl(context, { cutId, id: row.id }, file);

  return {
    duration_ms: cut.duration_ms,
    effects: row.effects,
    fps: cut.fps,
    game: row.game === "" ? null : row.game,
    id: row.id,
    image_url: at(REFERENCE_CLIP_FILES.poster),
    moment: { ...cut.moment, url: at(REFERENCE_CLIP_FILES.moment) },
    overview: { ...cut.overview, url: at(REFERENCE_CLIP_FILES.overview) },
    summary: row.summary,
    tags: row.tags,
    take: row.take,
    timings: row.timings,
    title: row.title,
    type: "clip",
    video_url: at(REFERENCE_CLIP_FILES.video),
  };
};

export const managed: (context: ORPCContext, row: ClipRow) => ManagedClip = (context, row) => ({
  clip: clipDetail(context, row),
  created_at: row.createdAt,
  error: row.error,
  id: row.id,
  published: row.publishedAt !== null,
  state: row.state,
  title: row.title,
});

export const findClip = async (context: ORPCContext, id: string) => {
  const row = await context.db.query.referenceClip.findFirst({ where: { id } });

  if (!row) {
    throw new ORPCError("NOT_FOUND", { message: `No clip "${id}".` });
  }

  return row;
};

export const updateClip = async (
  context: ORPCContext,
  id: string,
  values: Partial<typeof referenceClip.$inferInsert>,
) => {
  await context.db.update(clips).set(values).where(eq(clips.id, id));

  return await findClip(context, id);
};

const bucketOf = (context: ORPCContext) => {
  if (!context.r2) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "The library's storage is not configured on this server.",
    });
  }

  return context.r2;
};

const startCut = async (context: ORPCContext, row: ClipRow) => {
  try {
    const input = { video_url: row.sourceUrl, wait_seconds: 0 };

    const job = await submitRecipe(
      context,
      "reference-clip",
      row.momentSeconds === null ? input : { ...input, moment_seconds: row.momentSeconds },
    );

    await context.db
      .update(clips)
      .set({ jobId: job.job_id })
      .where(and(eq(clips.id, row.id), isNull(clips.jobId)));
  } catch (error) {
    const busy = error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS";

    if (!busy) {
      throw error;
    }
  }

  return await findClip(context, row.id);
};

const storeCut = async (
  context: ORPCContext,
  row: ClipRow,
  jobId: string,
  outputs: readonly { content_type: string; name: string; url: string }[],
) => {
  const r2 = bucketOf(context);

  await runInOrder(Object.values(REFERENCE_CLIP_FILES), async (name) => {
    const output = outputs.find((file) => file.name === name);

    if (!output) {
      throw new ORPCError("BAD_GATEWAY", { message: `The cut came back without ${name}.` });
    }

    const response = await fetchProviderResponse({
      credentialed: false,
      init: { method: "GET" },
      label: name,
      url: output.url,
    });

    await r2.bucket.put(
      `${clipPrefix(row.id, jobId)}${name}`,
      await readBytesBounded(response, MAX_RECIPE_OUTPUT_BYTES, name),
      { httpMetadata: { contentType: output.content_type } },
    );
  });

  if (row.cutId !== null && row.cutId !== jobId) {
    await deletePrefix({ prefix: clipPrefix(row.id, row.cutId), r2 });
  }
};

const urlOf = (outputs: readonly { name: string; url: string }[], name: string) =>
  outputs.find((file) => file.name === name)?.url ?? "";

const unwritten = (row: ClipRow, draft: Awaited<ReturnType<typeof draftText>>) =>
  draft === null
    ? {}
    : {
        summary: row.summary === "" ? draft.summary : row.summary,
        tags: row.tags.length === 0 ? draft.tags : row.tags,
        take: row.take.length === 0 ? draft.take : row.take,
        timings: row.timings.length === 0 ? draft.timings : row.timings,
        title: row.title === "" ? draft.title : row.title,
      };

const isBlank = (row: ClipRow) =>
  row.summary === "" ||
  row.title === "" ||
  row.tags.length === 0 ||
  row.take.length === 0 ||
  row.timings.length === 0;

const finishCut = async (
  context: ORPCContext,
  row: ClipRow,
  job: Awaited<ReturnType<typeof recipeStatus>>,
) => {
  if (job.status === "failed") {
    return await updateClip(context, row.id, {
      error: job.error ?? "The frames could not be cut.",
      state: "failed",
    });
  }

  const cut = referenceClipResult.safeParse(job.result);

  if (!cut.success) {
    return await updateClip(context, row.id, {
      error: "The cut came back without its measurements.",
      state: "failed",
    });
  }

  await storeCut(context, row, job.job_id, job.outputs);

  const draft = isBlank(row)
    ? await draftText(context, {
        moment: urlOf(job.outputs, REFERENCE_CLIP_FILES.moment),
        overview: urlOf(job.outputs, REFERENCE_CLIP_FILES.overview),
      })
    : null;

  const latest = await findClip(context, row.id);

  return await updateClip(context, row.id, {
    ...unwritten(latest, draft),
    cut: cut.data,
    cutId: job.job_id,
    error: null,
    state: "ready",
  });
};

const followCut = async (context: ORPCContext, jobId: string, waitSeconds: number) => {
  try {
    return await recipeStatus(context, { job_id: jobId, wait_seconds: waitSeconds });
  } catch (error) {
    if (error instanceof ORPCError && error.code === "NOT_FOUND") {
      return null;
    }

    throw error;
  }
};

/**
 * Moves a clip one step along: starts its cut when a job slot is free, waits
 * for it, then stores its frames and drafts its text. Safe to call again at
 * any point; only the admin who added or last recut the clip can follow its job.
 */
export const advanceClip = async (context: ORPCContext, id: string, waitSeconds: number) => {
  const found = await findClip(context, id);

  if (found.state !== "processing" || found.createdBy !== context.session?.user.id) {
    return found;
  }

  const row = found.jobId === null ? await startCut(context, found) : found;

  if (row.jobId === null) {
    return row;
  }

  const job = await followCut(context, row.jobId, waitSeconds);

  if (job === null) {
    return await updateClip(context, row.id, {
      error: "The job that cut its frames is gone; cut them again.",
      state: "failed",
    });
  }

  return job.status === "done" || job.status === "failed"
    ? await finishCut(context, row, job)
    : row;
};

export const removeClip = async (context: ORPCContext, id: string) => {
  const row = await findClip(context, id);

  await deletePrefix({ prefix: clipPrefix(row.id), r2: bucketOf(context) });
  await context.db.delete(clips).where(eq(clips.id, row.id));
};
