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
  description: `Connect ChatGPT, Codex, Claude, Cursor or any MCP client to Vibedgames at ${MCP_URL}: make and process game assets, playtest and deploy games, and read the game-studio skills, with no shell needed.`,
  lead: [
    {
      kind: "p",
      text: "Choose your client below. If Vibedgames is already connected, ask your agent to show you games made with Vibedgames. No CLI or separate skills download is required.",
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
          text: "**Cursor, VS Code, Windsurf and other clients.** Add a remote server to the client's MCP config. The shape varies a little by client; the URL is the part that matters.",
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
          items: [
            "**Assets** — `generate_image`, `generate_video`, `generate_3d`, `generate_music`, `generate_sound`, `generate_speech` and the rest, on default models.",
            "**Asset processing** — `asset_video_to_sheet`, `blender_add_animations`, `asset_optimize`, `asset_audio_master` and the rest turn generated media into game-ready sprites, models and sound on Vibedgames' servers; `asset_process_sheet`, `asset_pack_spritesheet`, `asset_pixel_snapper` and the other `asset_<tool>` tools cut, key and pack sprites.",
            "**Playtest** — `playtest_run` has a model play the built game and report; `check` runs a blank-canvas or scripted-input check with a screenshot.",
            "**Deploy** — `deploy` puts a built game live at `{slug}.vibedgames.com`; `games_list`, `games_delete` and `fork` manage what is there.",
            "**Skills** — `skills` serves game-studio playbooks, and clients with MCP's skills extension load them directly.",
            "**Browse** — `games_browse` lists the games on the site. Claude and ChatGPT show it as a gallery to play from.",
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
            "Generate a pixel-art knight sprite sheet for my platformer",
            "Make a short chiptune loop for the title screen",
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
          text: "Deploying and hosting are free. Use `generate_pricing` to check a model’s price and `credits` to see your balance. Hosted container jobs such as playtests and checks charge for compute time, starting at $0.01.",
        },
      ],
      heading: "Accounts and cost",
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
