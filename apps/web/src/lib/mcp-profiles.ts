import type { oauthResources } from "@repo/service/identity/oauth-resources";

import type { Skill } from "@/lib/mcp-tools";
import { tools } from "@/lib/mcp-tools";

/**
 * Which cut of the platform an MCP endpoint serves. `full` is `/mcp`, every
 * tool and skill. `claude` is `/mcp/claude`, for Anthropic's connector
 * directory, whose policy bans generating audio, video and non-design images:
 * it keeps the platform tools, 3D and background removal, swaps the open
 * image tool for `generate_game_art`, and leaves out the audio, video and
 * any-model tools and the skills that teach them.
 */
export type McpProfile = "claude" | "full";

type ToolName = keyof typeof tools;

/** The protected resource (`oauth-resources.ts`) a profile's tokens are bound to. */
export type McpResource = Exclude<keyof ReturnType<typeof oauthResources>, "api">;

export const API_KEY_HINT =
  "Connect with OAuth, or send an API key as `Authorization: Bearer vg_…`; create one at www.vibedgames.com/settings.";

// WARNING: kept off /mcp so the live ChatGPT connector's tool list holds still.
const claudeOnlyTools = new Set<string>(["generate_game_art"]);

const fullTools = Object.keys(tools).filter(
  (name): name is ToolName => name in tools && !claudeOnlyTools.has(name),
);

const deployHowTo =
  "To deploy with the tool: call `deploy` with `bundle: true`, PUT the built game as one gzipped tar (`tar -czf game.tgz -C dist .`, index.html at its root) to `bundleUpload` (`curl -T game.tgz -H 'Content-Type: application/gzip' \"$url\"`), then call `deploy` with the `deploymentId` and `publish: true`. With no shell, send text files in `files` and generated assets as `encoding: url`, which the server fetches, rather than downloading them.";

const tasksHowTo =
  'A client with the io.modelcontextprotocol/tasks extension gets a generation back as a task as soon as it is queued, to follow with tasks/get. A task\'s `taskId` is only for tasks/get and tasks/cancel; its `_meta["com.vibedgames/generation"]` names the `endpoint_id` and `request_id` that generate_status and `vg generate status <endpoint_id> <request_id>` take.';

const closing = [
  "`games_browse` lists the games already on vibedgames, for inspiration or to play; hosts with MCP Apps show it as a gallery.",
  "The skills are also `skill://` resources (the io.modelcontextprotocol/skills extension: skills/list, skills/get), supporting files included.",
  API_KEY_HINT,
];

const claudeTools = [
  "whoami",
  "deploy",
  "deployments",
  "deployments_delete",
  "fork",
  "games_browse",
  "credits",
  "credits_redeem",
  "skills",
  "generate_status",
  "generate_3d",
  "generate_animate_3d",
  "generate_game_art",
  "generate_remove_background",
] as const satisfies readonly ToolName[];

const claudeWithoutSkills = [
  "audio",
  "character-design",
  "cinematography",
  "generate",
  "media-workflow",
  "model-catalog",
  "model-prompting",
  "regenerate-3d",
  "storytelling",
  "trailer",
];

const PROFILES = {
  claude: {
    instructions: [
      "vibedgames hosts browser games at {slug}.vibedgames.com and gives coding agents the tools to build and ship them.",
      "Every tool is for building, art-directing and shipping a game; for an image request unrelated to a game, use another tool rather than these.",
      "Start with `skills` for how to build, art-direct and ship a game; `generate_game_art` draws stylized game design assets (sprites, tilesets, textures, UI icons, logos), `generate_3d` and `generate_animate_3d` make 3D models and rig them, `generate_remove_background` cuts a sprite out; `deploy` puts the game live.",
      "If you have a shell, the `vg` CLI deploys in one step: `npx vibedgames deploy ./dist` with `VG_TOKEN` set to the same API key.",
      deployHowTo,
      "Big bytes never ride a tool call: deploy uploads go to URLs on this server, and fork returns a URL to download source from.",
      tasksHowTo,
      ...closing,
    ].join(" "),
    resource: "mcpClaude",
    skillsLeftOut: new Set(claudeWithoutSkills),
    tools: new Set<string>(claudeTools),
  },
  full: {
    instructions: [
      "vibedgames hosts browser games at {slug}.vibedgames.com and gives coding agents the abilities of a game studio.",
      "Every tool is for building, art-directing and shipping a game; for an image, video or audio request unrelated to a game, use another tool rather than these.",
      "Start with `skills` for how to build, art-direct and ship a game; `generate_image`, `generate_video`, `generate_speech`, `generate_music`, `generate_sound`, `generate_3d`, `generate_animate_3d` and `generate_remove_background` make its assets on default models, `generate` runs any other model; `deploy` puts it live.",
      "If you have a shell, the `vg` CLI does all of this in one step per job: `npx vibedgames deploy ./dist` with `VG_TOKEN` set to the same API key. Each tool here is named for its `vg` command, spaces as `_` (`vg generate run` is `generate`).",
      deployHowTo,
      "Big bytes never ride a tool call: uploads go to URLs on this server (generate_upload for a model input), and fork returns a URL to download source from.",
      tasksHowTo,
      ...closing,
    ].join(" "),
    resource: "mcp",
    skillsLeftOut: new Set<string>(),
    tools: new Set<string>(fullTools),
  },
} as const satisfies Record<
  McpProfile,
  {
    instructions: string;
    resource: McpResource;
    skillsLeftOut: ReadonlySet<string>;
    tools: ReadonlySet<string>;
  }
>;

/** What a profile serves: its instructions, the resource its tokens name and its tools by name. */
export const mcpProfile = (profile: McpProfile) => PROFILES[profile];

const servedSkills = new Map<McpProfile, WeakMap<readonly Skill[], readonly Skill[]>>();

/** The bundled skills a profile serves, the same array for the same bundle so `mcp-skills.ts` caches its digests. */
export const skillsFor = (profile: McpProfile, skills: readonly Skill[]) => {
  let byBundle = servedSkills.get(profile);

  if (!byBundle) {
    byBundle = new WeakMap();
    servedSkills.set(profile, byBundle);
  }

  let served = byBundle.get(skills);

  if (!served) {
    const { skillsLeftOut } = PROFILES[profile];
    served = skills.filter(({ name }) => !skillsLeftOut.has(name));
    byBundle.set(skills, served);
  }

  return served;
};
