# AGENTS.md

**Vibedgames** is a platform that helps AI agents build AAA-quality games. An agent gets the skills and tools of a game studio, `vg deploy` serves a web build at `{slug}.vibedgames.com`, and the web app is where people find and play it. A pnpm/Turborepo monorepo: TanStack Start on Cloudflare Workers, oRPC + Drizzle on D1, better-auth, PartyServer on Durable Objects, R2 for game bundles.

This is the one instruction file for every coding agent. It holds what every task needs; the rest is one step away:

- **A workspace with rules of its own has a nested `AGENTS.md`**: `apps/{web,cli,party,zero,media}`, `packages/{contract,service,db,recipes,evals}` and `games/crazy-waymo`. Codex loads only the files on the path from the root to its working directory, so open the file before changing that workspace.
- **The `practices-*` skills** (`.agents/skills/`) say how this repo does each thing and link the guide it follows.
- **Keep this file under 20 KB.** Codex stops reading instruction files at 32 KiB, nested ones included. Put detail in the nested file or the skill, and leave a line here only if an agent working elsewhere would get it wrong. Don't add a `CLAUDE.md`: Claude Code then reads that file instead of this one.

**The primary user of the `vg` CLI is a coding agent, not a human.** A person asks their agent for a game, and the agent uses `vg` and the skills to build and deploy it. So: machine-readable output (`--json`), errors that explain themselves, deterministic exit codes, skills that give the exact commands. Friction a person would tolerate ("now open this URL...") blocks an agent.

## Philosophy

The bet: a coding agent with the abilities of a full game studio can take a one-line idea to a AAA-quality game, with no engine, art pipeline or server for a person to assemble. Hosting and multiplayer are part of that, not the product on their own. When choosing what to build next, ask which of three things it strengthens:

- **Terminology** (`skills/`): the studio's word points the agent at the right work; "make it feel better" does not. A term goes in the skill where that work is done, with the action to take and the number to aim for.
- **Tools** (`/mcp` and `vg`): generation, Blender, asset processing, playtests.
- **References** (`/references`, `vg references`, `references_search`, `references_get`): a finished example beats a description. A **prefab** is ready-made code to copy into a game (say "code" where the Unity meaning could confuse), a **model** is a 3D model, a **capture** is a screenshot or recording to study. Say "references" for all three, everywhere; the files in a skill's own `references/` folder are **skill references**, always both words. Copy-in modules (`skills/{threejs,art-style}/modules/`) do the same job.

**This is for any kind of game.** Say "web" or "browser" only for a part that needs it: hosting, playtests, the Phaser and Three.js skills, the `@vibedgames/*` packages.

**When a game falls short, ask which of the three was missing**, and fix it there as well as in the game, so the next agent starts ahead. The games library (`games/`, `/discover`) shows what an agent can build here and is how players find us: hold every game in it to AAA quality, with `skills/game-review` as the gate.

## How we work

The same text in every kyh repo: change it in `kyh/init` first, then copy it out. A stricter rule
elsewhere in this repo wins.

- **Test what you changed, once, as you go.** Run the full `pnpm verify` once, before you push, not
  before each commit. Re-run a passing check only when a later change could affect it. Don't
  benchmark or compare old and new unless asked.
- **Go deeper where a mistake is costly**: a schema change or migration, auth, payments, a release,
  or a bug that is hard to reproduce. Check those as much as they need.
- **Do what was asked.** List other problems you notice at the end, and leave them alone.
- **When a request is unclear, pick a sensible default, say which, and keep going.** Ask first only
  when a wrong guess would be hard to undo.
- **Visual work gets a fresh reviewer.** Before you call it done, have a subagent that hasn't seen
  the work critique screenshots of it. Fix what it finds, in two rounds at most.

## Quickstart (headless)

```sh
pnpm install && pnpm bootstrap --yes  # .env, local D1 schema, seeded logins
pnpm dev:web                          # http://localhost:5173
```

`pnpm bootstrap` is idempotent and touches nothing remote: re-run it any time, and after every schema change. To check the server is up, ask for `/auth/login` (`200`); `/` redirects to a featured game.

- `user@vibedgames.com` is a regular login; `admin@vibedgames.com` is an admin (`/admin`) and owns the five sample games.
- `dev-local-session-token-0000000000` is a bearer token for the CLI and raw HTTP.
- `DEV123` is a $20 credit code, redeemed once per account in `/settings`.

Sign-in is an emailed six-digit code, never a password, and the same form signs a new address up. `node scripts/sign-in-code.ts [email]` prints one, so nothing needs an inbox. The CLI against the dev server:

