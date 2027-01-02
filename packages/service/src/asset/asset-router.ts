import type {
  AssetRecipe,
  HostedAssetToolName,
  HostedToolProcedure,
  RecipeProcedure,
} from "@repo/contract/asset/recipe-schema";
import {
  byHostedToolProcedure,
  byRecipeProcedure,
  hostedToolProcedure,
  recipeProcedure,
} from "@repo/contract/asset/recipe-schema";
import { inspectGlb, optimizeGlb } from "@repo/recipes/gltf";

import type { ORPCContext } from "../orpc.ts";
import { os, requireSession } from "../orpc.ts";
import { asBadRequest, fetchModel, storeModel } from "./model-files.ts";
import { recipeStatus, submitRecipe } from "./recipe-jobs.ts";

const authed = os.asset.use(requireSession);

type RecipeRouter = {
  [N in AssetRecipe as RecipeProcedure<N>]: ReturnType<
    (typeof authed)[RecipeProcedure<N>]["handler"]
  >;
};

interface RecipeImplementer {
  handler: (
    run: (options: {
      context: ORPCContext;
      input: Parameters<typeof submitRecipe>[2];
    }) => ReturnType<typeof submitRecipe>,
  ) => object;
}

const recipeHandler = (name: AssetRecipe) => {
  const implementer: RecipeImplementer = authed[recipeProcedure(name)];

  return implementer.handler(
    async ({ context, input }) => await submitRecipe(context, name, input),
  );
};

type HostedToolRouter = {
  [N in HostedAssetToolName as HostedToolProcedure<N>]: ReturnType<
    (typeof authed)[HostedToolProcedure<N>]["handler"]
  >;
};

const hostedToolHandler = (tool: HostedAssetToolName) => {
  const implementer: RecipeImplementer = authed[hostedToolProcedure(tool)];

  return implementer.handler(
    async ({ context, input }) => await submitRecipe(context, "tool", { ...input, tool }),
  );
};

export const assetRouter = {
  ...byRecipeProcedure<RecipeRouter>(recipeHandler),
  ...byHostedToolProcedure<HostedToolRouter>(hostedToolHandler),
  inspectModel: authed.inspectModel.handler(async ({ context, input }) => {
    const bytes = await fetchModel(context, input.model_url, "model_url");

    return await asBadRequest(async () => await inspectGlb(bytes));
  }),

  optimize: authed.optimize.handler(async ({ context, input }) => {
    const { model_url: url, ...options } = input;
    const bytes = await fetchModel(context, url, "model_url");
    const optimized = await asBadRequest(async () => await optimizeGlb(bytes, options));

    return {
      model_url: await storeModel(context, optimized.bytes, url, "optimized"),
      stats: optimized.stats,
    };
  }),

  status: authed.status.handler(async ({ context, input }) => await recipeStatus(context, input)),
};
