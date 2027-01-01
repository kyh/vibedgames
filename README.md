# Vibedgames

**Give your coding agent the abilities of a game studio.**

Describe the game. Your agent designs it, makes the art and audio, adds
multiplayer, playtests it and ships it to `{slug}.vibedgames.com`.

## Philosophy

Vibedgames helps AI agents build AAA-quality games. You describe the game, and your agent does the work:

- **Your agent works like a studio.** The right studio term points an agent at the right work. Our [skills](./skills) teach it the terms, with the steps and numbers behind them.
- **It makes more than code.** The MCP server and the `vg` CLI let an agent generate art and audio, model in Blender, process assets and playtest the result.
- **It starts from finished examples.** Agents do better with a finished example than a description of one: a prefab (ready-made code, such as an effect) or a rigged character to start from, or a capture of a game that shows how a moment should look and feel. Agents find them with `vg references search`, and anyone can browse them at [vibedgames.com/references](https://www.vibedgames.com/references).
- **You have nothing to assemble.** No engine to learn, no server to rent, no art pipeline to build.

The [games](./games) are what comes out: they show what an agent can build on the platform, and they are how players find it.

## Connect your agent

Start with the [Vibedgames plugin or MCP server](https://www.vibedgames.com/install/mcp). The connection provides game-building skills, asset generation, hosted playtests and deployment. Reading skills is free and anonymous. Sign in when a tool needs your account.

Once connected, try this prompt.

> Use Vibedgames to design a one-button racing game. Show me two ideas, then build a playable first lap and test the controls.

**ChatGPT.** Open the [Vibedgames app in ChatGPT](https://chatgpt.com/plugins/plugin_asdk_app_6b0a884feb348191890b727b308a0789),
click **Connect** (or **Install plugin**) and sign in to Vibedgames. In a chat, type
`@vibedgames` or pick it from **+**. The same listing brings the skills into Codex.

**Claude (claude.ai, Claude Desktop, mobile).** Add Vibedgames as a custom connector.

1. Open [Customize → Connectors → Add custom connector](https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Vibedgames&connectorUrl=https%3A%2F%2Fwww.vibedgames.com%2Fmcp)
   (**+ Add** → **Add custom connector**).
2. Name: `Vibedgames`. URL: `https://www.vibedgames.com/mcp`. Click **Continue**,
   keep the detected sign-in settings, then **Add**.
3. Click **Connect** and approve Vibedgames. In a chat, turn it on under **+** → **Connectors**.

On Team and Enterprise plans an Owner adds it under **Organization settings →
Connectors**, then each member clicks **Connect**. The Free plan allows one
custom connector.

**Claude Code.**

```sh
claude mcp add --transport http vibedgames https://www.vibedgames.com/mcp
```

Then sign in from `/mcp` when a tool asks.

**Cursor, VS Code, Windsurf and other clients.** Add a remote (Streamable HTTP) server:

```json
{ "mcpServers": { "vibedgames": { "url": "https://www.vibedgames.com/mcp" } } }
```

A client that can't do OAuth sends an API key from
[Settings](https://www.vibedgames.com/settings) as `Authorization: Bearer vg_…`.

Install guide with the same steps: [vibedgames.com/install/mcp](https://www.vibedgames.com/install/mcp).

## Optional local tools

For project scaffolding, interactive browser controls or packaging, use the [CLI reference](./apps/cli/README.md), which lists the commands beside their MCP tools. Run `npx vibedgames <command>` from a shell or reuse `vg` if installed. The plugin and MCP provide skills on demand.

## What your agent can do

| Job                | CLI                                                     | MCP tools                                                      |
| ------------------ | ------------------------------------------------------- | -------------------------------------------------------------- |
| Learn the craft    | `vg skills [name]`                                      | `skills` (also `skill://` resources)                           |
| Scaffold a game    | `vg new <slug>`                                         | (shell only)                                                   |
| Make art and audio | `vg generate image\|video\|3d\|music\|sound\|speech\|…` | `generate_image`, `generate_video`, `generate_3d`, …           |
| Any other model    | `vg generate run <model>`                               | (shell only)                                                   |
| Process assets     | `vg asset <tool>` (sheets, GLB optimize, audio master…) | `asset_<tool>` (`asset_pack_spritesheet`, `asset_optimize`, …) |
| Playtest           | `vg playtest`, `vg playtest run`, `vg check <tool>`     | `playtest_run`, `check`                                        |
| Ship               | `vg deploy`                                             | `deploy`                                                       |
| Find references    | `vg references search\|get`                             | `references_search`, `references_get`                          |
| Manage games       | `vg games list\|delete\|browse`, `vg fork`              | `games_list`, `games_delete`, `games_browse`, `fork`           |
| Account            | `vg whoami`, `vg credits`                               | `whoami`, `credits`                                            |
| Report a bug       | `vg report issue`                                       | `report_issue`                                                 |
| Package elsewhere  | `vg distribute itch\|ios\|android\|…`                   | (shell only)                                                   |

One name everywhere: an MCP tool is its `vg` command with `_` for spaces, and the
API procedure is `<router>.<command>` (`vg games list` → `games_list` →
`games.list`). Commands that process files take `--where auto|local|cloud`:
`auto` runs locally when the tools are installed and in a Vibedgames container
otherwise.

A game installs only the packages it needs, in any engine:

| Package                                                 | What it adds                                             | Skill           |
| ------------------------------------------------------- | -------------------------------------------------------- | --------------- |
| [`@vibedgames/multiplayer`](./packages/multiplayer)     | online rooms on our servers, host-authoritative state    | `multiplayer`   |
| [`@vibedgames/gamepad`](./packages/gamepad)             | touch stick and buttons, physical controllers            | `gamepad`       |
| [`@vibedgames/playtest`](./packages/playtest)           | the diagnostics and test hooks `vg playtest` reads       | `playtest`      |
| [`@vibedgames/animation-lab`](./packages/animation-lab) | a `?viewer=1` page that plays, checks and captures clips | `animation-lab` |

Deploys, hosting and multiplayer are free. Generation and cloud runs bill against
your credit balance (`vg credits`).

## Docs

- [vibedgames.com/docs](https://www.vibedgames.com/docs): CLI, HTTP API, OAuth, MCP, packages.
- [vibedgames.com/llms.txt](https://www.vibedgames.com/llms.txt): when an agent should reach for Vibedgames.
- [`/openapi.json`](https://www.vibedgames.com/openapi.json): every API operation.
- [`skills/`](./skills): the skill sources.
- [`games/`](./games): example games, all deployed and playable.

## Repo layout

```
apps/
  web/           TanStack Start app: site, auth, dashboard, API, /mcp
  cli/           the vg CLI (npm: vibedgames)
  games/         Worker serving deployed games at {slug}.vibedgames.com
  party/         PartyServer: real-time multiplayer backend
  media/         Worker + Containers running hosted asset, playtest and check jobs
  zero/          Vibedgames Zero: a studio of agents that builds a game from one line (npm: @vibedgames/zero)
  openai-plugin/ ChatGPT/Codex plugin manifest (pnpm plugin:openai packs it with skills/)
games/           Example games
packages/
  contract/      oRPC contract shared by the web app, CLI and MCP
  service/       oRPC implementation + better-auth + credits ledger
  db/            Drizzle schema + Cloudflare D1
  recipes/       ffmpeg / Blender / browser recipes, run by the CLI or the media containers
  asset-tools/   Image + sprite-sheet logic behind `vg asset`
  multiplayer/   npm: @vibedgames/multiplayer
  gamepad/       npm: @vibedgames/gamepad
  animation-lab/ npm: @vibedgames/animation-lab (shared viewer and motion checks)
  playtest/      npm: @vibedgames/playtest (the contract a playtest drives a game through)
  embed/         What the example games share: wrapper bridge, pause menu, mute, saved settings, trailer
  evals/         Agent tool-use evals and blind visual benchmarks
  smoke/         Helpers the example games' browser smokes share
  ui/            Shared UI components (Base UI + Tailwind)
skills/          The game-studio skills (served by /mcp, vg init --skills and the OpenAI plugin)
```

[AGENTS.md](./AGENTS.md) is the full guide to working on the repo.

## Local development

```sh
pnpm install && pnpm bootstrap --yes  # .env, local D1 schema, seeded login
pnpm dev                               # http://localhost:5173
```

Seeded login: `user@vibedgames.com`, with a code from `pnpm sign-in-code`.

```sh
pnpm dev:web | dev:party | dev:<game>  # one service or one example game
pnpm build                             # build everything
pnpm verify                            # typecheck + lint + format + knip + test (before every push)
pnpm db:push                           # push schema to local D1
pnpm eval:visual                       # see packages/evals/visual/README.md for inputs
pnpm dogfood                           # link the local vg CLI + sync skills
```

Platform Workers deploy from Cloudflare Workers Builds on push to `main`.

## Releasing

npm packages (`vibedgames`, `@vibedgames/multiplayer`, `gamepad`, `playtest`, `animation-lab`, `zero`) publish from CI only, over npm trusted publishing: no token, provenance attached. Never `npm publish` from a machine. The `release` skill (`.claude/skills/release/SKILL.md`) runs these steps:

1. Bump `version` and the package's `CHANGELOG.md` in a PR, and merge it to `main`.
2. Tag that commit `<npm name>@<version>` and push the tag. Push **one tag per `git push`**: GitHub starts no run when more than three tags arrive at once.
3. `.github/workflows/publish.yml` checks the tag matches `package.json` on `main`, builds and publishes. A version already on npm is skipped, so a failed run can be re-run.
4. Check `npm view <name> dist-tags` shows the new version.

`@vibedgames/zero` builds natively on a macOS runner and publishes its five `@vibedgames/zero-<platform>` packages first; see [apps/zero/README.md](apps/zero/README.md#publishing).

Each package trusts `kyh/vibedgames`'s `publish.yml`. A trust config no publish has used expires, and a run then fails with `ENEEDAUTH`. Re-create it (the package owner, with 2FA) and re-run the failed run:

```sh
npx -y npm@latest trust github <name> --repo kyh/vibedgames --file publish.yml --allow-publish -y
```

## Acknowledgements

- [@chongdashu](https://x.com/chongdashu)
- [@majidmanzarpour](https://x.com/majidmanzarpour)
- [@Challacade](https://www.youtube.com/@Challacade)
- [@pixeqla](https://www.youtube.com/@pixeqla)

## License

[MIT](./LICENSE)