```sh
VG_API_URL=http://localhost:5173 VG_TOKEN=dev-local-session-token-0000000000 vg whoami
```

Calling oRPC, REST or `/mcp` by hand, or getting a session cookie: the `practices-development` skill. Adding a key to `.env`: a Worker sees only the names `cloudflare.config.ts` declares, so read the `practices-cloudflare` skill first, and never add `apps/web/.dev.vars`, which makes the dev server ignore `.env`.

## Cloud sessions

The same text in every kyh repo: change it in `kyh/init` first, then copy it out.

Start cloud sessions, on this repo alone or in a project thread, on the "kyh" cloud environment; any
other sets nothing up. Its setup script installs dependencies, writes `.env` from each `.env.example`
with fresh secrets, adds the user Postgres runs as (sessions are root) and links the Vercel Blob
stores without a real key. It starts no process: carry on from the quickstart. Whatever else a cloud
session needs goes there, not in a `SessionStart` hook, which project threads never run.

An app with a Vercel Blob store names it in its `.env.example`: `BLOB_STORE_ID` and, commented out,
`VERCEL_PROJECT_ID`, `VERCEL_ORG_ID` and `VERCEL_GIT_REPO_SLUG` (this repo's name). They are ids, not
secrets. The setup script links every app that has all four, so a new store needs those lines and no
change to the environment. Cloud sessions then read and write the live store. The script skips ids
that name another repo, so a new repo made from `kyh/init` never writes to init's store: replace all
four values, or delete the lines. Never add them where this guide's own rules forbid it.

`vg` is not on PATH in a cloud session: run `node scripts/dogfood.ts`. Reaching prod with it needs a real `VG_TOKEN` (`apps/cli/AGENTS.md`).

## Verify a change end-to-end

Everything here is local and disposable: run it, fix what your change broke, and don't stop to ask between steps. A change is done when `pnpm verify` is green **and** the surface it touched has been driven once. `verify` renders no page and stands in for every upstream, so it is a floor, not proof. What counts as proof, and the commands in detail, are in the `practices-development` skill.

- **While you edit**: `pnpm lint --type-check`. Run `pnpm typecheck` once on a fresh clone first.
- **Before every push**: `pnpm verify`, the static CI gate.
- **Against a running `pnpm dev:web`**: `pnpm smoke`, the runtime CI gate, over HTTP.
- **For a web change a user can see**: `pnpm e2e <flow>` (`--list` is the feature map). It writes `.evidence/<flow>/`: quote the result in the PR. No flow covers the change: add one to `scripts/e2e/flows.ts`. Where playwright-core's own Chromium is missing, set `E2E_CHROMIUM` to a Chromium binary.
- **For a game, or to explore the web app by hand**: `vg playtest` (the `playtest` skill). Agents working in parallel each pass their own `--session <name>`.
- **After changing tool descriptions, server instructions, skills or `vg` commands**: `node packages/evals/src/run.ts` runs real Claude Code and Codex logins through the eval cases. It is local only and spends real model usage (`packages/evals/AGENTS.md`).

A 429 on sign-in is the auth rate limit: wait out the minute.

## Platforms

- **Web app**: `pnpm dev:web`, `:5173`. Driven by `pnpm e2e`, `pnpm smoke`, or curl for the API routes.
- **`vg` CLI**: `node scripts/dogfood.ts` links it. Driven with `VG_API_URL` + `VG_TOKEN`, `--json` output.
- **Example games**: `pnpm dev:<game>`. Driven by `vg playtest`.
- **Party** (`pnpm dev:party`, `:8787`), **games worker** (`pnpm dev:games`, `:3002`, no local fixtures) and **Zero** (`pnpm -F @vibedgames/zero start`, headless key tests only): partly. `pnpm typecheck`, `pnpm build` and their tests are the gate, and the PR says what went unchecked.

A playtest shows a game is _correct_ (loop alive, input alive, objective reachable, no errors). Whether it is **fun** needs a person, and headless frame rates mean nothing.

## Structure

```
apps/
  web/           # The platform app: pages, auth, /api, /mcp
  party/         # Multiplayer server (PartyServer on Durable Objects)
  games/         # Worker serving uploaded games from R2
  cli/           # The `vg` command (`vibedgames` on npm)
  zero/          # Autonomous agent that builds and runs a game (`vgz`, @vibedgames/zero on npm)
  media/         # Worker + Containers running hosted asset recipes
  openai-plugin/ # ChatGPT/Codex plugin manifest; packed into a zip with skills/
games/           # Example games, one @repo/<name> package each. Product content, not platform code
packages/
  contract/      # oRPC contract: zod inputs, outputs, OpenAPI meta
  service/       # Implements the contract; better-auth, credits ledger, storage
  db/            # Drizzle schema + client: source of truth for the data model
  multiplayer/, gamepad/, playtest/, animation-lab/ # Published to npm as @vibedgames/*
  embed/         # What the example games share: wrapper bridge, pause menu, mute, settings, trailer
  asset-tools/   # Image + sprite-sheet logic behind `vg asset`
  recipes/       # ffmpeg / Blender recipes, run by the CLI and the media container
  evals/         # Agent evals against a mock /mcp and vg
  smoke/         # What the example games' browser smokes share
  ui/            # Shared UI components (shadcn layout, Base UI)
skills/          # The skills shipped to end users, symlinked into .claude/skills/
scripts/         # What you run by hand: bootstrap, sign-in code, smoke, e2e, dogfood, skills-sync
.agents/skills/  # practices-*: the upstream practice behind each convention; symlinked into .claude/skills/ by hand
```

**The contract is the source of truth.** `@repo/contract` declares each procedure and `@repo/service` implements it. Clients (the browser, `vg`) type against the contract; only server code imports the service. Adding a procedure: `packages/contract/AGENTS.md`.

## Surface parity

The same text in every kyh repo with more than one way in, up to the list of surfaces: change it in
`kyh/init` first, then copy it out.

- **A capability ships on every surface in the same change.** A surface is a way in to the product:
  an app, a command, a tool, an API, a published package. Adding, renaming or removing something, go
  through the list below and say in the PR what changed on each.
- **Define it once, in the contract**: input, output, permission, errors. A command and a tool for
  the same thing share its name and field names.
- **The words move too**: docs, skills, tool descriptions, `--help`, `/llms.txt`.
- **A gap needs its reason in the list.** Fix one your change caused; report any other.

The surfaces here:

- **`vg` and `/mcp`**: a command that reaches the server and its tool call one procedure and share a name (`vg generate image`, `generate_image`). `packages/contract/src/surface-parity.ts` lists every command, its procedures and each exception with its reason, and tests in the contract, the CLI and on `/mcp` hold it. A new or renamed tool also changes the `/install/mcp` page and the command tables in `apps/cli/README.md`.
- **`/api/v1` and `/openapi.json`**: every procedure, straight from the contract (`openapi-spec.test.ts` holds it).
- **The site alone**: API keys, connected apps, invites and `/admin`, which need a browser session.
- **Our own tools, never `vg`**: what only this repo's developers or admins need is a script in `scripts/` (`apps/cli/AGENTS.md`).
- **Credit** is bought and redeemed on the site and in `vg credits`, never over MCP: nothing `/mcp` serves, the skills included, says how (ChatGPT's app rules).
- **`@vibedgames/playtest`** publishes the `window` contract that `vg playtest` and the hosted check tools read, so a change to it changes both ends and the `playtest` skill.
- **`@vibedgames/animation-lab`** puts `window.__ANIMATION_LAB__` on a game's viewer page, and `vg animation` has one subcommand per call it drives: a change to that API changes the command and the `animation-lab` skill.
- **`@vibedgames/multiplayer` and `@vibedgames/gamepad`** run inside a game and have no command or tool: their README and skill move with them. `apps/party` is the server end of `multiplayer`'s protocol, and ships with it.
- **`vgz`** (`apps/zero`) runs `vg` and the skills, so a renamed command or skill changes its `src/` and `agents/` too.
- **`skills/`**: a changed command changes every skill that cites it.

## Rules that matter

**Security and production**

- **Games are untrusted user code**, on the same site as the web app. Session cookies stay on `www.vibedgames.com` alone and nothing may frame that host: never weaken either (`apps/web/AGENTS.md`).
- **Never write to remote D1, and never `cf deploy` locally.** A push to `main` deploys, through Cloudflare Workers Builds. `pnpm db:push-remote` and the scripts' `--remote` are the owner's to run: agents are denied them. Every other `db:*` command is local.
- **Declare uniques as named unique indexes, never `.unique()`, and keep the composite PK named `deployment_file_pk`.** Otherwise a push recreates the table and D1 cascades the drop through every child. Never regenerate the auth schema with `@better-auth/cli`. Why: `packages/db/AGENTS.md`.
- **Never bypass the credit gate or write ledger rows outside `packages/service/src/credits/`** (`packages/service/AGENTS.md`).
- **Nothing a user reads names fal as a brand**: not the `vg generate` help, not the skills. Model endpoint IDs are the one exception and pass through verbatim (`fal-ai/flux/dev`): never alter one.
- **The legal pages are checked against the code.** A change to what the platform collects, keeps or sends changes `apps/web/src/content/privacy.ts` (and `terms.ts`) in the same commit.

**Product**

- **A skill is edited only in `skills/`**, the one copy that `/mcp`, `vg init --skills` and the ChatGPT/Codex zip all serve. It ships no scripts and never fetches or runs outside code. Read `skills/README.md` first, and run `node scripts/skills-sync.ts` after adding, removing or editing one, then commit the symlinks.
- **Multiplayer is host-authoritative, last-write-wins**, and real-time feel comes from the SDK's helpers, never a hand-rolled throttle or lerp (`apps/party/AGENTS.md`).
- **One live deployment per game.** A deploy replaces the last: no history, no rollback.
- **Anything that needs ffmpeg, Blender or a browser is a recipe**: local when the tool is installed, else a metered container. Plain-JS 3D processing is free on either side (`packages/recipes/AGENTS.md`).
- **"Framed" doesn't mean "in our play view".** A portal frames the same build and has no Pause button: a game asks `isEmbedded()` (`@repo/embed`).
- **A game URL is built with `gameOrigin`** (`@repo/contract/games/game-origin`), never `${slug}.${base.host}`.

**Code**

- **Follow the upstream guide, and record it.** The `practices-*` skills, one per area (development, tooling, cloudflare, drizzle, better-auth, orpc, tanstack-start, ui, testing), link the public page each convention follows. Read the linked page before building: it is the source of truth. Adding or changing a convention means adding or changing its row in the same commit. No row without a link.
- **Lint is the rulebook.** Fix the code, not `oxlint.config.ts`; a `// oxlint-disable-next-line rule -- why` needs its reason. It bans prose comments (rationale goes in the PR or the docs), annotated return types, test doubles and fixed sleeps. A review comment that recurs becomes a rule in `scripts/lint/vibedgames-plugin.ts`, not a sentence here. Details and exceptions: the `practices-tooling` skill.
- **Make illegal states unrepresentable.** No `any`, `!` or `as`. Kebab-case filenames.
- **Package walls are lint-enforced.** `@repo/contract` ships to browsers and the CLI bundle, so it imports neither `@repo/db` nor `@repo/service`, nor a Node built-in. `apps/cli`, `apps/party` and `packages/ui` import neither. `apps/web` imports `@repo/db` only in `src/auth/server.ts`; `apps/games` may, with its own D1 binding.
- **Every mutation invalidates exactly the query keys it touches**, in its own `onSuccess`. Nothing else does.
- **`process.env` is read only in an `env.ts`**, one per runtime. A Worker reads bindings.
- **The schema is pushed, never migrated.** Edit `packages/db/src/drizzle-schema*.ts`, then `pnpm db:push`. There are no migration files.
- **Node runs the TypeScript**: no tsx, loader or build step, in the games too. Syntax must be erasable, imports name the file (`.ts`/`.tsx`), and a test or script imports no JSX: logic a component needs lives in a `.ts` beside it.
- **`#/` subpath imports, never tsconfig `paths`.** Code in another workspace goes through that package's `exports` (`@repo/ui/components/button`).
- **knip is a gate** for everything outside `games/`: an unused file, dependency, export or type fails.
- **Scripts live in the root `scripts/`.** One stays in its workspace only when it is a step of that workspace's own command, or runs on its code and packages.
- **A runtime dependency of the CLI goes in `devDependencies`**: `vg` publishes as one bundle with no dependencies (`apps/cli/AGENTS.md`).

## Commands

`pnpm run` lists the root scripts. Anything else runs as its own file (`node scripts/<file>.ts`) or through its workspace (`pnpm -F <package> <script>`): don't add an alias for it. The ones to know:

```bash
pnpm bootstrap --yes           # Provision this checkout: .env, local D1, schema, seed
pnpm dev:web                   # Also dev:party, dev:games, dev:cli, dev:<game>; pnpm dev runs the platform
pnpm verify                    # typecheck · lint · format · knip · test (static CI gate)
pnpm lint:fix                  # Autofix lint; pnpm format:fix does formatting
pnpm smoke                     # Drive a running dev:web over HTTP (runtime CI gate)
pnpm e2e <flow>                # Drive a web flow in Chromium (--list, --all)
pnpm db:push                   # Push the schema to the local D1; db:seed-local re-seeds it
node scripts/sign-in-code.ts   # A fresh sign-in code for user@vibedgames.com, or the email given
node scripts/dogfood.ts        # Link the local vg CLI and sync skills; dogfood-reset.ts unlinks
node scripts/skills-sync.ts    # Symlink skills/* into .claude/skills/ and check each one
pnpm build:openai-plugin       # Zip the ChatGPT/Codex plugin
```
