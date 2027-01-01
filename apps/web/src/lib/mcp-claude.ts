import { appRouter } from "@repo/service";

import { LEFT_OUT_FILES, LEFT_OUT_SKILLS, SKILL_EDITS } from "#/content/claude-skill-edits.ts";
import { createMcpEndpoint } from "#/lib/mcp.ts";
import type { McpSurface } from "#/lib/mcp.ts";
import type { Skill } from "#/lib/mcp-tools.ts";
import { asTool, external, tools } from "#/lib/mcp-tools.ts";

/**
 * The tools `/mcp/claude` does not serve. The Claude directory takes no
 * connector that makes images, video or audio with an AI model (Software
 * Directory Policy, section 4B), so every tool that runs one is out, and so is
 * what only serves those: the model price list and the image-prompt writer.
 * `generate_3d` is out with them because its textures are AI-made images.
 *
 * `generate_upload` stays: it makes nothing, it hands out the upload slot that
 * `check`, `playtest_run` and the Blender tools read from.
 */
export const LEFT_OUT_TOOLS: ReadonlySet<string> = new Set([
  "asset_sprite_prompt",
  "generate_3d",
  "generate_image",
  "generate_music",
  "generate_pricing",
  "generate_remove_background",
  "generate_sound",
  "generate_speech",
  "generate_video",
]);

const claudeTools: McpSurface["tools"] = {
  ...Object.fromEntries(Object.entries(tools).filter(([name]) => !LEFT_OUT_TOOLS.has(name))),
  job_status: asTool(appRouter.asset.status, {
    annotations: { ...external, destructiveHint: true, idempotentHint: true },
    description:
      "Follows a Blender, asset or playtest job by its job_id. wait_seconds waits for the job to end first. Never resubmit a pending job.",
    name: "job_status",
    title: "Follow a job",
  }),
};

/** What tool and argument descriptions say instead, where they name a left-out tool. In order: a phrase comes before any part of it. */
export const REWORDED: readonly (readonly [phrase: string, replacement: string])[] = [
  ["one generate returned (e.g. generate 3d's `model_glb`), one an asset", "one an asset"],
  ["a URL generate or another asset step returned", "a URL another step returned"],
  ["Returns your generation credit balance", "Returns your credit balance"],
  ["whether a generation will run", "whether a billed job will run"],
  ["the URL of an asset generate made", "the URL of an asset another tool made"],
  ["a generated asset's URL", "such an asset's URL"],
  ["a URL a generate tool returned", "a URL an asset tool returned"],
  ["before placing a generated model", "before placing a model"],
  [
    "Run it on every model `generate 3d` or `blender add-animations` returns",
    "Run it on every model `blender export` or `blender add-animations` returns",
  ],
  ["Keeps a detailed `generate 3d` mesh's surface", "Keeps a detailed mesh's surface"],
  [
    "For a hero, generate at 300,000 triangles and bring it down to 30,000 here: sharper than generating at 30,000.",
    "For a hero, model at up to 300,000 triangles and bring it down to 30,000 here.",
  ],
  [
    "Sharpens the face and details `generate 3d` blurs: give it the pictures the model was made from.",
    "Sharpens the face and details: give it the pictures the model was made from.",
  ],
  ["such as one `generate 3d` made or one built", "such as one built"],
  ["or a motion generator's FBX", "or a mocap FBX"],
  ["e.g. from a motion or 3D generator", "e.g. from a mocap or modelling tool"],
  [
    "every take `generate sound`, `generate music` or `generate speech` returns before it ships",
    "every recording before it ships",
  ],
  [
    "or `generate video`, the bed from `generate music`;",
    "or the person's own footage, the bed from their music;",
  ],
  ["Check a `generate video` result or a capture", "Check a capture"],
  ["an animation or effect `generate video` made", "a recorded animation or effect"],
  ["e.g. an animation generate video returned", "e.g. a recorded animation"],
  ["out of generated sprites", "out of sprites"],
  ["Snaps a generated image", "Snaps an image"],
  [
    "Turns a generated pose board (generate_image with a sprite-prompt pose-board prompt)",
    "Turns a pose board (one picture with a character's poses in a grid)",
  ],
  [
    "`--leg-color` gives legs painted by sprite-prompt `--paint-legs` their own color",
    "`--leg-color` gives legs painted in one flat color their own color",
  ],
  [
    "Upload a game asset, model input or built game archive.",
    "Upload a game asset or a built game archive.",
  ],
];

