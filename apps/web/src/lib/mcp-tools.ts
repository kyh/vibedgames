import {
  assetCommands,
  blenderExportInput,
  blenderRenderInput,
  jobStatusInput,
} from "@repo/contract/asset/workflow";
import type { ORPCContext } from "@repo/service/orpc";
import { requiresScope } from "@repo/contract/base";
import { creditEntry } from "@repo/contract/credits/credits-contract";
import { DEPLOY_DESCRIPTION, deployOutput } from "@repo/contract/games/games-contract";
import { deployInput } from "@repo/contract/games/games-schema";
import {
  managedReference,
  referencesAddToolInput,
} from "@repo/contract/references/references-schema";
import { skillsInput } from "@repo/contract/skills/skills-schema";
import {
  HOSTED_ASSET_TOOL_NAMES,
  HOSTED_ASSET_TOOLS,
  hostedToolProcedure,
  recipeProcedure,
} from "@repo/contract/asset/recipe-schema";
import {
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
  assetCommands.map((recipe) => {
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
  HOSTED_ASSET_TOOL_NAMES.filter((name) => !("noTool" in HOSTED_ASSET_TOOLS[name])).map((name) => {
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
      "A model's price per unit, which the generate tools bill against your credits; each generate tool names its model's endpoint id. One run can use many units: the model-catalog skill says what a 3D run costs. Blender and asset tools are not listed: they bill their seconds, mostly $0.01 to $0.02 a call.",
    name: "generate_pricing",
    title: "Model pricing",
  }),

  job_status: generateTool
    .meta(
      titledTool({
        annotations: { ...external, destructiveHint: true, idempotentHint: true },
        name: "job_status",
        title: "Follow a job",
        description:
          "For Blender, assets or playtests, supply job_id. For generation, supply endpoint_id and request_id with action status, result (once COMPLETED; settles billing) or cancel. wait_seconds waits for the job to end first. Never resubmit a pending job.",
      }),
    )
    .input(jobStatusInput)
    .handler(async ({ context, input }) =>
      "job_id" in input
        ? await call(appRouter.asset.status, input, { context })
        : await call(appRouter.generate.status, input, { context }),
    ),

  generate_upload: asTool(appRouter.generate.upload, {
    annotations: external,
    description:
      "Upload a game asset, model input or built game archive. PUT the bytes to `uploadUrl` within 15 minutes with the returned `headers`. Pass `fileUrl` to the next tool, for example as `archive_url` for playtest_run or check. Publishing uses deploy's own upload slot.",
    name: "generate_upload",
    title: "Upload a game file",
  }),
};

type Deployed = z.infer<typeof deployOutput>;

const publishCall = (slug: string, deploymentId: string) =>
  `call deploy with slug "${slug}", deploymentId "${deploymentId}" and publish: true`;

/** What to tell the agent after a `deploy` call, from the slug and what the call staged or published. */
export const deployGuidance = (slug: string, deployed: Deployed) => {
  if (deployed.published) {
    return `Live at ${deployed.url ?? `https://${slug}.vibedgames.com`}: give the person this link.`;
  }

  const steps = [];

  if (deployed.bundleUpload) {
    steps.push(
      "PUT the built game as a gzipped tar with index.html at its root to bundleUpload.url using bundleUpload.headers.",
    );
  }

  if (deployed.uploads.length > 0) {
    steps.push("PUT each file in uploads to its url with its headers.");
  }

  if (deployed.sourceUpload) {
    steps.push("PUT the source archive to sourceUpload.url using sourceUpload.headers.");
  }

  if (steps.length > 0) {
    return `${steps.join(" ")} Complete all uploads within 15 minutes, then ${publishCall(slug, deployed.deploymentId)}.`;
  }

  return `Staged ${deployed.fileCount} files. Add more with deploymentId "${deployed.deploymentId}", or ${publishCall(slug, deployed.deploymentId)} to go live.`;
};

const generationGuidance = (
  context: McpContext,
  { endpoint_id, request_id, status }: { endpoint_id: string; request_id: string; status: string },
) =>
  context.taskMode !== true && (status === "IN_QUEUE" || status === "IN_PROGRESS")
    ? `Not done yet (${status}). Call job_status with endpoint_id "${endpoint_id}", request_id "${request_id}" and action "status" and wait_seconds 20 until it ends, then action "result" for its output.`
    : undefined;

const guideGeneration = <Run extends { endpoint_id: string; request_id: string; status: string }>(
  context: McpContext,
  run: Run,
) => ({ ...run, guidance: generationGuidance(context, run) });

const waitFor = (context: McpContext, wait: number) => (context.taskMode === true ? 0 : wait);

/** The tools that queue a generation, which a client with the tasks extension gets back as a task. */
export const TASK_TOOLS: ReadonlySet<string> = new Set([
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
  "Billed against your credits; waits up to `wait_seconds`, then returns the `request_id` to follow with job_status. Pass `wait_seconds: 0` to get the `request_id` at once, for example to start several together or from a subagent.";

const mediaTools = {
  generate_3d: generateTool
    .meta(
      titledTool({
        annotations: external,
        description: `Generates a textured 3D game model (GLB) from a prompt, from an image in \`image_url\`, or from up to four views of one subject when \`back_url\`, \`left_url\` or \`right_url\` join it, so the sides you can't see in one picture aren't guessed (\`${MEDIA_MODELS.model3d.join("`, `")}\`; the last runs when \`left_url\` is given, and its model arrives 1 m tall facing +x, so turn it with asset_optimize's \`yaw_degrees: -90\`); a low \`target_polycount\` suits games. To animate a character, model it with \`pose_mode\` and pass its GLB (\`model_urls.glb\`) to blender_low_poly, then blender_rig. Next: asset_optimize scales it, sets its pivot and triangle budget and compresses it for loading; asset_inspect checks the result. ${forGames} ${billed}`,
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
        description: `Generates game images from a prompt, or edits and combines reference images when \`image_urls\` is given (GPT Image 2.6: \`${MEDIA_MODELS.image.join("`, `")}\`). \`background: transparent\` makes sprites and props with no background to remove. Next: generate_remove_background cuts out an opaque image, generate_video with \`image_url\` animates it, generate_3d with \`image_url\` makes it a model. ${forGames} ${billed}`,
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
        description: `Generates a game video clip (a trailer shot, a cutscene) with sound from a prompt, or animates an image when \`image_url\` is given (Seedance 2.5: \`${MEDIA_MODELS.video.join("`, `")}\`). Video takes minutes: expect a \`request_id\` to follow with job_status. Next: asset_video_to_sheet tiles an animation or effect into a sprite sheet, asset_video_probe exports chosen frames, asset_trailer_render cuts clips into a trailer. ${forGames} ${billed}`,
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

/** The tools only an admin sees: they change what every person's agent gets. */
export const ADMIN_TOOLS = ["references_add"] as const;

const MANAGE_URL = "https://www.vibedgames.com/references?manage=true";

/** What to tell the agent after it added a reference, or asked how one is doing. */
export const addedGuidance = ({
  error,
  id,
  status,
  visibility,
}: Pick<z.infer<typeof managedReference>, "error" | "id" | "status" | "visibility">) => {
  if (status === "processing") {
    return `Its frames are still being cut. Call references_add with only id "${id}" until its status is \`ready\`.`;
  }

  if (status === "failed") {
    return `Its frames could not be cut (${error ?? "no reason given"}). Fix the recording, then add it again.`;
  }

  return visibility === "public"
    ? "It is live now: it replaced the public one. Tell the person."
    : `It is stored in private. Tell the person to check and publish it at ${MANAGE_URL}; no tool can publish it.`;
};

const deleteAnnotations = {
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
  readOnlyHint: false,
} as const;

const LEDGER_ENTRIES = 25;

export const tools = {
  credits: tool
    .meta(requiresScope("credits:read"))
    .meta(
      titledTool({
        annotations: readOnly,
        description:
          "Returns your generation credit balance in micro-USD (1,000,000 = $1) and your 25 most recent ledger entries, so you can tell whether a generation will run.",
        name: "credits",
        title: "Credit balance",
      }),
    )
    .output(z.object({ balanceMicro: z.number().int(), entries: z.array(creditEntry) }))
    .handler(async ({ context }) => {
      const { balanceMicro, entries } = await call(appRouter.credits.me, undefined, { context });

      return { balanceMicro, entries: entries.slice(0, LEDGER_ENTRIES) };
    }),
  deploy: tool
    .meta(requiresScope("games:write"))
    .meta(
      titledTool({
        annotations: { ...external, destructiveHint: true },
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
  blender_session: asTool(appRouter.asset.blenderSession, {
    annotations: { ...mutates, destructiveHint: true, openWorldHint: false },
    name: "blender_session",
    title: "Manage Blender scenes",
  }),
  blender_search_assets: asTool(appRouter.asset.blenderSearchAssets, {
    annotations: { ...readOnly, openWorldHint: true },
    name: "blender_search_assets",
    title: "Search Poly Haven",
  }),
  blender_execute_code: asTool(appRouter.asset.blenderExecuteCode, {
    annotations: external,
    name: "blender_execute_code",
    title: "Execute Blender Python",
  }),
  blender_get_scene_info: asTool(appRouter.asset.blenderGetSceneInfo, {
    annotations: external,
    name: "blender_get_scene_info",
    title: "Inspect Blender scene",
  }),
  blender_look: asTool(appRouter.asset.blenderLook, {
    annotations: external,
    name: "blender_look",
    title: "Preview Blender scene",
  }),
  blender_import_asset: asTool(appRouter.asset.blenderImportAsset, {
    annotations: external,
    name: "blender_import_asset",
    title: "Import into Blender",
  }),
  blender_bake: asTool(appRouter.asset.bake, {
    annotations: external,
    name: "blender_bake",
    title: "Bake mesh maps",
  }),
  blender_low_poly: asTool(appRouter.asset.lowPoly, {
    annotations: external,
    name: "blender_low_poly",
    title: "Make a low-poly copy",
  }),
  blender_repaint: asTool(appRouter.asset.repaint, {
    annotations: external,
    name: "blender_repaint",
    title: "Repaint a model from pictures",
  }),
  blender_rig: asTool(appRouter.asset.rig, {
    annotations: external,
    name: "blender_rig",
    title: "Rig and animate a character",
  }),
  blender_add_animations: asTool(appRouter.asset.addAnimations, {
    annotations: external,
    name: "blender_add_animations",
    title: "Add animations to a character",
  }),
  blender_export: generateTool
    .meta(
      titledTool({
        annotations: external,
        name: "blender_export",
        title: "Export a Blender scene or convert a file",
        description:
          "Supply session_id to export GLB, FBX, OBJ, USD or the complete blend scene. Set bake_size when the GLB's materials use noise, ramps or bump, which it otherwise drops. Or supply model_url to convert an FBX or OBJ directly to GLB. Billed from $0.01. Follow job_id with job_status.",
      }),
    )
    .input(blenderExportInput)
    .handler(async ({ context, input }) =>
      "session_id" in input
        ? await call(appRouter.asset.blenderExport, input, { context })
        : await call(appRouter.asset.fbxToGlb, input, { context }),
    ),
  blender_render: generateTool
    .meta(
      titledTool({
        annotations: external,
        name: "blender_render",
        title: "Render a camera or turntable",
        description:
          "Supply session_id for a scene camera or model_url for a GLB turntable. One frame returns a still. Set frames above one for video. Billed from $0.01. Follow job_id with job_status.",
      }),
    )
    .input(blenderRenderInput)
    .handler(async ({ context, input }) =>
      "session_id" in input
        ? await call(appRouter.asset.blenderRender, input, { context })
        : await call(appRouter.asset.render, input, { context }),
    ),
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
  references_add: generateTool
    .meta(
      titledTool({
        annotations: { ...external, destructiveHint: true },
        description:
          "Admins of the Vibedgames library only. Adds a prefab, a 3D model, a screenshot or a recording to the references. First PUT the file to a generate_upload URL, then pass its `fileUrl`: `archive_url` for the folder of a prefab or a model as a .tar.gz, `image_url` for a screenshot, `video_url` for a recording. A new one is private until the person publishes it. A prefab or a model whose id the library already has is replaced at once, live or not, and the old files are gone, so do that only when asked to. A recording takes a minute: call again with its `id` until its status is `ready`.",
        name: "references_add",
        title: "Add a reference",
      }),
    )
    .input(referencesAddToolInput)
    .output(managedReference.extend({ guidance }))
    .handler(async ({ context, input }) => {
      const { id, wait_seconds: waitSeconds, ...upload } = input;

      if (id !== undefined && Object.values(upload).some((value) => value !== undefined)) {
        throw toolError(
          "BAD_REQUEST",
          "`id` follows a recording that is already added.",
          "Pass `id` alone to follow it, or leave `id` out to add another reference.",
        );
      }

      const added =
        id === undefined
          ? await call(appRouter.references.add, upload, { context })
          : await call(
              appRouter.references.process,
              { id, wait_seconds: waitSeconds },
              { context },
            );

      return { ...added, guidance: addedGuidance(added) };
    }),
  references_get: asTool(appRouter.references.get, {
    annotations: readOnly,
    name: "references_get",
    title: "Open a reference",
  }),
  references_search: asTool(appRouter.references.search, {
    annotations: readOnly,
    name: "references_search",
    title: "Search references",
  }),
  report_issue: asTool(appRouter.report.issue, {
    annotations: external,
    name: "report_issue",
    title: "Report a Vibedgames bug",
  }),
  skills: tool
    .meta(
      titledTool({
        annotations: readOnly,
        description:
          "The Vibedgames game-studio skills: without `name`, every skill and what it is for; with one, its full SKILL.md — how to build, art-direct, add multiplayer to, balance and ship a game — and the paths of its other files, which `file` reads.",
        name: "skills",
        title: "Game-studio skills",
      }),
    )
    .input(skillsInput)
    .handler(({ context, input }) => {
      if (input.name === undefined) {
        if (input.file !== undefined) {
          throw toolError(
            "BAD_REQUEST",
            "`file` needs the skill it belongs to.",
            "Call skills again with that skill's name beside file.",
          );
        }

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

      if (input.file !== undefined && input.file !== "SKILL.md") {
        const file = skill.files.find(({ path }) => path === input.file);

        if (!file) {
          throw toolError(
            "NOT_FOUND",
            `No file "${input.file}" in the ${skill.name} skill.`,
            `Call skills with name "${skill.name}" and no file: \`files\` lists the paths it has.`,
          );
        }

        return { content: file.content, file: file.path, name: skill.name };
      }

      return {
        content: skill.content,
        description: skill.description,
        files: skill.files.map(({ path }) => path),
        name: skill.name,
      };
    }),
  whoami: asTool(appRouter.auth.me, { annotations: readOnly, name: "whoami", title: "Who am I" }),
};
