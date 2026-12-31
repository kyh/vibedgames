import type { Doc } from "#/lib/doc.ts";
import { INSTALL_PROMPT } from "#/lib/install-prompt.ts";
import type { Landing } from "#/lib/landing.ts";
import { landingDoc } from "#/lib/landing.ts";
import { siteConfig } from "#/lib/site-config.ts";

export const MCP_URL = `${siteConfig.url}/mcp`;

const CHATGPT_APP_URL =
  "https://chatgpt.com/plugins/plugin_asdk_app_6b0a884feb348191890b727b308a0789";

const CLAUDE_ADD_CONNECTOR_URL = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Vibedgames&connectorUrl=${encodeURIComponent(MCP_URL)}`;

const INIT_COMMAND = "npx vibedgames init --skills";

const COST =
  "Deploying and hosting are free. Generating art and audio charges credits at each model's price, and hosted jobs such as playtests, checks, asset processing and Blender charge for compute time, starting at $0.01.";

export const installCli: Landing = {
  description:
    "Install the Vibedgames skills and the `vg` CLI into a project, so a coding agent can scaffold, art-direct, add multiplayer to and deploy a game.",
  faq: {
    docHeading: "Questions",
    heading: "Questions,\nanswered.",
    items: [
      {
        answer: [
          "A set of game-studio skills and the `vg` CLI. The skills teach your coding agent how a studio builds a game; the CLI is how it scaffolds, generates art and audio, playtests and deploys.",
        ],
        question: "What does the install add?",
      },
      {
        answer: [
          "Skills land in `.agents/skills/`, which Codex and Cursor read, and are linked into `.claude/skills/` for Claude Code. `--agent <name>` targets another agent; `vg init --help` lists them.",
        ],
        question: "Where do the skills go?",
      },
      {
        answer: [
          "No. Asset tools and checks run on your machine when the tools they need are installed, and fall back to the same hosted runs when they are not.",
        ],
        question: "Do I need ffmpeg, Blender or Python?",
      },
      {
        answer: [
          "init warns and carries on. Use `npx vibedgames <command>`, or `npm install -g vibedgames` once you can.",
        ],
        question: "What if a global npm install needs sudo?",
      },
      { answer: [COST], question: "What does it cost?" },
      {
        answer: [
          "`vg update` updates the CLI and the installed skills. `vg skills` lists them, and `vg <command> --help` is the reference for every command; [the docs](/docs) index all of it.",
        ],
        question: "How do I keep it current?",
      },
    ],
  },
  features: {
    cards: [
      {
        text: "Scaffold a Phaser, three.js or React Three Fiber game, with the playbooks for game feel, level design, balance and onboarding, and finished effects to copy in.",
        title: "Build",
        tools: ["vg new", "vg skills", "vg references"],
      },
      {
        text: "Sprites, tilesets, 3D models, music, sound effects and voice, from the same terminal.",
        title: "Art and audio",
        tools: ["vg generate", "vg asset", "vg blender"],
      },
      {
        text: "Shared, host-authoritative state with a hook and a room name.",
        title: "Multiplayer",
        tools: ["@vibedgames/multiplayer"],
      },
      {
        text: "Live at `{slug}.vibedgames.com`, or packaged for itch.io, the App Store and Google Play.",
        title: "Ship",
        tools: ["vg deploy", "vg distribute"],
      },
    ],
    docHeading: "What your agent gets",
    heading: "Everything a studio does,\none install away.",
  },
  lead: "Paste the install prompt into Claude Code, Codex or Cursor and the agent installs everything itself, or run one command in the game's folder.",
  path: "/install/cli",
  prompts: {
    cards: [
      { label: "Build", prompt: "Build me a bomberman game with four-player online multiplayer" },
      { label: "Art", prompt: "Generate pixel-art sprites for the player and three enemies" },
      { label: "Audio", prompt: "Make a short chiptune loop for the title screen" },
      { label: "Mobile", prompt: "Add touch controls so it plays on a phone" },
      { label: "Playtest", prompt: "Playtest my game and tell me what breaks" },
      { label: "Ship", prompt: "Deploy this game" },
    ],
    docHeading: "Prompts to try",
    heading: "Ask for a game.\nCopy a prompt to try it.",
  },
  setup: {
    docHeading: "Install",
    heading: "Set up in a minute.\nYour agent does the rest.",
    options: [
      {
        code: { file: "Prompt", text: INSTALL_PROMPT },
        id: "agent",
        name: "Ask your agent",
        steps: [
          "Copy the prompt into Claude Code, Codex or Cursor.",
          "The agent reads the install guide and runs the install in your game's folder.",
          "On the first deploy it signs you in with `vg login`, which opens a device-code page in your browser.",
        ],
      },
      {
        code: { file: "Terminal", lang: "sh", text: INIT_COMMAND },
        id: "terminal",
        name: "Run it yourself",
        steps: [
          "Run the command in the game's folder.",
          "The skills land where your agent reads them, and `vg` goes on your PATH.",
          "Signing in waits for the first deploy: the `deploy` skill runs `vg login`.",
        ],
      },
    ],
  },
  title: "Install the Vibedgames CLI and skills",
  trust: {
    cards: [
      {
        text: "Tools run on your machine when they can, and in the cloud when they can't.",
        title: "Local first",
      },
      {
        text: "No ffmpeg, Blender, Python or browser to set up first.",
        title: "Nothing else to install",
      },
      {
        text: "Every command has `--json` output and errors that say what to do next.",
        title: "Built for agents",
      },
      { text: "`vg update` brings the CLI and the skills up to date.", title: "Stays current" },
    ],
    docHeading: "How it runs",
    heading: "Runs on your machine.\nFalls back to the cloud.",
  },
};

export const installCliDoc: Doc = landingDoc(installCli);

export const installMcp: Landing = {
  description: `Connect ChatGPT, Codex, Claude, Cursor or any MCP client to Vibedgames at ${MCP_URL}: make game art and audio, process it into game-ready assets, playtest and deploy games, and read the game-studio skills, with no shell needed.`,
  faq: {
    docHeading: "Questions",
    heading: "Questions,\nanswered.",
    items: [
      {
        answer: [
          `A remote MCP server at \`${MCP_URL}\` that gives your agent a game studio: the skills, game art and audio, asset processing, Blender, playtests and deploys. It speaks Streamable HTTP, so there is nothing to install.`,
        ],
        question: "What is the Vibedgames MCP server?",
      },
      {
        answer: [
          "ChatGPT, Claude on the web, desktop and mobile, Claude Code, Codex, Cursor, VS Code, Windsurf, and any client that adds a remote server by URL.",
        ],
        question: "Which clients work with it?",
      },
      {
        answer: [
          "Connecting, listing tools and reading the skills need no account. A tool that acts for you asks you to sign in first, and the token it gets works on `/mcp` alone.",
        ],
        question: "Do I need an account?",
      },
      {
        answer: [
          "Send an API key from [Settings](/settings) as `Authorization: Bearer vg_…` instead.",
        ],
        question: "What if my client can't sign in with OAuth?",
      },
      {
        answer: [
          COST,
          "Use `generate_pricing` to check a model’s price and `credits` to see your balance.",
        ],
        question: "What does it cost?",
      },
      {
        answer: [
          "The MCP server runs every tool on Vibedgames' servers. Agents with a shell can use the [vg CLI](/install/cli) instead: asset tools and checks run on your machine when the tools they need are installed, and fall back to the same hosted runs when they are not.",
        ],
        question: "Can it work on my local files?",
      },
    ],
  },
  features: {
    cards: [
      {
        text: "The game-studio playbooks, starting with `game-playbook`. Clients with MCP's skills extension load them directly.",
        title: "Skills",
        tools: ["skills"],
      },
      {
        text: "Prefabs, which are finished code such as effects, to copy into a three.js or Phaser game, rigged 3D models to load, and captures of games to study. [Browse them](/references).",
        title: "References",
        tools: ["references_search", "references_get"],
      },
      {
        text: "Sprites, 3D models, music, sound effects and voice on default models.",
        title: "Game art and audio",
        tools: [
          "generate_image",
          "generate_video",
          "generate_3d",
          "generate_music",
          "generate_sound",
          "generate_speech",
          "generate_remove_background",
        ],
      },
      {
        text: "Cut a pose board or a video into frames, check and pack them, and keep sizes and manifests in line.",
        title: "Sprites and sheets",
        tools: [
          "asset_video_to_sheet",
          "asset_process_sheet",
          "asset_recover_component_frames",
          "asset_normalize_canvas",
          "asset_pack_spritesheet",
          "asset_check_spritesheet",
          "asset_sheet_probe",
          "asset_sprite_prompt",
          "asset_sprite_presets",
          "asset_sprite_baseline",
          "asset_size_contract",
          "asset_sizes",
          "asset_manifest_check",
          "asset_manifest_export_json",
        ],
      },
      {
        text: "Snap pixel art to its grid, key out backgrounds, scale, and compare a capture with its reference.",
        title: "Pixel art and images",
        tools: [
          "asset_pixel_snapper",
          "asset_pixel_snapper_sheet",
          "asset_chroma_clean",
          "asset_scale_image",
          "asset_aseprite_inspect",
          "asset_compare_reference",
          "asset_align_framing",
        ],
      },
      {
        text: "Inspect, slim and render 3D models, and strip a three.js factory down.",
        title: "3D models",
        tools: [
          "asset_inspect",
          "asset_optimize",
          "asset_texture_compress",
          "asset_render_model",
          "asset_normalize_factory",
        ],
      },
      {
        text: "Level sound, preview frames, probe video and render a trailer.",
        title: "Video and audio",
        tools: [
          "asset_audio_master",
          "asset_frames_to_video",
          "asset_build_sequence_gif",
          "asset_video_probe",
          "asset_trailer_render",
        ],
      },
      {
        text: "A private cloud scene to build, preview and export, with Poly Haven to import from.",
        title: "Blender",
        tools: [
          "blender_session",
          "blender_execute_code",
          "blender_search_assets",
          "blender_import_asset",
          "blender_get_scene_info",
          "blender_look",
          "blender_bake",
          "blender_low_poly",
          "blender_repaint",
          "blender_rig",
          "blender_add_animations",
          "blender_render",
          "blender_export",
        ],
      },
      {
        text: "A model plays the built game and reports, or a check runs a blank-canvas or scripted-input test with a screenshot.",
        title: "Playtest",
        tools: ["playtest_run", "check"],
      },
      {
        text: "Put a build live at `{slug}.vibedgames.com`, rename it or choose who can remix it, browse the site's games as a gallery, and read a game's source or fork it into your own.",
        title: "Deploy, browse and remix",
        tools: [
          "deploy",
          "games_list",
          "games_update",
          "games_delete",
          "games_browse",
          "games_source",
          "fork",
        ],
      },
      {
        text: "Upload a file or a built game, follow a job until it finishes, check who you are and what you have left, and report a bug in Vibedgames.",
        title: "Files, jobs and account",
        tools: [
          "generate_upload",
          "job_status",
          "whoami",
          "credits",
          "generate_pricing",
          "report_issue",
        ],
      },
    ],
    docHeading: "What your agent gets",
    heading: "What your agent can do\nonce it's connected.",
    intro:
      "Every tool works on the game you are building. Each one matches a `vg` command, with underscores for spaces and hyphens (`generate_image` is `vg generate image`), so the same steps work from the [CLI](/install/cli).",
  },
  lead: "Pick your client below. Nothing to install: the server speaks Streamable HTTP, and the skills come with it. Already connected? Ask your agent to show you games made with Vibedgames.",
  path: "/install/mcp",
  prompts: {
    cards: [
      { label: "Browse", prompt: "Show me some games built on Vibedgames" },
      { label: "Plan", prompt: "Use the game-playbook skill to plan a one-button arcade game" },
      { label: "Art", prompt: "Make a pixel-art knight sprite sheet for my platformer" },
      { label: "Audio", prompt: "Make a short chiptune loop for the title screen" },
      { label: "Playtest", prompt: "Playtest my build and tell me what breaks" },
      { label: "Ship", prompt: "Deploy the game in ./dist" },
    ],
    docHeading: "Prompts to try",
    heading: "Ask for a game.\nCopy a prompt to try it.",
  },
  setup: {
    docHeading: "Install",
    heading: "Set up in a minute.\nNo API key to copy.",
    options: [
      {
        action: { href: CHATGPT_APP_URL, label: "Open in ChatGPT" },
        code: { file: "Chat", text: "@vibedgames show me some games built on Vibedgames" },
        id: "chatgpt",
        name: "ChatGPT",
        steps: [
          `Open the [Vibedgames app](${CHATGPT_APP_URL}) and click **Connect** (or **Install plugin**).`,
          "Sign in to Vibedgames.",
          "In a chat, type `@vibedgames` or pick it from **+**. The same listing brings the skills to Codex.",
        ],
      },
      {
        action: { href: CLAUDE_ADD_CONNECTOR_URL, label: "Add to Claude" },
        code: { file: "Server URL", text: MCP_URL },
        id: "claude",
        name: "Claude",
        note: "On Team and Enterprise plans an Owner adds it under **Organization settings → Connectors** and each member connects; the Free plan allows one custom connector.",
        steps: [
          `Until the directory listing is live, open [Customize → Connectors → Add custom connector](${CLAUDE_ADD_CONNECTOR_URL}) on claude.ai, Desktop or mobile.`,
          "Name it `Vibedgames` with the server URL, click **Continue**, keep the detected sign-in settings and click **Add**.",
          "Click **Connect**, approve Vibedgames, and turn it on in a chat under **+** → **Connectors**.",
        ],
      },
      {
        code: {
          file: "Terminal",
          lang: "sh",
          text: `claude mcp add --transport http vibedgames ${MCP_URL}`,
        },
        id: "claude-code",
        name: "Claude Code",
        steps: [
          "Run the command once.",
          "When a tool asks for your account, sign in from Claude Code's `/mcp` menu.",
        ],
      },
      {
        code: {
          file: "Terminal",
          lang: "sh",
          text: `codex mcp add vibedgames --url ${MCP_URL}\ncodex mcp login vibedgames`,
        },
        id: "codex",
        name: "Codex CLI",
        steps: ["Add the server.", "Sign in, and approve Vibedgames in your browser."],
      },
      {
        code: {
          file: "mcp.json",
          lang: "json",
          text: JSON.stringify({ mcpServers: { vibedgames: { url: MCP_URL } } }, null, 2),
        },
        id: "other",
        name: "Cursor, VS Code and others",
        steps: [
          "Add a remote server to the client's MCP config. In VS Code, run **MCP: Add Server** and choose **HTTP**.",
          "The shape varies a little by client; the URL is the part that matters.",
          "Approve Vibedgames in your browser when a tool asks you to sign in.",
        ],
      },
    ],
  },
  title: "Connect Vibedgames over MCP",
  trust: {
    cards: [
      {
        text: "Every tool runs on Vibedgames' servers, so a chat app can build a game.",
        title: "No shell needed",
      },
      {
        text: "Connecting and reading the skills need no account; a tool that acts for you asks first.",
        title: "Sign in when it matters",
      },
      {
        text: "Deploying and hosting cost nothing. Hosted jobs start at $0.01.",
        title: "Free to ship",
      },
      {
        text: "See and disconnect connected apps in [Settings](/settings#connected-apps).",
        title: "Revoke anytime",
      },
    ],
    docHeading: "Accounts and cost",
    heading: "Sign in when it acts.\nRevoke it anytime.",
  },
};

export const installMcpDoc: Doc = landingDoc(installMcp);

/** The HTML `/install` page. Agents that ask for anything but HTML get `lib/install.md` instead. */
export const installIndexDoc: Doc = {
  description: installCli.description,
  lead: [
    {
      kind: "p",
      text: "Run this in the game's folder, or let your agent run it. The [install guide](/install/cli) covers what it sets up and what to do when a global npm install is not permitted.",
    },
    { code: INIT_COMMAND, kind: "code", lang: "sh" },
  ],
  path: "/install",
  sections: [],
  title: "Install Vibedgames",
};
