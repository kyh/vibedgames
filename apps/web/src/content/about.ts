import type { Doc } from "#/lib/doc.ts";
import { siteConfig } from "#/lib/site-config.ts";

export const aboutDoc: Doc = {
  description:
    "Vibedgames helps AI agents build AAA-quality games, with the skills and tools a coding agent needs to work like a game studio.",
  lead: [
    {
      kind: "p",
      text: "Vibedgames seeds a coding agent with the abilities of a full game studio. A person describes the game they want; their agent installs the `vg` CLI and the bundled skills, scaffolds the project, generates the art and audio, wires up real-time multiplayer, and ships the result to a public URL. There is no engine to learn, no server to rent, and no art pipeline to assemble.",
    },
    {
      kind: "p",
      text: "The goal is AAA quality, and code alone does not get an agent there. It needs the terms a studio uses, so that it knows what to aim for: that is what the skills teach. It needs [references](/references), prefabs, 3D models and captures of games, because an example beats a description. And it needs tools for everything that is not code: art, audio, 3D models, and a way to play the result and see what is wrong. The [games on Discover](/discover) show what comes out.",
    },
  ],
  path: "/about",
  sections: [
    {
      blocks: [
        {
          items: [
            {
              title: "Skills",
              text: "The game-design, engine, art-pipeline and shipping playbooks an agent loads to do the work well, installed with `npx vibedgames init --skills`.",
            },
            {
              title: "References",
              href: "/references",
              text: "Prefabs (ready-made code, such as effects) and 3D models an agent copies into a game, and captures of games it studies for look, timing and weight, with `vg references`.",
            },
            {
              title: "Asset generation",
              text: "`vg generate` reaches a catalog of more than a thousand image, video, audio and 3D model endpoints, so sprites, tilesets, music and sound effects come out of the same terminal the game is built in.",
            },
            {
              title: "Playtesting",
              text: "`vg playtest` drives a real browser against a game, or has a model play it and report what went wrong.",
            },
            {
              title: "Animation checks",
              text: "`@vibedgames/animation-lab` adds a viewer page to a game, where `vg animation` catches sliding feet, snapping joints and broken loops.",
            },
            {
              title: "Multiplayer",
              text: "`@vibedgames/multiplayer` gives a game shared, host-authoritative state over WebSockets, backed by Cloudflare Durable Objects. Adding it is a hook and a room name.",
            },
            {
              title: "Touch controls",
              text: "`@vibedgames/gamepad` adds an on-screen joystick and buttons so a desktop-built game is playable on a phone.",
            },
            {
              title: "Hosting",
              text: "`vg deploy` uploads a built game directory and serves it at `{slug}.vibedgames.com` on Cloudflare's edge, backed by R2 object storage. Deploys and hosting are free.",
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
