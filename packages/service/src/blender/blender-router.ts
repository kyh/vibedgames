import { submitRecipe } from "../asset/recipe-jobs.ts";
import { os, requireSession } from "../orpc.ts";
import { sameRigMerge } from "./same-rig.ts";
import { manageScene, searchAssets } from "./scenes.ts";

const authed = os.blender.use(requireSession);

export const blenderRouter = {
  addAnimations: authed.addAnimations.handler(
    async ({ context, input }) =>
      (await sameRigMerge(context, input)) ??
      (await submitRecipe(context, "add-animations", input)),
  ),
  bake: authed.bake.handler(
    async ({ context, input }) => await submitRecipe(context, "bake", input),
  ),
  decimate: authed.decimate.handler(
    async ({ context, input }) => await submitRecipe(context, "decimate", input),
  ),
  executeCode: authed.executeCode.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-execute-code", input),
  ),
  export: authed.export.handler(async ({ context, input }) =>
    "session_id" in input
      ? await submitRecipe(context, "blender-export", input)
      : await submitRecipe(context, "fbx-to-glb", input),
  ),
  getSceneInfo: authed.getSceneInfo.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-get-scene-info", input),
  ),
  importAsset: authed.importAsset.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-import-asset", input),
  ),
  measure: authed.measure.handler(
    async ({ context, input }) => await submitRecipe(context, "measure", input),
  ),
  preview: authed.preview.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-preview", input),
  ),
  projectTexture: authed.projectTexture.handler(
    async ({ context, input }) => await submitRecipe(context, "project-texture", input),
  ),
  render: authed.render.handler(async ({ context, input }) =>
    "session_id" in input
      ? await submitRecipe(context, "blender-render", input)
      : await submitRecipe(context, "render", input),
  ),
  rig: authed.rig.handler(async ({ context, input }) => await submitRecipe(context, "rig", input)),
  searchAssets: authed.searchAssets.handler(async ({ input }) => await searchAssets(input)),
  session: authed.session.handler(async ({ context, input }) => await manageScene(context, input)),
};
