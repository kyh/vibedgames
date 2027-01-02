import type { referencesAddInput } from "@repo/contract/references/references-schema";
import { recipeJobEnded } from "@repo/contract/asset/recipe-job-wire";
import {
  MAX_RECIPE_OUTPUT_BYTES,
  REFERENCE_CLIP_FILES,
  referenceClipResult,
} from "@repo/contract/asset/recipe-schema";
import {
  MAX_SCREENSHOT_BYTES,
  SCREENSHOT_FILES,
} from "@repo/contract/references/references-schema";
import { KEEP_DAYS } from "@repo/contract/keep-days";
import { runInOrder } from "@repo/contract/run-in-order";
import { reference } from "@repo/db/drizzle-schema";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import type { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import { recipeStatus, submitRecipe } from "../asset/recipe-jobs.ts";
import { readBytesBounded } from "../generate/provider-io.ts";
import { deletePrefix } from "../storage/signed-urls.ts";
import { keyOfStoredUrl, openFile, storageOf } from "../storage/stored-files.ts";
import { draftText } from "./draft-text.ts";
import { referencePrefix } from "./reference-media.ts";
import { findReference } from "./reference-store.ts";
import { holds, invalid, readUpload, storeUpload } from "./reference-uploads.ts";
import { syncSearch } from "./search-entries.ts";
import type { ReferenceRow } from "./reference-view.ts";

const findRecording = async (context: ORPCContext, id: string) => {
  const row = await findReference(context, id);
  const { sourceUrl } = row;

  if (sourceUrl === null) {
    throw new ORPCError("NOT_FOUND", { message: `No recording "${id}".` });
  }

  return { ...row, sourceUrl };
};

type RecordingRow = Awaited<ReturnType<typeof findRecording>>;

const startCut = async (context: ORPCContext, row: RecordingRow) => {
  try {
    const input = { video_url: row.sourceUrl, wait_seconds: 0 };

    const job = await submitRecipe(
      context,
      "reference-clip",
      row.momentSeconds === null ? input : { ...input, moment_seconds: row.momentSeconds },
    );

    await context.db
      .update(reference)
      .set({ jobId: job.job_id })
      .where(
        and(eq(reference.id, row.id), eq(reference.status, "processing"), isNull(reference.jobId)),
      );
  } catch (error) {
    const busy = error instanceof ORPCError && error.code === "TOO_MANY_REQUESTS";

    if (!busy) {
      throw error;
    }
  }

  return await findRecording(context, row.id);
};

type JobStatus = Awaited<ReturnType<typeof recipeStatus>>;

const storeCut = async (context: ORPCContext, id: string, job: JobStatus) => {
  const { bucket } = storageOf(context);

  await runInOrder(Object.values(REFERENCE_CLIP_FILES), async (name) => {
    const output = job.outputs.find((file) => file.name === name);

    if (!output) {
      throw new ORPCError("BAD_GATEWAY", { message: `The cut came back without ${name}.` });
    }

    const response = await openFile(context, output.url);

    if (!response.ok) {
      throw new ORPCError("BAD_GATEWAY", {
        message: `The cut's ${name} could not be read (${response.status}).`,
      });
    }

    await bucket.put(
      `${referencePrefix(id, job.job_id)}${name}`,
      await readBytesBounded(response, MAX_RECIPE_OUTPUT_BYTES, name),
      { httpMetadata: { contentType: output.content_type } },
    );
  });
};

const urlOf = ({ outputs }: JobStatus, name: string) =>
  outputs.find((file) => file.name === name)?.url ?? "";

const isBlank = (row: ReferenceRow) =>
  row.description === "" ||
  row.name === "" ||
  row.tags.length === 0 ||
  row.take.length === 0 ||
  row.timings.length === 0;

const orDraft = (column: SQLiteColumn, blank: string, draft: string) =>
  sql`case when ${column} = ${blank} then ${draft} else ${column} end`;

const listOrDraft = (column: SQLiteColumn, draft: readonly unknown[]) =>
  orDraft(column, "[]", JSON.stringify(draft));

const fillBlanks = (draft: Awaited<ReturnType<typeof draftText>>) =>
  draft === null
    ? {}
    : {
        description: orDraft(reference.description, "", draft.description),
        name: orDraft(reference.name, "", draft.name),
        tags: listOrDraft(reference.tags, draft.tags),
        take: listOrDraft(reference.take, draft.take),
        timings: listOrDraft(reference.timings, draft.timings),
      };

const settleCut = async (
  context: ORPCContext,
  { id, jobId }: { id: string; jobId: string },
  values: Parameters<ReturnType<typeof context.db.update<typeof reference>>["set"]>[0],
) => {
  await context.db
    .update(reference)
    .set(values)
    .where(
      and(eq(reference.id, id), eq(reference.jobId, jobId), eq(reference.status, "processing")),
    );
};

const finishCut = async (context: ORPCContext, row: ReferenceRow, job: JobStatus) => {
  const cut = referenceClipResult.safeParse(job.result);
  const target = { id: row.id, jobId: job.job_id };

  if (job.status === "failed" || !cut.success) {
    await settleCut(context, target, {
      error:
        job.status === "failed"
          ? (job.error ?? "The frames could not be cut.")
          : "The cut came back without its measurements.",
      status: "failed",
    });

    return;
  }

  await storeCut(context, row.id, job);

  const draft = isBlank(row)
    ? await draftText(context, "recording", [
        urlOf(job, REFERENCE_CLIP_FILES.moment),
        urlOf(job, REFERENCE_CLIP_FILES.overview),
      ])
    : null;

  await settleCut(context, target, {
    ...fillBlanks(draft),
    bundle: job.job_id,
    cut: cut.data,
    error: null,
    status: "ready",
  });

  const latest = await context.db.query.reference.findFirst({ where: { id: row.id } });

  await Promise.all(
    [row.bundle, job.job_id].map(async (bundle) => {
      if (bundle !== null && bundle !== latest?.bundle) {
        await deletePrefix({ prefix: referencePrefix(row.id, bundle), r2: storageOf(context) });
      }
    }),
  );
  await syncSearch(context);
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
 * Moves a recording one step along: starts its cut when a job slot is free, waits
 * for it, then stores its frames and drafts its text. Safe to call again at
 * any point; only the admin who added or last recut it can follow its job.
 */
export const advanceRecording = async (context: ORPCContext, id: string, waitSeconds: number) => {
  const found = await findRecording(context, id);

  if (found.status !== "processing" || found.createdBy !== context.session?.user.id) {
    return found;
  }

  const row = found.jobId === null ? await startCut(context, found) : found;

  if (row.jobId === null) {
    return row;
  }

  const job = await followCut(context, row.jobId, waitSeconds);

  if (job === null) {
    await settleCut(
      context,
      { id, jobId: row.jobId },
      { error: "The job that cut its frames is gone; cut them again.", status: "failed" },
    );
  } else if (recipeJobEnded(job)) {
    await finishCut(context, row, job);
  }

  return await findRecording(context, id);
};

const newCaptureId = () => `capture-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;

type NewCapture = Omit<
  z.infer<typeof referencesAddInput>,
  "archive_url" | "image_url" | "video_url"
>;

const addRecording = async (
  context: ORPCContext,
  sourceUrl: string,
  { credit, moment_seconds: momentSeconds, ...text }: NewCapture,
  createdBy: string,
) => {
  if (!context.mediaJobs) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "This deployment cannot cut recordings. Add them on www.vibedgames.com.",
    });
  }

  const id = newCaptureId();

  await context.db.insert(reference).values({
    ...text,
    createdBy,
    details: { credit: credit ?? null, screenshot: null },
    id,
    kind: "capture",
    momentSeconds,
    sourceUrl,
    status: "processing",
  });

  try {
    return await advanceRecording(context, id, 0);
  } catch (error) {
    await context.db.delete(reference).where(eq(reference.id, id));
    throw error;
  }
};

const IMAGE_STARTS = [
  { at: 0, bytes: [0xff, 0xd8, 0xff], type: "image/jpeg" },
  { at: 0, bytes: [0x89, 0x50, 0x4e, 0x47], type: "image/png" },
  { at: 8, bytes: [0x57, 0x45, 0x42, 0x50], type: "image/webp" },
] as const;

const orDrafted = <T extends string | unknown[]>(given: T | undefined, drafted: T | undefined) =>
  given === undefined || given.length === 0 ? drafted : given;

const addScreenshot = async (
  context: ORPCContext,
  imageUrl: string,
  { credit, game, prefabs, ...text }: NewCapture,
  createdBy: string,
) => {
  const name = "the screenshot";
  const body = await readUpload(context, imageUrl, { max: MAX_SCREENSHOT_BYTES, name });
  const contentType = IMAGE_STARTS.find(({ at, bytes }) => holds(body, bytes, at))?.type;

  if (contentType === undefined) {
    throw invalid("A screenshot is a PNG, JPEG or WebP image.");
  }

  const draft = await draftText(context, "screenshot", [imageUrl]);
  const screenshot = SCREENSHOT_FILES[contentType];

  return await storeUpload(
    context,
    {
      createdBy,
      description: orDrafted(text.description, draft?.description),
      details: { credit: credit ?? null, screenshot },
      game,
      id: newCaptureId(),
      kind: "capture",
      name: orDrafted(text.name, draft?.name),
      prefabs,
      tags: orDrafted(text.tags, draft?.tags),
      take: orDrafted(text.take, draft?.take),
    },
    [{ body, contentType, name: screenshot }],
  );
};

/**
 * Adds a private capture. A screenshot is ready at once; a recording starts
 * having its frames cut, and one that cannot be cut adds nothing.
 */
export const addCapture = async (
  context: ORPCContext,
  { image_url: imageUrl, video_url: videoUrl, ...about }: z.infer<typeof referencesAddInput>,
  createdBy: string,
) => {
  if (imageUrl !== undefined) {
    return await addScreenshot(context, imageUrl, about, createdBy);
  }

  if (videoUrl === undefined) {
    throw invalid("Give either `video_url` or `image_url`.");
  }

  return await addRecording(context, videoUrl, about, createdBy);
};

/** Cuts a recording again with its key moment somewhere else; the old frames stay up until then. */
export const recutRecording = async (
  context: ORPCContext,
  { id, momentSeconds }: { id: string; momentSeconds: number },
  createdBy: string,
) => {
  const { sourceUrl } = await findRecording(context, id);
  const recording = keyOfStoredUrl(context, sourceUrl);

  if (recording !== null && (await storageOf(context).bucket.head(recording)) === null) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: `Its recording is gone: uploads are kept for ${KEEP_DAYS} days. Add the recording again.`,
    });
  }

  await context.db
    .update(reference)
    .set({
      createdBy,
      error: null,
      jobId: null,
      momentSeconds,
      status: "processing",
      timings: [],
    })
    .where(eq(reference.id, id));

  return await advanceRecording(context, id, 0);
};