const reword = (text: string) => {
  let reworded = text;

  for (const [phrase, replacement] of REWORDED) {
    reworded = reworded.replaceAll(phrase, replacement);
  }

  return reworded;
};

const instructions = [
  "Vibedgames is a game studio for agents: skills, Blender and asset processing for any game, plus playtests and hosting at {slug}.vibedgames.com for web builds. Every tool is for a game the user is building; do not call one for a request that has nothing to do with a game.",
  "Call `skills` with name `game-playbook` for the build order and `game-review` before publishing. Use the connected tools for hosted work. Check each tool’s input schema for the arguments it accepts.",
  "Before building an effect or tuning how something feels, call references_search: it holds prefabs (finished code, such as effects, to copy into a three.js or Phaser game), rigged 3D models to load and captures of games to study. references_get opens one, with its frames as a picture.",
  "For iOS and Android packaging and signing, read the distribute skill for local steps.",
  "This connection makes no images, video, audio or 3D models with an AI model. Art comes from the person's own files, models from references_search, CC0 models and textures from blender_search_assets, models you build in Blender and art drawn in code (the vector-art and vfx skills).",
  "Assets chain, each step's output URL the next one's input. 3D characters: built in Blender code from the person's pictures (the blender skill's character reference), exported, then blender_decimate with drop_hidden, blender_project_texture with by_part and the pictures, blender_rig with that export as parts_url, and asset_optimize. Props: built or imported in Blender, blender_export, then asset_optimize. 2D characters: the same rigged model, its clips rendered as one sprite sheet with blender_render (the blender skill's sprites reference); the person's own frames go through asset_pack_spritesheet. Recordings: asset_audio_master.",
  "For custom 3D work read the blender skill. Use blender_session, blender_execute_code or blender_import_asset, blender_get_scene_info and blender_preview, then blender_export. Use job_status with job_id for Blender, asset and test jobs.",
  "To test a build, call generate_upload, PUT the game tar archive to `uploadUrl` with the returned headers and pass `fileUrl` as `archive_url` to `check` or `playtest_run`. For an uninstrumented canvas build use `check` with `canvas`. Scripted and goal-directed play require both __GAME_DIAGNOSTICS__ and __GAME_TEST_HOOKS__ in test mode. Use `deploy` to publish when requested.",
  "Large files never ride a tool call: PUT them to the upload URL a tool returns.",
  "When a tool here is broken in a way only a code change can fix, call report_issue once so its developers see it, then carry on.",
].join(" ");

const edited = (path: string, text: string) => {
  let content = text;

  for (const [passage, replacement] of SKILL_EDITS.get(path) ?? []) {
    content = content.replace(passage, () => replacement);
  }

  return content;
};

const claudeSkill = (skill: Skill) => {
  const path = `${skill.name}/SKILL.md`;
  const description = edited(path, skill.description);

  return {
    content: edited(path, skill.content),
    description,
    files: skill.files.flatMap((file) => {
      const filePath = `${skill.name}/${file.path}`;

      return LEFT_OUT_FILES.has(filePath)
        ? []
        : [{ content: edited(filePath, file.content), path: file.path }];
    }),
    frontmatter: { ...skill.frontmatter, description },
    name: skill.name,
  } satisfies Skill;
};

const served = new WeakMap<readonly Skill[], readonly Skill[]>();

/** The skills as `/mcp/claude` serves them. Kept per list, so `mcp-skills.ts` digests each file once. */
export const claudeSkills = (skills: readonly Skill[]) => {
  const cached = served.get(skills);

  if (cached) {
    return cached;
  }

  const edition = skills.flatMap((skill) =>
    LEFT_OUT_SKILLS.has(skill.name) ? [] : [claudeSkill(skill)],
  );

  served.set(skills, edition);

  return edition;
};

const endpoint = createMcpEndpoint({
  instructions,
  path: "/mcp/claude",
  reword,
  tools: claudeTools,
});

/** `/mcp/claude`: the address in the Claude directory, `/mcp` without the tools above. */
export const handleClaudeMcpRequest: typeof endpoint = async (
  request,
  createContext,
  skills,
  apps,
) => await endpoint(request, createContext, claudeSkills(skills), apps);
