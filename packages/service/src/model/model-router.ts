import { inspectGlb, optimizeGlb } from "@repo/recipes/gltf";

import { submitRecipe } from "../asset/recipe-jobs.ts";
import { os, requireSession } from "../orpc.ts";
import { asBadRequest, fetchModel, storeModel } from "./model-files.ts";
import { sameRigMerge } from "./same-rig.ts";

const authed = os.model.use(requireSession);

export const modelRouter = {
  addAnimations: authed.addAnimations.handler(
    async ({ context, input }) =>
      (await sameRigMerge(context, input)) ??
      (await submitRecipe(context, "add-animations", input)),
  ),
  bake: authed.bake.handler(
    async ({ context, input }) => await submitRecipe(context, "bake", input),
  ),
  compressTextures: authed.compressTextures.handler(
    async ({ context, input }) => await submitRecipe(context, "compress-textures", input),
  ),
  convert: authed.convert.handler(
    async ({ context, input }) => await submitRecipe(context, "convert", input),
  ),
  decimate: authed.decimate.handler(
    async ({ context, input }) => await submitRecipe(context, "decimate", input),
  ),
  inspect: authed.inspect.handler(async ({ context, input }) => {
    const bytes = await fetchModel(context, input.model_url, "model_url");

    return await asBadRequest(async () => await inspectGlb(bytes));
  }),
  measure: authed.measure.handler(
    async ({ context, input }) => await submitRecipe(context, "measure", input),
  ),
  optimize: authed.optimize.handler(async ({ context, input }) => {
    const { model_url: url, ...options } = input;
    const bytes = await fetchModel(context, url, "model_url");
    const optimized = await asBadRequest(async () => await optimizeGlb(bytes, options));

    return {
      model_url: await storeModel(context, optimized.bytes, url, "optimized"),
      stats: optimized.stats,
    };
  }),
  projectTexture: authed.projectTexture.handler(
    async ({ context, input }) => await submitRecipe(context, "project-texture", input),
  ),
  render: authed.render.handler(
    async ({ context, input }) => await submitRecipe(context, "render", input),
  ),
  rig: authed.rig.handler(async ({ context, input }) => await submitRecipe(context, "rig", input)),
};
