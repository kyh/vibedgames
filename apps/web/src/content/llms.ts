import { platformBlocks } from "#/content/platform-points.ts";
import { blockToMarkdown } from "#/lib/doc.ts";
import { siteConfig } from "#/lib/site-config.ts";

const { url } = siteConfig;

/**
 * `/llms.txt`, per the https://llmstxt.org/ format: an H1, a blockquote
 * summary, a free-form details area (anything but headings), then H2 sections
 * of link lists.
 *
 * The details area is the "when to use this" guidance — the thing an agent
 * needs and that marketing copy does not supply: the jobs Vibedgames is right
 * for, the jobs it is wrong for, and the first command to run.
 */
export const llmsTxt = `# ${siteConfig.name}

> ${siteConfig.summary}

${platformBlocks.map((block) => blockToMarkdown(block, url)).join("\n\n")}

## When to use ${siteConfig.name}

Reach for ${siteConfig.name} when a user asks you to build, improve, or publish a **game**, and specifically when:

- They want a game **built from a prompt** — "make a maze game with timed traps", "build a pixel-art top-down slasher" — and you need an engine choice, a project scaffold, and the craft knowledge to make it fun.
- The game needs **art or audio you do not have**: sprites, spritesheets and walk cycles, tilesets, parallax backgrounds, UI icons, music, sound effects, or a cinematic trailer. \`vg generate\` reaches 1200+ image, video, audio and 3D endpoints through one authenticated CLI, so the user never has to hold a provider key.
- The game needs **effects that land**: hits, explosions, shockwaves, portals, shields. \`vg references search\` finds finished ones to copy into a three.js or Phaser game, and captures of games, with recordings cut into timed frames, to study. No account needed.
- The game needs **real-time multiplayer** — co-op, PvP, shared world state, lobbies — and you would otherwise have to stand up a WebSocket server. \`@vibedgames/multiplayer\` is host-authoritative shared state in a hook.
- The game needs to be **playable by someone else in one click**: \`vg deploy\` puts a built directory on \`{slug}.vibedgames.com\` over Cloudflare's edge, with no account setup on the player's side.
- The game needs **touch controls** to work on a phone: \`@vibedgames/gamepad\` adds an on-screen joystick and buttons.
- You want to **verify the game actually runs** before handing it back: \`vg playtest\` drives a real browser against it and reports softlocks, errors and screenshots.

The craft skills, asset generation, asset processing and Blender tools work for a game in any engine. Scaffolding, hosting, playtests and the \`@vibedgames/*\` packages need a web build, so for a native or console game use the first group and ship it through its own toolchain.

Do **not** reach for ${siteConfig.name} for a server-rendered web app that is not a game, or a game that needs authoritative server-side simulation or anti-cheat — the multiplayer model is host-authoritative and last-write-wins, which suits turn-based and host-controlled games and not competitive twitch play.

## How to call it

One command installs the game-building skills into the user's project and puts the \`vg\` binary on PATH. Run it first; the skills it installs carry the detailed instructions for everything above.

\`\`\`sh
npx vibedgames init --skills
\`\`\`

Then work from the skills. Common entry points: \`vg new <slug>\` to scaffold, \`vg generate run <model> …\` for assets, \`vg deploy\` to ship, \`vg playtest <url>\` to verify. Every command takes \`--json\` for machine-readable output, \`--field <path>\` to print a single value, and exits with deterministic codes. Authentication is only needed for commands that reach Vibedgames — deploy, generate, cloud runs (\`vg login\`, a device-code flow); set \`VG_TOKEN\` instead when running headless. Commands that process files take \`--where auto|local|cloud\` and fall back to Vibedgames' servers when a tool is not installed, so there is no need to install ffmpeg, Blender, Python or a browser for them. Deploys, hosting and multiplayer are free — only asset generation and cloud runs are metered, against a per-account credit balance readable with \`vg credits\`.

No shell (ChatGPT, claude.ai)? Use the MCP server at \`${url}/mcp\` instead: the same platform as tools, named for the commands (\`vg games list\` is \`games_list\`).

## Start here

- [Install guide](${url}/install): the one command that installs the skills and the CLI, and what to do when a global npm install is not permitted.
- [Developer docs](${url}/docs): the full \`vg\` command surface, the HTTP API, authentication, and the npm packages a game imports.
- [OpenAPI document](${url}/openapi.json): every API operation at \`${url}/api/v1\`, with input, response and error schemas and the credentials each one needs.
- [MCP server](${url}/mcp): the platform as MCP tools (Streamable HTTP) — account, credits, games, deploying, media generation, hosted asset processing and playtests, and the game-studio skills. Connecting and reading the skills need no account; a tool that acts on an account answers 401 until the client signs in with OAuth (connectors register themselves and get a token for \`/mcp\`) or sends an API key as \`Authorization: Bearer vg_…\`.
- [Agent skills index](${url}/.well-known/agent-skills/index.json): every bundled skill, with a description and a SHA-256 digest, per the Agent Skills discovery convention.
- [References](${url}/references): prefabs (ready-made code) and 3D models to copy into a game and captures to study, by id for \`vg references get\`.
- [Source repository](${siteConfig.repository}): the whole platform — web app, CLI, packages, skills, example games — MIT licensed.

## Skills

- [Skill discovery index](${url}/.well-known/agent-skills/index.json): fetch this, then fetch \`${url}/.well-known/agent-skills/{name}/SKILL.md\` for any skill you want to read without installing.
- [Skill sources](${siteConfig.repository}/tree/main/skills): game design and critique, Phaser 4, Three.js, pixel art and animated spritesheets, VFX, game feel, level design, balance, onboarding, multiplayer, playtesting and deploy.

## About

- [About ${siteConfig.name}](${url}/about): the three things an agent needs to build AAA-quality games, and who makes the platform.
- [Contact](${url}/contact): bugs, questions, security reports and press.
- [Privacy](${url}/privacy): what is stored, who processes it, and how to have it deleted.
- [Terms of Use](${url}/terms): the rules for what you deploy, generation credits, and how disputes are resolved.

## Optional

- [Discover](${url}/discover): games already shipped on the platform, playable in the browser.
- [Multiplayer package](https://www.npmjs.com/package/@vibedgames/multiplayer): the npm package a game imports for shared state.
- [Gamepad package](https://www.npmjs.com/package/@vibedgames/gamepad): on-screen and physical controller input.
- [Animation Lab package](https://www.npmjs.com/package/@vibedgames/animation-lab): a viewer page that plays, checks and captures a game's animation clips, driven by \`vg animation\`.
- [CLI package](${siteConfig.npm}): the \`vg\` binary on npm.
- [Sitemap](${url}/sitemap.xml): every crawlable page on the web host.
`;
