import path from "node:path";
import { defineCommand, runCommand } from "citty";
import { consola } from "consola";
import type { z } from "zod";
import type { RouterOutputs } from "@repo/contract";
import {
  RECIPES,
  blenderSessionInput,
  blenderSearchInput,
} from "@repo/contract/asset/recipe-schema";
import { cameraInput, blenderExportInput, blenderRenderInput } from "@repo/contract/asset/workflow";
import { createClient } from "../lib/api.ts";
import { mediaFlagArgs, readMediaInput } from "../lib/media-flags.ts";
import { uploadFile } from "../lib/media-upload.ts";
import { outputArgs, writeStructured } from "../lib/output.ts";
import { finish, followJob } from "../lib/recipe-job.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";
import { takeFlag, whereArg } from "../lib/where.ts";
import type { JsonObject, JsonValue } from "../lib/types.ts";
import { recipeCommand } from "./asset-recipes.ts";
import { partsCommand } from "./blender-parts.ts";

type Client = ReturnType<typeof createClient>;

type Job = RouterOutputs["asset"]["status"];

type Fields = Parameters<typeof mediaFlagArgs>[0];

const metadataCommand = <T extends z.ZodObject>(
  name: string,
  description: string,
  schema: T,
  run: (client: Client, input: z.output<T>) => Promise<JsonValue>,
) => {
  const args = { ...mediaFlagArgs(schema.shape), ...outputArgs };

  return defineCommand({
    args,
    meta: { name, description },
    run: async ({ args: given, rawArgs }) => {
      assertKnownFlags(rawArgs, args);
      const raw = await readMediaInput(schema.shape, rawArgs, (file) => file.path);
      const result = await run(createClient(), schema.parse(raw));

      if (!writeStructured(result, given)) {
        consola.log(JSON.stringify(result, null, 2));
      }
    },
  });
};

const sceneCommand = (
  name: string,
  description: string,
  fields: Fields,
  submit: (client: Client, input: JsonObject) => Promise<Job>,
  fileRecipe?: "render" | "fbx-to-glb",
) => {
  const args = {
    ...mediaFlagArgs(fields),
    ...whereArg,
    out: { type: "string", description: "Download the outputs to a directory or one file." },
    ...outputArgs,
  } as const;

  return defineCommand({
    args,
    meta: { name, description },
    run: async ({ args: given, rawArgs }) => {
      assertKnownFlags(rawArgs, args);

      if (fileRecipe && takeFlag(rawArgs, "--model-url").value !== undefined) {
        if (takeFlag(rawArgs, "--session-id").value !== undefined) {
          throw new Error("Pass --session-id or --model-url, not both.");
        }

        const render = fileRecipe === "render";
        const { rest, value } = takeFlag(rawArgs, render ? "--mode" : "--format");

        if (value !== undefined && value !== (render ? "turntable" : "glb")) {
          throw new Error(
            render ? "A model_url uses turntable mode." : "A file conversion exports GLB.",
          );
        }

        await runCommand(recipeCommand(fileRecipe), { rawArgs: [...rest] });

        return;
      }

      if (given.where !== "auto" && given.where !== "cloud") {
        throw new Error("Session operations run in the cloud. Use --where cloud or omit --where.");
      }

      const client = createClient();

      const input = await readMediaInput(
        fields,
        rawArgs,
        async (file) => await uploadFile(client, file),
      );

      const job = await followJob(client, await submit(client, input));

      if (job.status === "failed") {
        throw new Error(job.error ?? "Blender job failed.");
      }

      const target = given.out;

      if (target === undefined || target === "") {
        if (!writeStructured(job, given)) {
          consola.log(JSON.stringify(job, null, 2));
        }

        return;
      }

      const single = path.extname(target) !== "";

      const report = await finish(job, path.resolve(target), single);

      if (!writeStructured(report, given)) {
        consola.log(JSON.stringify(report, null, 2));
      }
    },
  });
};

const execute = RECIPES["blender-execute-code"];
const inspect = RECIPES["blender-get-scene-info"];
const preview = RECIPES["blender-preview"];
const add = RECIPES["blender-import-asset"];

export const blenderCommand = defineCommand({
  meta: {
    name: "blender",
    description: "Create and edit cloud Blender scenes, render and export game assets.",
  },
  subCommands: {
    session: metadataCommand(
      "session",
      "Use --action create, list, resume, fork, restore or delete.",
      blenderSessionInput,
      async (client, input) => await client.asset.blenderSession(input),
    ),
    "search-assets": metadataCommand(
      "search-assets",
      "Search Poly Haven for models, textures and HDRIs.",
      blenderSearchInput,
      async (client, input) => await client.asset.blenderSearchAssets(input),
    ),
    "execute-code": sceneCommand(
      "execute-code",
      execute.description,
      execute.input.shape,
      async (client, input) => await client.asset.blenderExecuteCode(execute.input.parse(input)),
    ),
    "get-scene-info": sceneCommand(
      "get-scene-info",
      inspect.description,
      inspect.input.shape,
      async (client, input) => await client.asset.blenderGetSceneInfo(inspect.input.parse(input)),
    ),
    preview: sceneCommand(
      "preview",
      preview.description,
      preview.input.shape,
      async (client, input) => await client.asset.blenderPreview(preview.input.parse(input)),
    ),
    "import-asset": sceneCommand(
      "import-asset",
      add.description,
      add.input.shape,
      async (client, input) => await client.asset.blenderImportAsset(add.input.parse(input)),
    ),
    render: sceneCommand(
      "render",
      "Render a session camera or use --model-url for a GLB turntable. Set --frames above one for video.",
      blenderRenderInput.in.shape,
      async (client, input) => await client.asset.blenderRender(cameraInput.parse(input)),
      "render",
    ),
    export: sceneCommand(
      "export",
      "Export a session, or use --model-url to convert an FBX or OBJ directly to GLB.",
      blenderExportInput.in.shape,
      async (client, input) =>
        await client.asset.blenderExport(RECIPES["blender-export"].input.strict().parse(input)),
      "fbx-to-glb",
    ),
    bake: recipeCommand("bake"),
    parts: partsCommand,
    measure: recipeCommand("measure"),
    decimate: recipeCommand("decimate"),
    "project-texture": recipeCommand("project-texture"),
    rig: recipeCommand("rig"),
    "add-animations": recipeCommand("add-animations"),
  },
});
