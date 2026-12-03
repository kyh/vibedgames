# Vibedgames

**Seed your coding agent with the abilities of a full game studio.**

Describe what you want to your LLM and vg will handle the rest - infrastructure, assets, features, and shipping.

No engine to learn. No servers to rent. No art pipeline to assemble. Just chat.

## What Vibedgames(vg) is

Behind the scenes is a CLI and a series of skills to help:

- **Infrastructure** — Hosting, multiplayer, storage. Provisioned for you.
- **Assets** — Generated through the cli as you ask for them.
- **Features** — Prebuilt skills for certain features and game polish.

## Get started

In your LLM of choice, paste:

```
Use vibedgames.com to help me build my game
```

Your agent picks up the vibedgames skills and CLI. From there, just keep prompting.

#### Or you can manually install it yourself:

```sh
npx vibedgames init                                # install the skills into your project
npx vibedgames new my-game                         # scaffold a Phaser 4 + Vite + TS game
npx vibedgames login
npx vibedgames deploy ./dist --slug my-game        # live at my-game.vibedgames.com
```

Full command list: [`apps/cli/README.md`](./apps/cli/README.md).

No shell (claude.ai, ChatGPT)? Add `https://www.vibedgames.com/mcp` as an MCP connector: the
same platform as tools, with OAuth sign-in on the first tool that needs an account.

## Repo layout

```
apps/
  web/           TanStack Start web app — game hub, auth, dashboard
  party/         PartyServer — real-time multiplayer backend
  games/         Cloudflare Worker — serves deployed games
  cli/           CLI tool (vg) — login, deploy, generate assets, manage games
  factory/       Autonomous agent that builds a game and runs it like a studio
  openai-plugin/ ChatGPT/Codex plugin manifest (pnpm plugin:openai packs it with skills/)
games/           Example games, all deployed and playable
packages/
  contract/      oRPC contract shared by the web app and the CLI
  service/       oRPC implementation + better-auth
  db/            Drizzle ORM schema + Cloudflare D1
  multiplayer/   Multiplayer client + React hooks (npm: @vibedgames/multiplayer)
  gamepad/       Touch + physical controller input (npm: @vibedgames/gamepad)
  playtest/      Diagnostics, hooks + control manifest so a playtest can play the game (npm: @vibedgames/playtest)
  embed/         postMessage bridge between an embedded game and its wrapper
  asset-tools/   Image + sprite-sheet logic behind `vg asset`
  evals/         Agent evals: real Claude Code and Codex against a mock /mcp and vg
  smoke/         Helpers the example games' browser smokes share
  ui/            Shared UI components (Base UI + Tailwind)
skills/          the game-building skills (served by /mcp and vg init)
```

Every app and package but `asset-tools`, `evals` and `smoke` has its own README. Start with [`games/`](./games) for the
example games, [`skills/`](./skills) for the skills, and
[`apps/factory/`](./apps/factory) is an autonomous game factory build loop.

## Local development

```sh
pnpm install && pnpm bootstrap --yes  # .env, local D1 schema, seeded logins
pnpm dev                               # http://localhost:5173
```

`pnpm bootstrap` copies `.env.example` to `.env` if missing, boots the dev Worker
once to create the local Miniflare D1 if it doesn't exist, then runs `db:push` and
`db:seed-local`. It is local-only and idempotent. Seeded login: `user@vibedgames.com`, with a code from `pnpm sign-in-code`.
Full agent-oriented guide, including headless auth: [AGENTS.md](./AGENTS.md).

## Common commands

```sh
pnpm dev              # all services (excludes example games)
pnpm dev:web          # web app only
pnpm dev:party        # multiplayer server only
pnpm dev:<game>       # one example game (see games/README.md)
pnpm build            # build everything
pnpm typecheck        # type check all packages
pnpm verify           # typecheck + lint + format + knip + test (run before every commit)
pnpm bootstrap        # .env + local D1 schema + seed (idempotent)
pnpm db:push          # push schema to local D1
pnpm db:local         # db:push + seed dev identity
pnpm db:push-remote   # push schema to production
pnpm dogfood          # link the local vg CLI + pnpm skills:sync
pnpm skills:sync      # symlink skills/* into .claude/skills
```

Platform workers deploy on push to `main`

## Acknowledgements

- [@chongdashu](https://x.com/chongdashu)
- [@majidmanzarpour](https://x.com/majidmanzarpour)
- [@Challacade](https://www.youtube.com/@Challacade)
- [@pixeqla](https://www.youtube.com/@pixeqla)

## License

[MIT](https://github.com/kyh/vibedgames/blob/main/LICENSE)
