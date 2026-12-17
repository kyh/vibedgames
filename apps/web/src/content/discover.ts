import type { Doc } from "#/lib/doc.ts";
import { featuredGames, gameUrl } from "#/components/game/data.ts";
import { siteConfig } from "#/lib/site-config.ts";

export const discoverDoc: Doc = {
  description: `Browser games built and shipped on ${siteConfig.name}, each playable in one click at its own subdomain.`,
  lead: [
    {
      kind: "p",
      text: "Every game below was built by a coding agent and deployed with a single command. They run in the browser with nothing to install, and each lives at its own `{slug}.vibedgames.com` subdomain.",
    },
  ],
  path: "/discover",
  sections: [
    {
      blocks: [
        {
          items: featuredGames.map(
            (game) => `[${game.name}](${gameUrl(game.slug)}) — play at ${game.slug}.vibedgames.com`,
          ),
          kind: "ul",
        },
      ],
      heading: "Games",
    },
    {
      blocks: [
        {
          kind: "p",
          text: "Point your coding agent at [/build](/build) for the install prompt, or read [/docs](/docs) for the CLI and API surface. Deploys and hosting are free.",
        },
      ],
      heading: "Ship your own",
    },
  ],
  title: `Discover games on ${siteConfig.name}`,
};
