import { submitRecipe } from "../asset/recipe-jobs.ts";
import { os, requireSession } from "../orpc.ts";
import { manageScene, searchAssets } from "./scenes.ts";

const authed = os.blender.use(requireSession);

export const blenderRouter = {
  executeCode: authed.executeCode.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-execute-code", input),
  ),
  export: authed.export.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-export", input),
  ),
  getSceneInfo: authed.getSceneInfo.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-get-scene-info", input),
  ),
  importAsset: authed.importAsset.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-import-asset", input),
  ),
  preview: authed.preview.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-preview", input),
  ),
  render: authed.render.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-render", input),
  ),
  searchAssets: authed.searchAssets.handler(async ({ input }) => await searchAssets(input)),
  session: authed.session.handler(async ({ context, input }) => await manageScene(context, input)),
};
