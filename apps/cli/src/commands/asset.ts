import { defineCommand } from "citty";

import { assetRecipeCommands } from "./asset-recipes.ts";
import { ASSET_TOOLS } from "./asset-tools.ts";

const toolCommands = Object.fromEntries(
  Object.entries(ASSET_TOOLS).map(([name, tool]) => [
    name,
    defineCommand({
      meta: { description: tool.description, name },
      run: async ({ rawArgs }) => {
        const run = await tool.load();
        await run(rawArgs);
      },
    }),
  ]),
);

export const assetCommand = defineCommand({
  meta: {
    description:
      "Process sprites, images, audio and video (on this machine when it can, else on Vibedgames' servers), plus three.js objects and a tilemap editor. `vg model` takes 3D model files.",
    name: "asset",
  },
  subCommands: {
    ...assetRecipeCommands,
    ...toolCommands,
  },
});
