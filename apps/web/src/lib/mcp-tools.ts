import type { JsonValue } from "@repo/contract/json";
import type { ORPCContext } from "@repo/service/orpc";
import { requiresScope } from "@repo/contract/base";
import { creditEntry } from "@repo/contract/credits/credits-contract";
import { runInput } from "@repo/contract/generate/generate-schema";
import { RECIPE_PROCEDURES } from "@repo/contract/asset/recipe-schema";
import {
  animate3dInput,
  imageInput,
  MEDIA_MODELS,
  model3dInput,
  musicInput,
  removeBackgroundInput,
  soundInput,
  speechInput,
  videoInput,
} from "@repo/contract/generate/media-schema";
import { appRouter } from "@repo/service";
import type { McpToolMeta } from "@orpc/mcp";
import { mcp } from "@orpc/mcp";
import type { AnyProcedure } from "@orpc/server";
import { call, DecoratedProcedure, ORPCError, os } from "@orpc/server";
import { z } from "zod";

import { GALLERY_URI } from "#/lib/mcp-gallery-schema.ts";

export { MEDIA_MODELS } from "@repo/contract/generate/media-schema";

/** A skill as `agent-skills.ts` bundles it: its SKILL.md, frontmatter and other files. */
export interface Skill {
  content: string;
  description: string;
  files: readonly { content: string; path: string }[];
  frontmatter: { readonly [key: string]: string | { readonly [key: string]: string } };
  name: string;
}

/**
 * What a tool call runs with: the API's context plus the bundled skills.
 * `taskMode` is set when the call will be answered as an MCP task, so a
 * generation returns as soon as it is queued.
 */
export type McpContext = ORPCContext & { skills: readonly Skill[]; taskMode?: boolean };

const titledTool = (meta: McpToolMeta & { title: string }) =>
  mcp.tool({ ...meta, annotations: { ...meta.annotations, title: meta.title } });

const asTool = (procedure: AnyProcedure, meta: McpToolMeta & { title: string }) =>
  new DecoratedProcedure(procedure["~orpc"]).meta(titledTool(meta));

const readOnly = { destructiveHint: false, openWorldHint: false, readOnlyHint: true } as const;
const mutates = { destructiveHint: false, readOnlyHint: false } as const;
const external = { ...mutates, openWorldHint: true } as const;

const tool = os.$context<McpContext>();

const recipeTools = Object.fromEntries(
  Object.entries(RECIPE_PROCEDURES).map(([recipe, procedure]) => {
    const name = `asset_${recipe.replaceAll("-", "_")}`;

    return [
      name,
      asTool(appRouter.asset[procedure], {
        annotations: external,
        name,
        title: `Run the ${recipe} recipe`,
      }),
    ];
  }),
);

const generateTool = tool.meta(requiresScope("generate"));

type ModelInput = Record<string, JsonValue>;

const runModel = async (context: McpContext, endpoint: string, body: ModelInput, wait: number) =>
  await call(
    appRouter.generate.run,
    { endpoint_id: endpoint, input: body, wait_seconds: context.taskMode === true ? 0 : wait },
    { context },
  );

const runTool = (name: string) =>
  generateTool
    .meta(
      titledTool({
        annotations: external,
        description:
          "Runs a model to make a game asset (image, video, audio clip, 3D model or text) for a game the user is building, billed against your credits; do not call it for a request that has nothing to do with a game. Pass the endpoint id and the model's input (see generate_schema). Waits up to `wait_seconds` for the result; a job still running by then returns its `request_id` and status, to follow with generate_status. Needs a positive credit balance (403 `insufficient_credits`) and a priced model (400 `unknown_endpoint`).",
        name,
        title: "Generate game media",
      }),
    )
    .input(runInput)
    .handler(
      async ({ context, input }) =>
        await runModel(context, input.endpoint_id, input.input, input.wait_seconds),
    );

