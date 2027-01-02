import { recipeCliName } from "@repo/contract/asset/workflow";
import type { RecipeJobFinal, RecipeJobState } from "@repo/contract/asset/recipe-job-wire";
import type { RecipeName } from "@repo/contract/asset/recipe-schema";
import type { JsonValue } from "@repo/contract/json";
import { recipeJobEnded, recipeJobState } from "@repo/contract/asset/recipe-job-wire";
import {
  fileFields,
  isRecipeName,
  MAX_RECIPE_OUTPUT_BYTES,
  newRecipeJobId,
} from "@repo/contract/asset/recipe-schema";
import { MAX_WAIT_SECONDS } from "@repo/contract/generate/generate-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import type { MediaJobs, ORPCContext } from "../orpc.ts";
import { hasPositiveBalance } from "../credits/credit-ledger.ts";
import {
  holdRecipe,
  releaseRecipe,
  runningRecipeJobIds,
  settleRecipe,
  staleRecipeJobs,
} from "../credits/recipe-metering.ts";
import { requirePositiveBalance } from "../generate/generate-router.ts";
import { readBytesBounded } from "../generate/provider-io.ts";
import { isReadableUrl, keyOfStoredUrl, storeFile } from "../storage/stored-files.ts";

type RecipeFields = Readonly<Record<string, JsonValue | undefined>>;

const MAX_RUNNING = 8;
const JOB_ID = /^rcp_(?:tools|blender|browser|scene)_[\w-]{8,64}$/u;

type JobState = RecipeJobState;

const jobsOf = (context: ORPCContext, name: string) => {
  if (!context.mediaJobs) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message:
        !isRecipeName(name) || name.startsWith("blender-")
          ? "Hosted jobs are unavailable on this deployment."
          : `Hosted recipes are unavailable here. Run ${recipeCliName(name)} with its local tools installed.`,
    });
  }

  return context.mediaJobs;
};

const userOf = (context: ORPCContext) => {
  const user = context.session?.user;

  if (!user) {
    throw new ORPCError("UNAUTHORIZED");
  }

  return user;
};

const call = async (jobs: MediaJobs, jobId: string, suffix: string, init?: RequestInit) => {
  const res = await jobs.fetch(new Request(`https://media/jobs/${jobId}${suffix}`, init));

  if (res.status === 404) {
    throw new ORPCError("NOT_FOUND", { message: `No recipe job ${jobId}.` });
  }

  if (!res.ok) {
    throw new ORPCError("BAD_GATEWAY", {
      message: `The recipe service answered ${res.status} for ${jobId}.`,
    });
  }

  return res;
};

const readState = async (jobs: MediaJobs, jobId: string, waitSeconds = 0) => {
  const res = await call(jobs, jobId, waitSeconds > 0 ? `?wait=${waitSeconds}` : "");

  return recipeJobState.parse(await res.json());
};

const filesOf = (context: ORPCContext, name: RecipeName, input: RecipeFields) => {
  const files: { field: string; url: string }[] = [];

  for (const field of fileFields(name)) {
    const value = input[field];

    const single = z.string().safeParse(value);
    const list = z.array(z.string()).safeParse(value);

    if (single.success) {
      files.push({ field, url: single.data });
    } else if (list.success) {
      files.push(...list.data.map((url) => ({ field, url })));
    } else if (value !== undefined) {
      throw new ORPCError("BAD_REQUEST", {
        message: `${field} is not a URL or a list of URLs.`,
      });
    }
  }

  for (const file of files) {
    if (!isReadableUrl(context, file.url)) {
      throw new ORPCError("BAD_REQUEST", {
        message: `${file.field}: only a URL generate or an asset step returned can be read; put a local file through generate upload first.`,
      });
    }
  }

  return files.map((file) => {
    const key = keyOfStoredUrl(context, file.url);

    return key === null ? file : { ...file, key };
  });
};

const paramsOf = (name: RecipeName, input: RecipeFields) => {
  const skip = new Set([...fileFields(name), "wait_seconds"]);

  return z
    .record(z.string(), z.json())
    .parse(Object.fromEntries(Object.entries(input).filter(([key]) => !skip.has(key))));
};

const fileNameOf = (name: string) => name.replaceAll("/", "__").replaceAll(/[^\w.-]/gu, "_");

const recordFinal = async (jobs: MediaJobs, jobId: string, final: RecipeJobFinal) => {
  const res = await call(jobs, jobId, "/final", { body: JSON.stringify(final), method: "POST" });

  return recipeJobState.parse(await res.json());
};

