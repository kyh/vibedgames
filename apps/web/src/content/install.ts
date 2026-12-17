import type { Doc } from "#/lib/doc.ts";
import { INSTALL_PROMPT } from "#/lib/install-prompt.ts";
import { siteConfig } from "#/lib/site-config.ts";

const MCP_URL = `${siteConfig.url}/mcp`;

const CHATGPT_APP_URL =
  "https://chatgpt.com/plugins/plugin_asdk_app_6b0a884feb348191890b727b308a0789";

const CLAUDE_ADD_CONNECTOR_URL = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Vibedgames&connectorUrl=${encodeURIComponent(MCP_URL)}`;

export const installCliDoc: Doc = {
  description:
    "Install the Vibedgames skills and the `vg` CLI into a project, so a coding agent can scaffold, art-direct, add multiplayer to and deploy a browser game.",
  lead: [
    {
      kind: "p",
      text: "Paste this into Claude Code, Codex or Cursor and the agent installs everything itself:",
    },
    { code: INSTALL_PROMPT, kind: "code" },
  ],
  path: "/install/cli",
  sections: [
    {
      blocks: [
        { kind: "p", text: "Or run it yourself, in the game's folder:" },
        { code: "npx vibedgames init --skills", kind: "code", lang: "sh" },
        {
          items: [
            "**Skills** land in `.agents/skills/`, which Codex and Cursor read, and are linked into `.claude/skills/` for Claude Code. `--agent <name>` targets another agent; `vg init --help` lists them.",
            "**The `vg` CLI** is installed globally, so `vg deploy`, `vg generate` and the rest are on PATH. Where a global npm install needs sudo, init warns and carries on: use `npx vibedgames <command>`, or `npm install -g vibedgames`.",
            "**Signing in** waits for the first deploy: the `deploy` skill runs `vg login`, which opens a device-code page in the browser.",
          ],
          kind: "ul",
        },
      ],
      heading: "Install",
    },
    {
      blocks: [
        {
          items: [
            "**Build** — scaffold a Phaser, three.js or React Three Fiber game with `vg new`, and the playbooks for game feel, level design, balance and onboarding.",
            "**Art and audio** — `vg generate` makes sprites, tilesets, 3D models, music, sound effects and voice from the same terminal.",
            "**Multiplayer** — `@vibedgames/multiplayer` adds shared, host-authoritative state with a hook and a room name.",
            "**Ship** — `vg deploy` puts the build live at `{slug}.vibedgames.com`, and `vg distribute` packages it for itch.io, the App Store and Google Play.",
          ],
          kind: "ul",
        },
      ],
      heading: "What your agent gets",
    },
    {
      blocks: [
        {
          items: [
            "Build me a bomberman game with four-player online multiplayer",
            "Generate pixel-art sprites for the player and three enemies",
            "Add touch controls so it plays on a phone",
            "Deploy this game",
          ],
          kind: "ul",
        },
      ],
      heading: "Prompts to try",
    },
    {
      blocks: [
        {
          kind: "p",
          text: "`vg update` updates the CLI and the installed skills. `vg skills` lists them, and `vg <command> --help` is the reference for every command; [the docs](/docs) index all of it.",
        },
      ],
      heading: "Keep it current",
    },
  ],
  title: "Install the Vibedgames CLI and skills",
};

export const installMcpDoc: Doc = {
  description: `Connect ChatGPT, Codex, Claude, Cursor or any MCP client to Vibedgames at ${MCP_URL}: make game art and audio, process it into game-ready assets, playtest and deploy games, and read the game-studio skills, with no shell needed.`,
  lead: [
    {
      kind: "p",
      text: "Pick your client below. Nothing to install: the server speaks Streamable HTTP, and the skills come with it. Already connected? Ask your agent to show you games made with Vibedgames.",
    },
  ],
  path: "/install/mcp",
  sections: [
    {
      blocks: [
        {
          kind: "p",
          text: `**ChatGPT.** Open the [Vibedgames app](${CHATGPT_APP_URL}), click **Connect** (or **Install plugin**) and sign in to Vibedgames. In a chat, type \`@vibedgames\` or pick it from **+**. The same listing brings the skills to Codex.`,
        },
        {
          kind: "p",
          text: `**Claude (claude.ai, Desktop and mobile).** Until the directory listing is live, add it as a custom connector: open [Customize → Connectors → Add custom connector](${CLAUDE_ADD_CONNECTOR_URL}), name it \`Vibedgames\` with the URL below, click **Continue**, keep the detected sign-in settings and click **Add**, then **Connect** and approve Vibedgames. Turn it on in a chat under **+** → **Connectors**. On Team and Enterprise plans an Owner adds it under **Organization settings → Connectors** and each member connects; the Free plan allows one custom connector.`,
        },
        { code: MCP_URL, kind: "code" },
        {
          kind: "p",
          text: "**Claude Code.** Run this once, then sign in from Claude Code's `/mcp` menu when a tool asks for your account:",
        },
        {
          code: `claude mcp add --transport http vibedgames ${MCP_URL}`,
          kind: "code",
          lang: "sh",
        },
        {
          kind: "p",
          text: "**Codex CLI.** Add the server, then sign in:",
        },
        {
          code: `codex mcp add vibedgames --url ${MCP_URL}\ncodex mcp login vibedgames`,
          kind: "code",
          lang: "sh",
        },
        {
          kind: "p",
          text: "**Cursor, VS Code, Windsurf and other clients.** Add a remote server to the client's MCP config. In VS Code, run **MCP: Add Server** and choose **HTTP**. The shape varies a little by client; the URL is the part that matters.",
        },
        {
          code: JSON.stringify({ mcpServers: { vibedgames: { url: MCP_URL } } }, null, 2),
          kind: "code",
          lang: "json",
        },
        {
          kind: "p",
          text: "A client that can't sign in with OAuth sends an API key from [Settings](/settings) as `Authorization: Bearer vg_…` instead.",
        },
      ],
      heading: "Install",
    },
    {
      blocks: [
        {
          kind: "p",
          text: "Every tool works on the game you are building. Each one matches a `vg` command, with underscores for spaces and hyphens (`generate_image` is `vg generate image`), so the same steps work from the [CLI](/install/cli).",
        },
        {
          items: [
            "**Skills** — `skills` serves the game-studio playbooks, starting with `game-playbook`. Clients with MCP's skills extension load them directly.",
            "**Game art and audio** — `generate_image`, `generate_video`, `generate_3d`, `generate_animate_3d`, `generate_music`, `generate_sound`, `generate_speech` and `generate_remove_background` make sprites, models, music, sound effects and voice on default models.",
            "**Asset processing** — the `asset_<tool>` tools turn generated media into game-ready files: `asset_video_to_sheet`, `asset_process_sheet` and `asset_pack_spritesheet` cut and pack sprites, `asset_pixel_snapper` cleans pixel art, `asset_optimize` and `asset_texture_compress` slim 3D models, and `asset_audio_master` levels sound.",
            "**Blender** — `blender_session` opens a private cloud scene. `blender_execute_code`, `blender_import_asset` (with `blender_search_assets` for Poly Haven), `blender_look`, `blender_bake`, `blender_add_animations`, `blender_render` and `blender_export` build, preview and export it.",
            "**Playtest** — `playtest_run` has a model play the built game and report; `check` runs a blank-canvas or scripted-input check with a screenshot.",
            "**Deploy** — `deploy` puts a built game live at `{slug}.vibedgames.com`; `games_list`, `games_delete` and `fork` manage what is there.",
            "**Browse** — `games_browse` lists the games on the site. Claude and ChatGPT show it as a gallery to play from.",
            "**Files and jobs** — `generate_upload` takes a file or built game archive; `job_status` follows a generation, Blender, asset or playtest job until it finishes.",
            "**Account** — `whoami`, `credits` and `generate_pricing`.",
          ],
          kind: "ul",
        },
      ],
      heading: "What your agent gets",
    },
    {
      blocks: [
        {
          items: [
            "Show me some games built on Vibedgames",
            "Use the game-playbook skill to plan a one-button arcade game",
            "Make a pixel-art knight sprite sheet for my platformer",
            "Make a short chiptune loop for the title screen",
            "Playtest my build and tell me what breaks",
            "Deploy the game in ./dist",
          ],
          kind: "ul",
        },
      ],
      heading: "Prompts to try",
    },
    {
      blocks: [
        {
          kind: "p",
          text: "Connecting, listing tools and reading the skills need no account. A tool that acts for you asks you to sign in first, and the token it gets works on `/mcp` alone. You can see and disconnect connected apps in [Settings](/settings#connected-apps).",
        },
        {
          kind: "p",
          text: "Deploying and hosting are free. Use `generate_pricing` to check a model’s price and `credits` to see your balance. Hosted jobs such as playtests, checks, asset processing and Blender charge for compute time, starting at $0.01.",
        },
      ],
      heading: "Accounts and cost",
    },
    {
      blocks: [
        {
          kind: "p",
          text: "The MCP server runs every tool on Vibedgames' servers. Agents with a shell can use the [vg CLI](/install/cli) instead: asset tools and checks run on your machine when the tools they need are installed, and fall back to the same hosted runs when they are not.",
        },
      ],
      heading: "Working on local files",
    },
  ],
  title: "Connect Vibedgames over MCP",
};

/** The HTML `/install` page. Agents that ask for anything but HTML get `lib/install.md` instead. */
export const installIndexDoc: Doc = {
  description: installCliDoc.description,
  lead: [
    {
      kind: "p",
      text: "Run this in the game's folder, or let your agent run it. The [install guide](/install/cli) covers what it sets up and what to do when a global npm install is not permitted.",
    },
    { code: "npx vibedgames init --skills", kind: "code", lang: "sh" },
  ],
  path: "/install",
  sections: [],
  title: "Install Vibedgames",
};
