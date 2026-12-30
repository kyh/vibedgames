import type { referencesAddClipInput } from "@repo/contract/references/references-schema";
import {
  MAX_RECIPE_OUTPUT_BYTES,
  REFERENCE_CLIP_FILES,
  referenceClipResult,
} from "@repo/contract/asset/recipe-schema";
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
import { keyOfStoredUrl, openFile } from "../storage/stored-files.ts";
import { draftText } from "./draft-text.ts";
import { bucketOf } from "./library-storage.ts";
import { referencePrefix } from "./reference-media.ts";
import { findReference } from "./reference-store.ts";
import { syncSearch } from "./search-entries.ts";
import type { ReferenceRow } from "./reference-view.ts";

const findClip = async (context: ORPCContext, id: string) => {
  const row = await findReference(context, id);
  const { sourceUrl } = row;

  if (sourceUrl === null) {
    throw new ORPCError("NOT_FOUND", { message: `No clip "${id}".` });
  }

  return { ...row, sourceUrl };
};

type ClipRow = Awaited<ReturnType<typeof findClip>>;

const startCut = async (context: ORPCContext, row: ClipRow) => {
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

  return await findClip(context, row.id);
};

type JobStatus = Awaited<ReturnType<typeof recipeStatus>>;

const storeCut = async (context: ORPCContext, id: string, job: JobStatus) => {
  const { bucket } = bucketOf(context);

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
    ? await draftText(context, {
        moment: urlOf(job, REFERENCE_CLIP_FILES.moment),
        overview: urlOf(job, REFERENCE_CLIP_FILES.overview),
      })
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
        await deletePrefix({ prefix: referencePrefix(row.id, bundle), r2: bucketOf(context) });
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
 * Moves a clip one step along: starts its cut when a job slot is free, waits
 * for it, then stores its frames and drafts its text. Safe to call again at
 * any point; only the admin who added or last recut the clip can follow its job.
 */
export const advanceClip = async (context: ORPCContext, id: string, waitSeconds: number) => {
  const found = await findClip(context, id);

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
  } else if (job.status === "done" || job.status === "failed") {
    await finishCut(context, row, job);
  }

  return await findClip(context, id);
};

const newClipId = () => `clip-${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;

/** Adds a recording as a private clip and starts cutting it; a recording that cannot be cut adds nothing. */
export const addClip = async (
  context: ORPCContext,
  input: z.infer<typeof referencesAddClipInput>,
  createdBy: string,
) => {
  if (!context.mediaJobs) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "This deployment cannot cut clips. Add them on www.vibedgames.com.",
    });
  }

  const { moment_seconds: momentSeconds, video_url: sourceUrl, ...text } = input;
  const id = newClipId();

  await context.db.insert(reference).values({
    ...text,
    createdBy,
    id,
    kind: "clip",
    momentSeconds,
    sourceUrl,
    status: "processing",
  });

  try {
    return await advanceClip(context, id, 0);
  } catch (error) {
    await context.db.delete(reference).where(eq(reference.id, id));
    throw error;
  }
};

/** Cuts a clip again with its key moment somewhere else; the old frames stay up until then. */
export const recutClip = async (
  context: ORPCContext,
  { id, momentSeconds }: { id: string; momentSeconds: number },
  createdBy: string,
) => {
  const { sourceUrl } = await findClip(context, id);
  const recording = keyOfStoredUrl(context, sourceUrl);

  if (recording !== null && (await bucketOf(context).bucket.head(recording)) === null) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "Its recording is gone: uploads are kept for 30 days. Add the recording again.",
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

  return await advanceClip(context, id, 0);
};
