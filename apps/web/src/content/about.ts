import { platformPoints } from "#/content/platform-points.ts";
import type { Doc } from "#/lib/doc.ts";
import { siteConfig } from "#/lib/site-config.ts";

export const aboutDoc: Doc = {
  description:
    "Vibedgames helps AI agents build AAA-quality games. You describe the game, and your agent does the work.",
  lead: [platformPoints],
  path: "/about",
  sections: [
    {
      blocks: [
        {
          items: [
            {
              title: "Skills",
              text: "Playbooks for game design, engines, art and shipping.",
            },
            {
              title: "References",
              href: "/references",
              text: "Effects and 3D models to copy in, and captures of games to study.",
            },
            {
              title: "Asset generation",
              text: "Over a thousand AI models for images, video, audio and 3D, with `vg generate`.",
            },
            {
              title: "Playtesting",
              text: "`vg playtest` drives a real browser, or has a model play and report what went wrong.",
            },
            {
              title: "Animation checks",
              text: "`vg animation` catches sliding feet, snapping joints and broken loops.",
            },
            {
              title: "Multiplayer",
              text: "Shared state with a hook and a room name, from `@vibedgames/multiplayer`.",
            },
            {
              title: "Touch controls",
              text: "An on-screen joystick and buttons for phones, from `@vibedgames/gamepad`.",
            },
            {
              title: "Hosting",
              text: "`vg deploy` puts a game on its own address. Deploys and hosting are free.",
            },
          ],
          kind: "cards",
        },
      ],
      heading: "What the platform provides",
    },
    {
      blocks: [
        {
          kind: "p",
          text: "The platform is built for an agent, not for a dashboard. Every command speaks `--json`, exits with deterministic codes, and returns errors that describe their own fix. “Now open this URL and click confirm” is friction a person would shrug off, and it stops an agent cold.",
        },
        {
          kind: "p",
          text: "The web app is a TanStack Start (React 19, Vite SSR) application running on Cloudflare Workers, with oRPC and Drizzle over a Cloudflare D1 database, better-auth for identity, PartyServer on Durable Objects for multiplayer, and R2 for deployed game bundles. Deployed games are treated as untrusted code: they run on their own subdomain, and session cookies are host-only on the web app's own host so a game can never read them.",
        },
        {
          kind: "p",
          text: `The whole stack — web app, CLI, multiplayer package, example games and agent skills — is open source under the MIT license.`,
        },
      ],
      action: { label: "See the source", href: siteConfig.repository },
      heading: "How it is built",
    },
    {
      blocks: [
        {
          kind: "p",
          text: `Vibedgames is built and maintained by ${siteConfig.author.name} and the open-source contributors to the repository. Questions, bug reports and feature requests are handled in public on GitHub.`,
        },
      ],
      action: { label: "Contact us", href: "/contact" },
      heading: "Who runs it",
    },
    {
      blocks: [
        {
          items: [
            {
              title: "Developer docs",
              text: "The CLI, the packages, the machine-readable endpoints.",
              href: "/docs",
            },
            {
              title: "Install guide",
              text: "The one command that installs the skills and the CLI.",
              href: "/install",
            },
            {
              title: "llms.txt",
              text: "When an agent should reach for Vibedgames, and how to call it.",
              href: "/llms.txt",
            },
            {
              title: "Discover",
              text: "Games already shipped on the platform.",
              href: "/discover",
            },
          ],
          kind: "cards",
        },
      ],
      heading: "Where to go next",
    },
  ],
  title: "About Vibedgames",
};
