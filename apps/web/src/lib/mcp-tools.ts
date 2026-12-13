import type { ORPCContext } from "@repo/service/orpc";
import { requiresScope } from "@repo/contract/base";
import { creditEntry } from "@repo/contract/credits/credits-contract";
import { DEPLOY_DESCRIPTION, deployOutput } from "@repo/contract/games/games-contract";
import { deployInput } from "@repo/contract/games/games-schema";
import {
  ASSET_RECIPES,
  HOSTED_ASSET_TOOL_NAMES,
  HOSTED_ASSET_TOOLS,
  hostedToolProcedure,
  recipeProcedure,
} from "@repo/contract/asset/recipe-schema";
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
import { call, DecoratedProcedure, os } from "@orpc/server";
import { z } from "zod";

import { GALLERY_URI } from "#/lib/mcp-gallery-schema.ts";
import { guidance, toolError } from "#/lib/mcp-guidance.ts";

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
  ASSET_RECIPES.map((recipe) => {
    const name = `asset_${recipe.replaceAll("-", "_")}`;

    return [
      name,
      asTool(appRouter.asset[recipeProcedure(recipe)], {
        annotations: external,
        name,
        title: `Run the ${recipe} recipe`,
      }),
    ];
  }),
);

const hostedTools = Object.fromEntries(
  HOSTED_ASSET_TOOL_NAMES.filter((name) => !("mcp" in HOSTED_ASSET_TOOLS[name])).map((name) => {
    const toolName = `asset_${name.replaceAll("-", "_")}`;

    return [
      toolName,
      asTool(appRouter.asset[hostedToolProcedure(name)], {
        annotations: external,
        name: toolName,
        title: HOSTED_ASSET_TOOLS[name].title,
      }),
    ];
  }),
);

const generateTool = tool.meta(requiresScope("generate"));

const generateTools = {
  generate_pricing: asTool(appRouter.generate.pricing, {
    annotations: { ...readOnly, openWorldHint: true },
    description:
      "A model's price per unit, which the generate tools bill against your credits; each generate tool names its model's endpoint id.",
    name: "generate_pricing",
    title: "Model pricing",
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

type Deployed = z.infer<typeof deployOutput>;

const publishCall = (slug: string, deploymentId: string) =>
  `call deploy with slug "${slug}", deploymentId "${deploymentId}" and publish: true`;

/** What to tell the agent after a `deploy` call, from the slug and what the call staged or published. */
export const deployGuidance = (slug: string, deployed: Deployed) => {
  if (deployed.published) {
    const source = deployed.sourceUpload
      ? " PUT the source archive to sourceUpload.url to make it forkable."
      : "";

    return `Live at ${deployed.url ?? `https://${slug}.vibedgames.com`}: give the person this link.${source}`;
  }

  if (deployed.bundleUpload) {
    return `PUT the built game as one gzipped tar to bundleUpload.url within 15 minutes (\`tar -czf game.tgz -C dist . && curl -T game.tgz -H 'Content-Type: application/gzip' "$url"\`), then ${publishCall(slug, deployed.deploymentId)}.`;
  }

  if (deployed.uploads.length > 0) {
    return `PUT each file in uploads to its url with its content-type header within 15 minutes, then ${publishCall(slug, deployed.deploymentId)}.`;
  }

  return `Staged ${deployed.fileCount} files. Add more with deploymentId "${deployed.deploymentId}", or ${publishCall(slug, deployed.deploymentId)} to go live.`;
};

const generationGuidance = (
  context: McpContext,
  { endpoint_id, request_id, status }: { endpoint_id: string; request_id: string; status: string },
) =>
  context.taskMode !== true && (status === "IN_QUEUE" || status === "IN_PROGRESS")
    ? `Not done yet (${status}). Call generate_status with endpoint_id "${endpoint_id}", request_id "${request_id}" and action "status" every few seconds until it ends, then action "result" for its output.`
    : undefined;

const guideGeneration = <Run extends { endpoint_id: string; request_id: string; status: string }>(
  context: McpContext,
  run: Run,
) => ({ ...run, guidance: generationGuidance(context, run) });

const waitFor = (context: McpContext, wait: number) => (context.taskMode === true ? 0 : wait);

/** The tools that queue a generation, which a client with the tasks extension gets back as a task. */
export const TASK_TOOLS: ReadonlySet<string> = new Set([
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
    .handler(async ({ context, input }) =>
      guideGeneration(
        context,
        await call(
          appRouter.generate.animate3d,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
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
    .handler(async ({ context, input }) =>
      guideGeneration(
        context,
        await call(
          appRouter.generate.model3d,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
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
    .handler(async ({ context, input }) =>
      guideGeneration(
        context,
        await call(
          appRouter.generate.image,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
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
    .handler(async ({ context, input }) =>
      guideGeneration(
        context,
        await call(
          appRouter.generate.music,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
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
    .handler(async ({ context, input }) =>
      guideGeneration(
        context,
        await call(
          appRouter.generate.sound,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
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
    .handler(async ({ context, input }) =>
      guideGeneration(
        context,
        await call(
          appRouter.generate.speech,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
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
    .handler(async ({ context, input }) =>
      guideGeneration(
        context,
        await call(
          appRouter.generate.video,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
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
    .handler(async ({ context, input }) =>
      guideGeneration(
        context,
        await call(
          appRouter.generate.removeBackground,
          { ...input, wait_seconds: waitFor(context, input.wait_seconds) },
          { context },
        ),
      ),
    ),
};

const deleteAnnotations = {
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
  readOnlyHint: false,
} as const;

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
  deploy: tool
    .meta(requiresScope("games:write"))
    .meta(
      titledTool({
        annotations: { ...mutates, destructiveHint: true, openWorldHint: false },
        description: DEPLOY_DESCRIPTION,
        name: "deploy",
        title: "Deploy a game",
      }),
    )
    .input(deployInput)
    .output(deployOutput.extend({ guidance }))
    .handler(async ({ context, input }) => {
      const deployed = await call(appRouter.games.deploy, input, { context });

      return { ...deployed, guidance: deployGuidance(input.slug, deployed) };
    }),
  games_list: asTool(appRouter.games.list, {
    annotations: readOnly,
    name: "games_list",
    title: "Your games",
  }),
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
  ...hostedTools,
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
          "The Vibedgames game-studio skills: without `name`, every skill and what it is for; with one, its full SKILL.md — how to build, art-direct, add multiplayer to, balance and ship a browser game.",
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
        throw toolError(
          "NOT_FOUND",
          `No skill "${input.name}".`,
          "Call skills without a name to list them, then call it again with one of those names.",
        );
      }

      return { content: skill.content, description: skill.description, name: skill.name };
    }),
  whoami: asTool(appRouter.auth.me, { annotations: readOnly, name: "whoami", title: "Who am I" }),
};
