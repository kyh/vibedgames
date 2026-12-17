import type { Doc } from "#/lib/doc.ts";
import { INSTALL_PROMPT } from "#/lib/install-prompt.ts";
import { siteConfig } from "#/lib/site-config.ts";

const MCP_URL = `${siteConfig.url}/mcp`;

const CLAUDE_ADD_CONNECTOR_URL = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Vibedgames&connectorUrl=${encodeURIComponent(MCP_URL)}`;

export const installCliDoc: Doc = {
  description:
    "Use the Vibedgames plugin or MCP for hosted tools and skills. The optional CLI handles work on local files.",
  lead: [
    {
      kind: "p",
      text: "[Connect your agent](/install/mcp) to generate assets, playtest a build or deploy. You can start without installing anything in your game folder.",
    },
  ],
  path: "/install/cli",
  sections: [
    {
      heading: "Working in a terminal",
      blocks: [
        {
          kind: "p",
          text: "For scaffolding, local browser controls or packaging, use an existing `vg` command or run `npx vibedgames <command>`. See the [CLI reference](https://github.com/kyh/vibedgames/blob/main/apps/cli/README.md) for local setup and offline skills.",
        },
      ],
    },
  ],
  title: "Local tools for Vibedgames",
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
          text: `**ChatGPT and Codex.** Open the [Vibedgames app](${siteConfig.plugin}), click **Connect** (or **Install plugin**) and sign in to Vibedgames. In a chat, type \`@vibedgames\` or pick it from **+**. The same listing brings the skills to Codex.`,
        },
        {
          kind: "p",
          text: `**Claude (claude.ai, Desktop and mobile).** Add Vibedgames as a custom connector. Open [Customize → Connectors → Add custom connector](${CLAUDE_ADD_CONNECTOR_URL}), name it \`Vibedgames\` with the URL below, click **Continue**, keep the detected sign-in settings and click **Add**, then **Connect** and approve Vibedgames. Turn it on in a chat under **+** → **Connectors**. On Team and Enterprise plans an Owner adds it under **Organization settings → Connectors** and each member connects; the Free plan allows one custom connector.`,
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
          text: "The MCP server runs every tool on Vibedgames' servers. Agents with a shell can also use the optional [vg CLI](/install/cli): asset tools and checks run on your machine when the tools they need are installed, and fall back to the same hosted runs when they are not.",
        },
      ],
      heading: "Working on local files",
    },
  ],
  title: "Connect the Vibedgames plugin or MCP server",
};

/** The HTML `/install` page. Agents that ask for anything but HTML get `lib/install.md` instead. */
export const installIndexDoc: Doc = {
  description: "Connect Vibedgames to your agent to build, playtest and publish browser games.",
  lead: [
    {
      kind: "ul",
      items: [
        `[ChatGPT and Codex](${siteConfig.plugin}) — open the Vibedgames plugin and choose **Connect** or **Install plugin**.`,
        "[Claude, Claude Code, Cursor and other MCP clients](/install/mcp) — follow the steps for your client or add the server URL below.",
      ],
    },
    { code: MCP_URL, kind: "code" },
    { kind: "p", text: "Already connected? Paste this into your agent." },
    { code: INSTALL_PROMPT, kind: "code" },
  ],
  path: "/install",
  sections: [],
  title: "Connect Vibedgames",
};
