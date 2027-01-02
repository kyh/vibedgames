import type { AssetRecipe, RecipeProcedure } from "@repo/contract/asset/recipe-schema";
import { byRecipeProcedure, recipeProcedure } from "@repo/contract/asset/recipe-schema";

import type { ORPCContext } from "../orpc.ts";
import { os, requireSession } from "../orpc.ts";
import { imageToolRouter } from "./image-tool-router.ts";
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

export const assetRouter = {
  ...byRecipeProcedure<RecipeRouter>(recipeHandler),
  ...imageToolRouter,
  status: authed.status.handler(async ({ context, input }) => await recipeStatus(context, input)),
};