const generateTools = {
  generate_run: runTool("generate_run"),

  generate_docs: asTool(appRouter.generate.docs, {
    annotations: { ...readOnly, openWorldHint: true },
    description:
      "Searches the model documentation: how a model is prompted, what its inputs mean, which to pick for a task.",
    name: "generate_docs",
    title: "Search model docs",
  }),

  generate_models: asTool(appRouter.generate.models, {
    annotations: { ...readOnly, openWorldHint: true },
    description:
      "Searches the game-asset models generate can run, by what they do (`query`) or by id, with a cursor for the next page.",
    name: "generate_models",
    title: "Search models",
  }),

  generate_pricing: asTool(appRouter.generate.pricing, {
    annotations: { ...readOnly, openWorldHint: true },
    description: "A model's price per unit, which generate bills against your credits.",
    name: "generate_pricing",
    title: "Model pricing",
  }),

  generate_schema: asTool(appRouter.generate.schema, {
    annotations: { ...readOnly, openWorldHint: true },
    description:
      "A model's input and output schema: what generate's `input` takes. `openapi` gives the full OpenAPI document.",
    name: "generate_schema",
    title: "Model schema",
  }),

  generate_status: asTool(appRouter.generate.status, {
    annotations: { ...external, idempotentHint: true },
    description:
      "Follows a generate job: its status (`status`), its output once COMPLETED (`result`, which settles the bill), or `cancel`.",
    name: "generate_status",
    title: "Generation status",
  }),

  generate_upload: asTool(appRouter.generate.upload, {
    annotations: external,
    description:
      "Opens an upload slot for a game asset model input that takes a file's URL (a reference image, an audio clip to transform). PUT the file's bytes to `uploadUrl` (on this server, valid 15 minutes) with the `headers` given, e.g. `curl -T file.png -H 'Content-Type: image/png' \"$uploadUrl\"`, then pass `fileUrl` to the model.",
    name: "generate_upload",
    title: "Upload a model input",
  }),
};

const waitFor = (context: McpContext, wait: number) => (context.taskMode === true ? 0 : wait);

/** The tools that queue a generation, which a client with the tasks extension gets back as a task. */
export const TASK_TOOLS: ReadonlySet<string> = new Set([
  "generate_run",
  "generate",
  "generate_animate_3d",
  "generate_3d",
  "generate_image",
  "generate_music",
  "generate_sound",
  "generate_speech",
  "generate_video",
  "generate_remove_background",
]);

const forGames =
  "Only for assets of a game the user is building; do not call it for a request that has nothing to do with a game.";

const billed =
  "Billed against your credits; waits up to `wait_seconds`, then returns the `request_id` to follow with generate_status.";