const keptOutput = async (jobs: MediaJobs, jobId: string, name: string) => {
  const res = await jobs.fetch(
    new Request(`https://media/jobs/${jobId}/out/${encodeURIComponent(name)}`),
  );

  if (res.status === 404) {
    return null;
  }

  if (!res.ok) {
    throw new ORPCError("BAD_GATEWAY", {
      message: `The recipe service answered ${res.status} for ${jobId}'s ${name}.`,
    });
  }

  return res;
};

const keepOutputs = async (
  context: ORPCContext,
  jobs: MediaJobs,
  jobId: string,
  state: JobState,
  recipe: RecipeName,
) => {
  const oversized = state.outputs.find((output) => output.bytes > MAX_RECIPE_OUTPUT_BYTES);

  if (oversized) {
    await releaseRecipe(context.db, jobId);

    const final = {
      cost_usd: 0,
      error: `${oversized.name} is ${oversized.bytes} bytes, over the ${MAX_RECIPE_OUTPUT_BYTES} a recipe returns; ask for less (a lower crf, size or frame count). It was not charged.`,
      outputs: [],
    };

    return await recordFinal(jobs, jobId, final);
  }

  let expired = false;

  const stored = await runInOrder(state.outputs, async (output) => {
    const res = expired ? null : await keptOutput(jobs, jobId, output.name);

    if (!res) {
      expired = true;

      return null;
    }

    const bytes = await readBytesBounded(res, MAX_RECIPE_OUTPUT_BYTES, output.name);

    const url = await storeFile(context, {
      bytes,
      contentType: output.contentType,
      fileName: fileNameOf(output.name),
    });

    const kept: RecipeJobFinal["outputs"][number] = {
      bytes: output.bytes,
      content_type: output.contentType,
      name: output.name,
      url,
    };

    return kept;
  });

  const outputs = stored.filter((output) => output !== null);

  if (expired) {
    await releaseRecipe(context.db, jobId);

    const final = {
      cost_usd: 0,
      error: "Its outputs are no longer kept; run it again. It was not charged.",
      outputs: [],
    };

    return await recordFinal(jobs, jobId, final);
  }

  const final = {
    cost_usd: await settleRecipe(context.db, jobId, recipe, {
      idleSeconds: state.idleSeconds ?? 0,
      seconds: state.seconds ?? 0,
    }),
    outputs,
  };

  return await recordFinal(jobs, jobId, final);
};

const finalize = async (context: ORPCContext, jobId: string, state: JobState) => {
  if (state.final || !isRecipeName(state.recipe)) {
    return state;
  }

  const jobs = jobsOf(context, state.recipe);

  if (state.status === "failed") {
    await releaseRecipe(context.db, jobId);
    const final = { cost_usd: 0, outputs: [] };

    return await recordFinal(jobs, jobId, final);
  }

  if (state.status === "cancelled") {
    const seconds = state.seconds ?? 0;

    const costUsd =
      seconds === 0
        ? 0
        : await settleRecipe(context.db, jobId, state.recipe, { idleSeconds: 0, seconds });

    if (seconds === 0) {
      await releaseRecipe(context.db, jobId);
    }

    return await recordFinal(jobs, jobId, { cost_usd: costUsd, outputs: [] });
  }

  return await keepOutputs(context, jobs, jobId, state, state.recipe);
};

const report = (jobId: string, state: JobState) => ({
  cost_usd: state.final?.cost_usd ?? null,
  error: state.final?.error ?? state.error,
  job_id: jobId,
  outputs: state.final?.outputs ?? [],
  recipe: state.recipe,
  result: state.result ?? null,
  seconds: state.seconds,
  status: state.final?.error === undefined ? state.status : "failed",
});

const follow = async (context: ORPCContext, jobId: string, waitSeconds: number, cancel = false) => {
  const jobs = context.mediaJobs;
  const user = userOf(context);

  if (!jobs || !JOB_ID.test(jobId)) {
    throw new ORPCError("NOT_FOUND", { message: `No recipe job ${jobId}.` });
  }

  const first = await readState(jobs, jobId);

  if (first.userId !== user.id) {
    throw new ORPCError("NOT_FOUND", { message: `No recipe job ${jobId}.` });
  }

  if (cancel && !recipeJobEnded(first)) {
    await call(jobs, jobId, "/cancel", { method: "POST" });
  }

  let state = recipeJobEnded(first) ? first : await readState(jobs, jobId, waitSeconds);

  if (recipeJobEnded(state)) {
    state = await finalize(context, jobId, state);
  }

  return report(jobId, state);
};

