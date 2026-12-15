import type { Doc } from "#/lib/doc.ts";
import { siteConfig } from "#/lib/site-config.ts";

export const aboutDoc: Doc = {
  description:
    "Vibedgames is an agent-native platform for building, hosting and shipping browser games — the plugins, skills and infrastructure a coding agent needs to work like a game studio.",
  lead: [
    {
      kind: "p",
      text: "[Connect the Vibedgames plugin or MCP server](/install/mcp) to your agent and describe your game. Your agent can help you pick an engine, make the artwork and audio, test the first level and publish a playable link.",
    },
  ],
  path: "/about",
  sections: [
    {
      blocks: [
        {
          items: [
            "**Hosting** — the `deploy` tool publishes a game and serves it at `{slug}.vibedgames.com` on Cloudflare's edge, backed by R2 object storage. Deploys and hosting are free.",
            "**Multiplayer** — `@vibedgames/multiplayer` gives a game shared, host-authoritative state over WebSockets, backed by Cloudflare Durable Objects. Adding it is a hook and a room name.",
            "**Asset generation** — create sprites, animation, 3D models, music and sound effects through the connected tools.",
            "**Skills** — the game-design, engine, art-pipeline and shipping playbooks an agent loads to do the work well, available through the plugin or MCP and published at [/.well-known/agent-skills/index.json](/.well-known/agent-skills/index.json).",
            "**Touch controls** — `@vibedgames/gamepad` adds an on-screen joystick and buttons so a desktop-built game is playable on a phone.",
          ],
          kind: "ul",
        },
      ],
      heading: "What the platform provides",
    },
    {
      blocks: [
        {
          kind: "p",
          text: "The web app is a TanStack Start (React 19, Vite SSR) application running on Cloudflare Workers, with oRPC and Drizzle over a Cloudflare D1 database, better-auth for identity, PartyServer on Durable Objects for multiplayer, and R2 for deployed game bundles. Deployed games are treated as untrusted code: they run on their own subdomain, and session cookies are host-only on the web app's own host so a game can never read them.",
        },
        {
          kind: "p",
          text: `The whole stack — web app, CLI, multiplayer package, example games and agent skills — is open source under the MIT license at [${siteConfig.repository}](${siteConfig.repository}).`,
        },
      ],
      heading: "How it is built",
    },
    {
      blocks: [
        {
          kind: "p",
          text: `Vibedgames is built and maintained by ${siteConfig.author.name} and the open-source contributors to the repository. Questions, bug reports and feature requests are handled in public on GitHub — see [Contact](/contact).`,
        },
      ],
      heading: "Who runs it",
    },
    {
      blocks: [
        {
          items: [
            "[Developer docs](/docs) — MCP tools, the packages, the machine-readable endpoints.",
            "[Install guide](/install) — plugin and MCP setup.",
            "[llms.txt](/llms.txt) — when an agent should reach for Vibedgames, and how to call it.",
            "[Discover](/discover) — games already shipped on the platform.",
          ],
          kind: "ul",
        },
      ],
      heading: "Where to go next",
    },
  ],
  title: "About Vibedgames",
};