const mediaTools = {
  generate_animate_3d: generateTool
    .meta(
      titledTool({
        annotations: external,
        description: `Rigs a humanoid game character GLB, e.g. one generate_3d made, and bakes animation clips onto that one skeleton: a GLB per \`animation_action_ids\` entry from Meshy's animation library, plus walking and running (Meshy rigging: \`${MEDIA_MODELS.animate3d[0]}\`). The 3d reference of the model-catalog skill lists the clip ids games use. Next: asset_add_animations merges the clips onto \`rigged_character_glb\` as one file (free), then asset_optimize. ${forGames} ${billed}`,
        name: "generate_animate_3d",
        title: "Rig and animate a 3D character",
      }),
    )
    .input(animate3dInput)
    .handler(
      async ({ context, input }) =>
        await call(
          appRouter.generate.animate3d,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
    ),

  generate_3d: generateTool
    .meta(
      titledTool({
        annotations: external,
        description: `Generates a textured 3D game model (GLB) from a prompt, or from an image when \`image_url\` is given (Meshy 7.1: \`${MEDIA_MODELS.model3d.join("`, `")}\`); a low \`target_polycount\` suits games. To animate a character, model it with \`pose_mode\` and pass its \`model_glb\` to generate_animate_3d. Next: asset_optimize scales it, sets its pivot and triangle budget and compresses it for loading; asset_inspect checks the result. ${forGames} ${billed}`,
        name: "generate_3d",
        title: "Generate a 3D game model",
      }),
    )
    .input(model3dInput)
    .handler(
      async ({ context, input }) =>
        await call(
          appRouter.generate.model3d,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
    ),

  generate_image: generateTool
    .meta(
      titledTool({
        annotations: external,
        description: `Generates game images from a prompt, or edits and combines reference images when \`image_urls\` is given (GPT Image 2.5: \`${MEDIA_MODELS.image.join("`, `")}\`). \`background: transparent\` makes sprites and props with no background to remove. Next: generate_remove_background cuts out an opaque image, generate_video with \`image_url\` animates it, generate_3d with \`image_url\` makes it a model. ${forGames} ${billed}`,
        name: "generate_image",
        title: "Generate a game image",
      }),
    )
    .input(imageInput)
    .handler(
      async ({ context, input }) =>
        await call(
          appRouter.generate.image,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
    ),

  generate_music: generateTool
    .meta(
      titledTool({
        annotations: external,
        description: `Composes game music from a prompt: genre, mood, instruments, structure (ElevenLabs Music v2.5: \`${MEDIA_MODELS.music[0]}\`). Next: asset_audio_master trims and normalises it to the game's loudness. ${forGames} ${billed}`,
        name: "generate_music",
        title: "Generate game music",
      }),
    )
    .input(musicInput)
    .handler(
      async ({ context, input }) =>
        await call(
          appRouter.generate.music,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
    ),

  generate_sound: generateTool
    .meta(
      titledTool({
        annotations: external,
        description: `Generates a game sound effect from a description: a jump, a hit, an explosion, ambience (ElevenLabs Sound Effects: \`${MEDIA_MODELS.sound[0]}\`). Next: asset_audio_master trims, fades and normalises it to the game's loudness. ${forGames} ${billed}`,
        name: "generate_sound",
        title: "Generate a game sound effect",
      }),
    )
    .input(soundInput)
    .handler(
      async ({ context, input }) =>
        await call(
          appRouter.generate.sound,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
    ),

  generate_speech: generateTool
    .meta(
      titledTool({
        annotations: external,
        description: `Speaks a line of game text: dialogue, narration, an announcer (ElevenLabs v4, which takes audio tags for delivery: \`${MEDIA_MODELS.speech[0]}\`). Next: asset_audio_master trims and normalises the take. ${forGames} ${billed}`,
        name: "generate_speech",
        title: "Generate game speech",
      }),
    )
    .input(speechInput)
    .handler(
      async ({ context, input }) =>
        await call(
          appRouter.generate.speech,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
    ),

  generate_video: generateTool
    .meta(
      titledTool({
        annotations: external,
        description: `Generates a game video clip (a trailer shot, a cutscene) with sound from a prompt, or animates an image when \`image_url\` is given (Seedance 2.5: \`${MEDIA_MODELS.video.join("`, `")}\`). Video takes minutes: expect a \`request_id\` to follow with generate_status. Next: asset_video_to_sheet tiles an animation or effect into a sprite sheet, asset_video_probe exports chosen frames, asset_trailer_render cuts clips into a trailer. ${forGames} ${billed}`,
        name: "generate_video",
        title: "Generate a game video",
      }),
    )
    .input(videoInput)
    .handler(
      async ({ context, input }) =>
        await call(
          appRouter.generate.video,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
    ),

  generate_remove_background: generateTool
    .meta(
      titledTool({
        annotations: external,
        description: `Cuts the subject out of a game asset image onto a transparent background, for sprites and props; \`prompt\` names what to keep when the cut is ambiguous (Bria Guided Remove Background: \`${MEDIA_MODELS.removeBackground[0]}\`). The cutout loads as a sprite, or goes to generate_video or generate_3d as \`image_url\`. ${forGames} ${billed}`,
        name: "generate_remove_background",
        title: "Remove a game asset's background",
      }),
    )
    .input(removeBackgroundInput)
    .handler(
      async ({ context, input }) =>
        await call(
          appRouter.generate.removeBackground,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
    ),
};

const deleteAnnotations = {
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
  readOnlyHint: false,
} as const;

// WARNING: old tool names the ChatGPT app in review snapshotted; keep byte-identical. Remove this block and "generate" in TASK_TOOLS once OpenAI approves a version listing generate_run, games_list and games_delete.
const legacyTools = {
  deployments: asTool(appRouter.games.list, {
    annotations: readOnly,
    name: "deployments",
    title: "Your games",
  }),
  deployments_delete: tool
    .meta(requiresScope("games:write"))
    .meta(
      titledTool({
        annotations: deleteAnnotations,
        description: "Permanently deletes one of the caller's games and all of its deployed files.",
        name: "deployments_delete",
        title: "Delete a game",
      }),
    )
    .input(
      z.object({
        gameId: z
          .string()
          .describe(
            "The id of one of your games: a game's `id` in the deployments list, or the `gameId` deploy returned",
          ),
      }),
    )
    .output(z.object({ success: z.literal(true) }))
    .handler(async ({ context, input }) => {
      const { games } = await call(appRouter.games.list, undefined, { context });
      const game = games.find(({ id }) => id === input.gameId);

      if (!game) {
        throw new ORPCError("NOT_FOUND", {
          message: `You have no game with id "${input.gameId}".`,
        });
      }

      return await call(appRouter.games.delete, { slug: game.slug }, { context });
    }),
  generate: runTool("generate"),
};

export const tools = {
  credits: tool
    .meta(requiresScope("credits:read"))
    .meta(
      titledTool({
        annotations: readOnly,
        description:
          "Returns your generation credit balance in micro-USD (1,000,000 = $1) and your 100 most recent ledger entries, so you can tell whether a generation will run.",
        name: "credits",
        title: "Credit balance",
      }),
    )
    .output(z.object({ balanceMicro: z.number().int(), entries: z.array(creditEntry) }))
    .handler(async ({ context }) => {
      const { balanceMicro, entries } = await call(appRouter.credits.me, undefined, { context });

      return { balanceMicro, entries };
    }),
  deploy: asTool(appRouter.games.deploy, {
    annotations: { ...mutates, destructiveHint: true, openWorldHint: false },
    name: "deploy",
    title: "Deploy a game",
  }),
  games_list: asTool(appRouter.games.list, {
    annotations: readOnly,
    name: "games_list",
    title: "Your games",
  }),
  ...legacyTools,
  games_delete: asTool(appRouter.games.delete, {
    annotations: deleteAnnotations,
    name: "games_delete",
    title: "Delete a game",
  }),
  fork: asTool(appRouter.games.source, {
    annotations: readOnly,
    name: "fork",
    title: "Fork a game's source",
  }),
  asset_inspect: asTool(appRouter.asset.inspect, {
    annotations: { ...readOnly, openWorldHint: true },
    name: "asset_inspect",
    title: "Inspect a 3D model",
  }),
  asset_optimize: asTool(appRouter.asset.optimize, {
    annotations: external,
    name: "asset_optimize",
    title: "Optimize a 3D model",
  }),
  asset_status: asTool(appRouter.asset.status, {
    annotations: { ...readOnly, openWorldHint: true },
    name: "asset_status",
    title: "Follow an asset recipe job",
  }),
  ...recipeTools,
  check: asTool(appRouter.playtest.check, {
    annotations: external,
    name: "check",
    title: "Check a built game",
  }),
  playtest_run: asTool(appRouter.playtest.run, {
    annotations: external,
    name: "playtest_run",
    title: "Let a model playtest a built game",
  }),
  games_browse: asTool(appRouter.games.browse, {
    _meta: {
      ui: { resourceUri: GALLERY_URI, visibility: ["model", "app"] },
      "ui/resourceUri": GALLERY_URI,
    },
    annotations: readOnly,
    name: "games_browse",
    title: "Browse games",
  }),
  ...generateTools,
  ...mediaTools,
  skills: tool
    .meta(
      titledTool({
        annotations: readOnly,
        description:
          "The vibedgames game-studio skills: without `name`, every skill and what it is for; with one, its full SKILL.md — how to build, art-direct, add multiplayer to, balance and ship a browser game.",
        name: "skills",
        title: "Game-studio skills",
      }),
    )
    .input(z.object({ name: z.string().optional().describe("A skill's name from the list") }))
    .handler(({ context, input }) => {
      if (input.name === undefined) {
        return {
          skills: context.skills.map(({ description, name }) => ({ description, name })),
        };
      }

      const skill = context.skills.find(({ name }) => name === input.name);

      if (!skill) {
        throw new ORPCError("NOT_FOUND", {
          message: `No skill "${input.name}". Call skills without a name to list them.`,
        });
      }

      return { content: skill.content, description: skill.description, name: skill.name };
    }),
  whoami: asTool(appRouter.auth.me, { annotations: readOnly, name: "whoami", title: "Who am I" }),
};
