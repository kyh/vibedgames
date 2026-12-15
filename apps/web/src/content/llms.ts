import { siteConfig } from "#/lib/site-config.ts";

const { url } = siteConfig;

/**
 * `/llms.txt`, per the https://llmstxt.org/ format: an H1, a blockquote
 * summary, a free-form details area (anything but headings), then H2 sections
 * of link lists.
 *
 * The details area is the "when to use this" guidance — the thing an agent
 * needs and that marketing copy does not supply: the jobs Vibedgames is right
 * for, the jobs it is wrong for, and the first skill to read.
 */
export const llmsTxt = `# ${siteConfig.name}

> ${siteConfig.summary}

## When to use ${siteConfig.name}

Reach for ${siteConfig.name} when a user asks you to build, improve, or publish a **browser game**, and specifically when:

- They want a game **built from a prompt** — "make a maze game with timed traps", "build a pixel-art top-down slasher" — and you need an engine choice, a project scaffold, and the craft knowledge to make it fun.
- The game needs **art or audio you do not have**: sprites, spritesheets and walk cycles, tilesets, parallax backgrounds, UI icons, music, sound effects, or a cinematic trailer. Use the connected generation tools for each asset type.
- The game needs **real-time multiplayer** — co-op, PvP, shared world state, lobbies — and you would otherwise have to stand up a WebSocket server. \`@vibedgames/multiplayer\` is host-authoritative shared state in a hook.
- The game needs to be **playable by someone else in one click**: the \`deploy\` tool puts a built directory on \`{slug}.vibedgames.com\` over Cloudflare's edge, with no account setup on the player's side.
- The game needs **touch controls** to work on a phone: \`@vibedgames/gamepad\` adds an on-screen joystick and buttons.
- You want to **verify the game actually runs** before handing it back: use \`playtest_run\` to play the build and \`check\` to inspect the canvas, inputs and screenshots.

Do **not** reach for ${siteConfig.name} for a native or console game, a server-rendered web app that is not a game, or a game that needs authoritative server-side simulation or anti-cheat — the multiplayer model is host-authoritative and last-write-wins, which suits turn-based and host-controlled games and not competitive twitch play.

## How to call it

Start with the Vibedgames plugin or connect the MCP server at \`${url}/mcp\` (Streamable HTTP). In ChatGPT or Codex, use the Vibedgames plugin. For Claude, Cursor and other MCP clients see ${url}/install/mcp. Reuse an existing connection.

Read \`skill://game-playbook/SKILL.md\` or call \`skills\` with the name \`game-playbook\`. The catalog and game gallery are public. Use \`games_browse\` for examples, \`generate_image\` and \`generate_music\` for assets, \`playtest_run\` and \`check\` for verification, and \`deploy\` to publish when requested. Tools that need an account prompt for OAuth. Generation and hosted processing use credits. Hosting and deployment are free.

## Start here

- [Install guide](${url}/install): plugin and MCP setup for your agent.
- [Connect over MCP](${url}/install/mcp): the ChatGPT and Codex plugin, and adding the MCP server to Claude, Claude Code, Cursor and other clients.
- [Developer docs](${url}/docs): MCP tools, the HTTP API, authentication, and the npm packages a game imports.
- [OpenAPI document](${url}/openapi.json): every API operation at \`${url}/api/v1\`, with input, response and error schemas and the credentials each one needs.
- [MCP server](${url}/mcp): the platform as MCP tools (Streamable HTTP) — account, credits, games, deploying, media generation, hosted asset processing and playtests, and the game-studio skills. Connecting and reading the skills need no account; a tool that acts on an account answers 401 until the client signs in with OAuth (connectors register themselves and get a token for \`/mcp\`) or sends an API key as \`Authorization: Bearer vg_…\`.
- [Agent skills index](${url}/.well-known/agent-skills/index.json): every bundled skill, with a description and a SHA-256 digest, per the Agent Skills discovery convention.
- [Source repository](${siteConfig.repository}): the whole platform — web app, CLI, packages, skills, example games — MIT licensed.

## Skills

- [Skill discovery index](${url}/.well-known/agent-skills/index.json): fetch this, then fetch \`${url}/.well-known/agent-skills/{name}/SKILL.md\` for any skill you want to read without installing.
- [Skill sources](${siteConfig.repository}/tree/main/skills): game design and critique, Phaser 4, Three.js, pixel art and animated spritesheets, VFX, game feel, level design, balance, onboarding, multiplayer, playtesting and deploy.

## About

- [About ${siteConfig.name}](${url}/about): what the platform is, what it provides, and how it is built.
- [Contact](${url}/contact): bugs, questions, security reports and press.
- [Privacy](${url}/privacy): what is stored, who processes it, and how to have it deleted.
- [Terms of Use](${url}/terms): the rules for what you deploy, generation credits, and how disputes are resolved.

## Optional

- [Discover](${url}/discover): games already shipped on the platform, playable in the browser.
- [Multiplayer package](https://www.npmjs.com/package/@vibedgames/multiplayer): the npm package a game imports for shared state.
- [Gamepad package](https://www.npmjs.com/package/@vibedgames/gamepad): on-screen and physical controller input.
- [CLI package](${siteConfig.npm}): the \`vg\` binary on npm.
- [Sitemap](${url}/sitemap.xml): every crawlable page on the web host.
`;