const closeEnded = async (context: ORPCContext, jobId: string) => {
  try {
    await follow(context, jobId, 0);
  } catch (error) {
    console.error(`could not follow recipe job ${jobId}`, error);
  }
};

const closeStale = async (context: ORPCContext, jobId: string) => {
  try {
    await follow(context, jobId, 0);
  } catch (error) {
    const neverStarted = error instanceof ORPCError && error.code === "NOT_FOUND";

    if (neverStarted) {
      await releaseRecipe(context.db, jobId);
    }
  }
};

const firstToEnd = async (jobs: MediaJobs, running: readonly string[], seconds: number) => {
  try {
    await Promise.any(
      running.map(async (jobId) => {
        if (!recipeJobEnded(await readState(jobs, jobId, seconds))) {
          throw new Error("still running");
        }
      }),
    );

    return true;
  } catch {
    return false;
  }
};

type HoldNextSlot = (
  context: ORPCContext,
  jobs: MediaJobs,
  hold: () => Promise<boolean>,
  until: number,
) => Promise<boolean>;

const holdNextSlot: HoldNextSlot = async (context, jobs, hold, until) => {
  const userId = userOf(context).id;

  await runInOrder(await runningRecipeJobIds(context.db, userId), async (jobId) => {
    await closeEnded(context, jobId);
  });

  if (await hold()) {
    return true;
  }

  const running = await runningRecipeJobIds(context.db, userId);
  const seconds = Math.floor((until - Date.now()) / 1000);

  return (
    running.length >= MAX_RUNNING &&
    seconds > 0 &&
    (await firstToEnd(jobs, running, seconds)) &&
    (await holdNextSlot(context, jobs, hold, until))
  );
};

/** Holds credit for a hosted recipe job, starts it in its container, and waits up to wait_seconds. */
export const submitRecipe = async (
  context: ORPCContext,
  name: RecipeName,
  input: RecipeFields & { wait_seconds: number },
  decide?: { token: string; url: string },
) => {
  const jobs = jobsOf(context, name);
  const user = userOf(context);
  const files = filesOf(context, name, input);
  const params = paramsOf(name, input);

  await runInOrder(await staleRecipeJobs(context.db, user.id), async (stale) => {
    await closeStale(context, stale);
  });

  const gated = user.role !== "admin";

  if (gated) {
    await requirePositiveBalance(context.db, user.id);
  }

  const jobId = newRecipeJobId(name);

  const hold = async () =>
    await holdRecipe(
      context.db,
      { jobId, recipe: name, userId: user.id },
      { allowed: gated ? hasPositiveBalance(user.id) : undefined, maxRunning: MAX_RUNNING },
    );

  const asked = Date.now();

  if (
    !(await hold()) &&
    !(await holdNextSlot(context, jobs, hold, asked + MAX_WAIT_SECONDS * 1000))
  ) {
    if (gated) {
      await requirePositiveBalance(context.db, user.id);
    }

    const running = await runningRecipeJobIds(context.db, user.id);

    throw new ORPCError("TOO_MANY_REQUESTS", {
      data: {
        guidance:
          "This call already waited for one to end. Do something else, or call job_status with one of your own job ids and wait_seconds, then call again.",
      },
      message: `${MAX_RUNNING} recipe jobs are already running on this account: ${running.join(", ")}.`,
    });
  }

  try {
    await call(jobs, jobId, "/start", {
      body: JSON.stringify({ decide, files, params, recipe: name, userId: user.id }),
      headers: { "content-type": "application/json" },
      method: "POST",
    });
  } catch (error) {
    await releaseRecipe(context.db, jobId);
    throw error;
  }

  try {
    const waited = Math.floor((Date.now() - asked) / 1000);

    return await follow(context, jobId, Math.max(input.wait_seconds - waited, 0));
  } catch {
    return {
      cost_usd: null,
      error: null,
      job_id: jobId,
      outputs: [],
      recipe: name,
      result: null,
      seconds: null,
      status: "running" as const,
    };
  }
};

export const recipeStatus = async (
  context: ORPCContext,
  input: { action?: "cancel" | "status"; job_id: string; wait_seconds: number },
) => await follow(context, input.job_id, input.wait_seconds, input.action === "cancel");
