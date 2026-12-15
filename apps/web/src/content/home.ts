import type { Doc } from "#/lib/doc.ts";
import { featuredGames, gameUrl } from "#/components/game/data.ts";
import { siteConfig } from "#/lib/site-config.ts";

/**
 * The text representation of `/`.
 *
 * `/` is a full-bleed game canvas — with JavaScript off it is an empty
 * document, and with JavaScript on it announces nothing to a screen reader.
 * This doc is what fills that gap: rendered into the SSR HTML by
 * `components/site/site-summary`, and served verbatim as markdown to a client
 * that negotiates `Accept: text/markdown`.
 */
export const homeDoc: Doc = {
  description: siteConfig.summary,
  lead: [
    {
      kind: "p",
      text: "Connect the [Vibedgames plugin or MCP server](/install/mcp) and describe your game. Your agent can generate sprites, music and sound effects, test the game and publish it. Hosting and multiplayer are free. Asset generation and hosted processing use credits.",
    },
    {
      kind: "p",
      text: "This page embeds one of the games already shipped on the platform. Use the game switcher to change which one, Discover to browse them all, and Build to copy a starter prompt.",
    },
    {
      kind: "p",
      text: "Building on it: the [developer docs](/docs) cover MCP tools and the HTTP API, which is described by an [OpenAPI document](/openapi.json).",
    },
  ],
  path: "/",
  sections: [
    {
      blocks: [
        {
          kind: "p",
          text: "[Connect ChatGPT, Codex, Claude or another agent](/install/mcp). Ask it to use the game-playbook skill to design a first playable level.",
        },
        {
          kind: "p",
          text: "Try asking the agent to show you examples with `games_browse`, then describe the controls and art style you want.",
        },
      ],
      heading: "Get started",
    },
    {
      blocks: [
        {
          items: featuredGames.map((game) => `[${game.name}](${gameUrl(game.slug)})`),
          kind: "ul",
        },
      ],
      heading: `Games on ${siteConfig.name}`,
    },
    {
      blocks: [
        {
          items: [
            "[Discover](/discover) — every game shipped on the platform.",
            "[Build](/build) — the prompt that sets up your agent.",
            "[Developer docs](/docs) — MCP tools, the API, the packages, the endpoints.",
            "[About](/about) — what Vibedgames is and how it is built.",
            "[Contact](/contact) — support, security and press channels.",
            "[Privacy](/privacy) — what is stored and how to have it deleted.",
          ],
          kind: "ul",
        },
      ],
      heading: "Elsewhere on this site",
    },
  ],
  title: siteConfig.name,
};
