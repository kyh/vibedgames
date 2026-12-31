import type { Db } from "@repo/db/drizzle-client";
import type { RecipeName } from "@repo/contract/asset/recipe-schema";
import {
  isSceneRecipe,
  RECIPE_FLOOR_MICRO,
  RECIPE_IMAGES,
  RECIPES,
  recipeHoldMicro,
  sceneCostMicro,
} from "@repo/contract/asset/recipe-schema";
import { generation } from "@repo/db/drizzle-schema";
import type { SQL } from "drizzle-orm";
import { and, eq, gt, like, lt } from "drizzle-orm";

import { holdGeneration, MICRO_PER_USD, settleGeneration } from "./credit-ledger.ts";

export { releaseGeneration as releaseRecipe } from "./credit-ledger.ts";

const ENDPOINT_PREFIX = "vibedgames/recipe/";

const rateOf = (name: RecipeName) => RECIPE_IMAGES[RECIPES[name].image].microUsdPerSecond;

const isRunning = (userId: string) =>
  and(
    eq(generation.userId, userId),
    eq(generation.status, "held"),
    like(generation.endpointId, `${ENDPOINT_PREFIX}%`),
    gt(generation.createdAt, new Date(Date.now() - 10 * 60 * 1000)),
  );

const runningRecipeJobs = (db: Db, userId: string) => db.$count(generation, isRunning(userId));

/** The ids of an account's recipe jobs that count towards its limit, oldest first. */
export const runningRecipeJobIds = async (db: Db, userId: string) => {
  const rows = await db
    .select({ jobId: generation.requestId })
    .from(generation)
    .where(isRunning(userId))
    .orderBy(generation.createdAt);

  return rows.map((row) => row.jobId);
};

/**
 * Debits a recipe job's hold: its time cap at the image's rate, clamped to $0.01–$1. Takes none,
 * and returns false, when the account already runs `maxRunning` jobs or `allowed` fails.
 */
export const holdRecipe = async (
  db: Db,
  input: { userId: string; jobId: string; recipe: RecipeName },
  { allowed, maxRunning }: { allowed?: SQL; maxRunning: number },
) =>
  await holdGeneration(
    db,
    {
      endpointId: `${ENDPOINT_PREFIX}${input.recipe}`,
      holdMicro: recipeHoldMicro(input.recipe),
      requestId: input.jobId,
      unit: "seconds",
      unitPriceMicro: rateOf(input.recipe),
      userId: input.userId,
    },
    and(lt(runningRecipeJobs(db, input.userId), maxRunning), allowed),
  );

/**
 * Settles a finished job and returns the charge in USD. A recipe job pays the seconds it ran, at
 * least the $0.01 floor. A Blender session call pays its seconds plus the warm-container seconds
 * it added (`idleSeconds`, at the idle rate), with no floor: a cold call already pays a warm window.
 * Units are recorded as seconds at the image's rate.
 */
export const settleRecipe = async (
  db: Db,
  jobId: string,
  recipe: RecipeName,
  usage: { seconds: number; idleSeconds: number },
) => {
  const rate = rateOf(recipe);

  const units = isSceneRecipe(recipe)
    ? sceneCostMicro(usage.seconds, usage.idleSeconds) / rate
    : Math.max(usage.seconds, RECIPE_FLOOR_MICRO / rate);

  await settleGeneration(db, jobId, units);

  return Math.ceil(units * rate) / MICRO_PER_USD;
};

/** An account's recipe jobs still holding credit after ten minutes: done or failed jobs nobody followed. */
export const staleRecipeJobs = async (db: Db, userId: string) => {
  const rows = await db
    .select({ jobId: generation.requestId })
    .from(generation)
    .where(
      and(
        eq(generation.userId, userId),
        eq(generation.status, "held"),
        like(generation.endpointId, `${ENDPOINT_PREFIX}%`),
        lt(generation.createdAt, new Date(Date.now() - 10 * 60 * 1000)),
      ),
    )
    .limit(4);

  return rows.map((row) => row.jobId);
};
