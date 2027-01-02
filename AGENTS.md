# AGENTS.md

**Vibedgames** is a platform that helps AI agents build AAA-quality games. An agent gets the skills and tools of a game studio, `vg deploy` serves a web build at `{slug}.vibedgames.com`, and the web app is where people find and play it. The stack is a pnpm/Turborepo monorepo — TanStack Start (React 19 + Vite SSR) on Cloudflare Workers, oRPC + Drizzle on D1, better-auth, PartyServer on Durable Objects, R2 for game bundles.

This is the one instruction file for every coding agent, meant to be **run**, not just read. Claude Code, Codex and the rest all load `AGENTS.md`, here and in the workspace directories that carry their own: `apps/web`, `apps/cli`, `apps/media`, `packages/contract`, `packages/service`, `packages/db`, `packages/recipes`, `packages/evals` and `games/crazy-waymo` hold the reference for their own subsystem, and each entry below that hands off names its file. Codex loads only the files on the path from the root to its working directory, so open the named file before changing that subsystem. Don't add a `CLAUDE.md`: Claude Code then reads that file instead of this one.

**The primary user of the `vg` CLI is a coding agent, not a human.** A human prompts their agent ("build me a bomberman game"), and the agent uses `vg` + the bundled skills to scaffold, generate assets, add multiplayer, and deploy. Optimise CLI UX accordingly: machine-readable output (`--json`), self-describing errors, deterministic exit codes, skills that document the exact commands the agent should run. Friction that a human would tolerate ("now open this URL...") blocks an agent.

## Philosophy

The bet: a coding agent with the abilities of a full game studio can take a one-line idea to a AAA-quality game, with no engine, art pipeline or server for a person to assemble. Hosting and multiplayer are part of that, not the product on their own. To reach AAA quality an agent needs three things. When choosing what to build next, ask which one it strengthens:

| An agent needs  | Why                                                                                                                                             | Where it lives                                                                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Terminology** | The studio's word for a thing points the agent at the right work; "make it feel better" does not.                                               | `skills/`                                                                                                                                                              |
| **Tools**       | A AAA game is more than code: art, models, rigs, audio, and a way to see the result.                                                            | `/mcp` and `vg`: generation, Blender, asset processing, playtests                                                                                                      |
| **References**  | A finished example beats a description: a prefab or a model to start from, or a capture of a game that shows how a moment should look and feel. | The library at `/references`: `vg references`, `references_search` and `references_get`. Plus copy-in modules (`skills/threejs/modules/`, `skills/art-style/modules/`) |

- **A term goes in the skill where the agent does that work**, with the action to take and the number to aim for. A skill that is only a glossary doesn't help.
- **Prefabs, models and captures are all references**, three types of one thing. A **prefab** is ready-made code an agent copies into a game, such as an effect (in Unity the word means a saved object, so say "code" where it could be misread). A **model** is a 3D model it loads. A **capture** is a screenshot or a recording of a game it studies. Use "references" for all of it: in docs, skills, commands and tools. The files in a skill's own `references/` folder are **skill references**, its further reading: always say both words for those.
- **This is for any kind of game.** The craft skills, generation and Blender work whatever the game runs on. Say "web" or "browser" only for a part that needs it: hosting, playtests, the Phaser and Three.js skills, the `@vibedgames/*` packages.
- **When a game falls short, ask which of the three was missing**, and fix it there as well as in the game, so the next agent starts ahead.

**The games library (`games/`, `/discover`) is the output of the platform and its consumer go-to-market**: it shows what an agent can build here, and it is how players find us. Hold every game in it to AAA quality; `skills/game-review` is the gate.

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

`pnpm bootstrap` (`scripts/bootstrap.ts`) copies `.env.example` to `.env` if there is none, boots the dev Worker once if the local Miniflare D1 does not exist yet (`packages/db/drizzle.config.local.ts` resolves the SQLite file out of `apps/web/.cloudflare/state/v3/d1/miniflare-D1DatabaseObject/`, which only the dev Worker creates) and stops it again, then runs `pnpm db:push` and `pnpm db:seed-local`. Everything it touches is local: it never reads `.env.production*` and never reaches the remote D1. It is idempotent — re-run it any time, and after every schema change. Without `--yes` it asks once before starting, unless stdin or stdout is not a TTY.

Liveness: `curl -s -o /dev/null -w '%{http_code}' localhost:5173/auth/login` → `200`. (`/` answers `307` — it redirects to a featured game — so don't use it as a health check.)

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

## Environment

One file, two consumers. Everything lives in the repo-root `.env`; template is `.env.example`.

| Consumer                                         | Reaches it via                                                                           | Holds                                                                                                                                                                                                            |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| the cf CLI, `scripts/sign-in-code.ts`            | `process.env`, loaded by each package's `with-env` (dotenv-cli), or by the script itself | `CLOUDFLARE_ACCOUNT_ID` / `_API_TOKEN`, `BETTER_AUTH_SECRET`                                                                                                                                                     |
| the dev Worker, via the Cloudflare `env` binding | `bindings.secret()` in `apps/web/cloudflare.config.ts`                                   | `BETTER_AUTH_SECRET`, `FAL_API_KEY`, `TYPESAFE_API_KEY`, `STRIPE_*`, `CLAUDE_*`, `GOOGLE_*`, `OAUTH_PROXY_SECRET`, `OPENAI_APPS_CHALLENGE`, `REVIEWER_*`, `RESEND_API_KEY`, `GITHUB_ISSUES_TOKEN`, `ARTIFACTS_*` |

**The declared secrets are the whole mechanism.** Declaring a name with `bindings.secret()` makes the dev server fold `process.env` into the Worker binding and filter it down to exactly the declared names — so a secret that is in `.env` but not declared silently never reaches the Worker. Adding one means editing two places: `.env.example` and `cloudflare.config.ts` (the `Env` type is generated from it).

Keep `RESEND_API_KEY` empty in `.env`, as `.env.example` ships it (an empty value counts as unset, and every other optional key is read the same way): without it the dev server writes each email, sign-in code included, to its own log instead of sending it, so a sign-in can be followed headlessly and seeded addresses never receive mail. Only a request to `localhost` logs (`mailerOf` in `packages/service/src/email/mailer.ts`): a deployed Worker without the key sends and logs nothing, since a logged code is a live login, warns once per isolate that it sends no email, refuses to send a code (`EMAIL_DISABLED`) and skips the confirmed-address check on credit codes.

Do not reintroduce `apps/web/.dev.vars`. The dev server prefers it and stops reading `.env`/`process.env` the moment it exists, so the root file goes quietly dead. In production the same names are set with `cf workers secrets update`.

## Seeded logins

`pnpm db:seed-local` applies `packages/db/seed.sql` to the local D1. It creates:

| Identity                             | Use                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------- |
| `user@vibedgames.com`                | browser login, regular user                                               |
| `admin@vibedgames.com`               | browser login, admin (`/admin`: users and credit codes)                   |
| `dev-local-session-token-0000000000` | long-lived bearer token for the CLI and raw HTTP                          |
| `DEV123`                             | credit code, $20, unlimited uses — redeem once per account in `/settings` |

Sign-in is a six-digit code emailed to the address (better-auth `emailOTP`), never a password, and the same form signs a new address up. `node scripts/sign-in-code.ts [email]` (default `user@vibedgames.com`) prints a fresh code for it, so no inbox or log is needed: it builds the real auth (`createAuth`) over the dev Worker's local D1, opened through Miniflare, and asks it for a code with `auth.api.sendVerificationOTP` and a mailer that keeps the message. It runs beside a live `pnpm dev:web` and never touches a remote database.

Five sample games are seeded onto the admin account, so `/home` is non-empty when signed in as `admin@vibedgames.com`, and they show up under Users in `/admin`. `user@vibedgames.com` owns `remix-demo`, a remixable game with source and no deploy, for the `source` flow. (The games themselves are served from the live prod subdomains; only the D1 rows are local.) `/` and `/discover` never read D1 — they render the hardcoded `featuredGames` array (`@repo/contract/games/featured-games`), so re-seeding cannot change them.

Headless auth without a browser:

```sh
# CLI — overrides the saved login without clobbering ~/.config/vg/auth.json
VG_API_URL=http://localhost:5173 VG_TOKEN=dev-local-session-token-0000000000 vg whoami

# raw oRPC — POST only (RPCLink's default); the route has no GET
curl -s -X POST 'http://localhost:5173/api/orpc/games/list' \
  -H 'Authorization: Bearer dev-local-session-token-0000000000' \
  -H 'content-type: application/json' \
  -d '{"json":{}}'

# the same procedure over REST (plain JSON, described by /openapi.json)
curl -s -X POST 'http://localhost:5173/api/v1/games/list' \
  -H 'Authorization: Bearer dev-local-session-token-0000000000'

# the same procedure as an MCP tool (Streamable HTTP; tools/list needs no credential)
curl -s http://localhost:5173/mcp \
  -H 'Authorization: Bearer dev-local-session-token-0000000000' \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"games_list","arguments":{}}}'

# a real session cookie, for handing to a browser context
curl -s -i -X POST http://localhost:5173/api/auth/sign-in/email-otp \
  -H 'content-type: application/json' -H 'Origin: http://localhost:5173' \
  -d "{\"email\":\"user@vibedgames.com\",\"otp\":\"$(node scripts/sign-in-code.ts)\"}" | grep -i set-cookie
```

Note better-auth rate-limits to 10 requests / 60s per IP, and sending or checking a code to 3 / 60s — a tight retry loop against `/api/auth/*` will start getting 429s.

### A real `VG_TOKEN`, for a session with no browser

The token above is the seeded local one. Against **prod** — a cloud session, or CI
— `VG_TOKEN` has to be a real one, and `vg login` cannot produce it unattended: it
prints a code and waits for someone to approve it in a browser, and the access
token it saves lasts an hour (the CLI refreshes it, a copied one does not). Create
an API key instead, in Settings → API keys on vibedgames.com (a `vg_…` string),
and set that as the environment secret. `VG_TOKEN` alone is sufficient — it is read
before the saved config, so a session with no `~/.config/vg` authenticates from it:

```sh
VG_TOKEN=… vg whoami        # names the account the token belongs to
VG_TOKEN=… vg credits       # and it can see the balance
```

It is a live credential against a real balance, so keep it out of the repo and out
of a public repo's Actions secrets unless a workflow actually needs it — none
currently does.

## Verify a change end-to-end

Everything here is local and disposable — Miniflare D1/R2, seeded logins, headless browsers, no production access. Run it, fix failures your change caused, rerun what it touched, and do not stop to ask between steps. A change is done when this gate is green **and** the surface it touched has been driven once (a game via `vg playtest`, the web app via `pnpm e2e`); a first implementation that has not been run is not done.

Static gate — before a push:

```sh
pnpm verify   # typecheck · lint · format · knip · test
```

**Lint is a clean gate.** `oxlint.config.ts` extends the ultracite presets (`ultracite/oxlint/core`, `react`, `anti-slop`, `landmines`); every rule is an error, `lint` fails on the first one, and it is type-aware (run by the `tsrs` devDependency), so a file no tsconfig covers lints as `any` and fails. Strictness lives in the config's `options` (`denyWarnings`, `reportUnusedDisableDirectives`, `typeAware`), so `pnpm lint`, `lint:fix`, the editor and the agent hooks run the same lint, and an unused disable comment fails. Fix the code, don't add config overrides or `oxlint-disable` comments; when a rule is genuinely wrong for a line, a `// oxlint-disable-next-line rule -- why` needs a stated reason. Landmines bans prose comments (TSDoc on exported API, functional directives and a single-line `// WARNING:` for a recurring footgun stay; rationale goes in the PR or here), annotated return types (pin a contract on the variable, `const f: (a: A) => T = (a) => …`, or with `satisfies`), test doubles (talk to a real local server through a base-URL override, as `packages/service/src/upstream.test-utils.ts` does; for a host that can't be overridden, MSW intercepts it, as `cimd-fetch.test.ts` and `inline-files.test.ts` do; their test scripts set `NODE_USE_ENV_PROXY=0`, since Node's env proxy tunnels `fetch` past MSW's socket interception), fixed sleeps (wait on a fence or event), and tests away from their module (a test with one owning module sits beside it or in its `test/` directory). The repo's own rules live in `scripts/lint/vibedgames-plugin.ts`: a review comment that recurs becomes a rule there, not a sentence here. `process.env` is read only in an `env.ts` (`node/no-process-env`), one per runtime, each turning a blank value into unset; `games/*/tools` read theirs in place, and a Worker reads bindings, never `process.env`. The deliberate exceptions, each for a reason:

- `typescript/consistent-type-assertions` is `never`: no `as` outside the few documented boundary casts that disable it by name (the multiplayer React hooks, crazy-waymo's world cache), and `switch-exhaustiveness-check` treats a `default` as covering the rest of a union.
- `no-use-before-define` ignores functions and variables: scripts read entry point first, helpers below, and a reference inside a function body runs after the module has evaluated, so only same-scope use (a real TDZ error) fails.
- `typescript/consistent-type-definitions` is off for the games' JSON payload modules (`jsonPayloadModules`): a type alias gets an implicit index signature and an interface never does, and those payloads are handed to JSON-shaped index-signature types; `[key: string]: unknown` on an interface would admit any key. Outside `games/` the consuming boundary is generic over the payload instead.
- `games/strikeforce/src/core/strikeforce-core.js` is ignored: a de-minified bundle vendored whole, whose `[net]` hooks are the only hand edits; the TypeScript around it is linted.
- `typescript/no-floating-promises` treats `node:test`'s `describe`/`it`/`suite`/`test` as safe to leave unawaited.
- `no-fixed-sleep` allows one sleep in `apps/party/test/integration.test.ts`: the restart test waits out the server's persist debounce, which sends no signal when it fires.

**knip is a gate.** `pnpm knip` (in `verify` and CI) fails on an unused file, dependency, export or exported type, an unlisted dependency, or a binary no workspace provides, across the platform workspaces (`apps/*`, `packages/*`, root `scripts/`). `knip.json` names what knip cannot find on its own: the CLI's project templates, the MCP app's entry, the evals' `vg` shim (spawned by path), and `wrangler` in party, games and media, the build backend `cf build` needs there (web builds through `@cloudflare/vite-plugin`), `vite` for `scripts/trailer-capture.ts` (it runs a game's own) and `vg` for Zero (the operator's global install). `games/*` is outside it on purpose: example games are product content with their own one-off tools. `skills/**` holds no code to check.

`pnpm test` runs each workspace's own suite: the `vg` CLI's units, the sims and smoke checks in all nineteen example games, `apps/web`'s content-negotiation / structured-data / page-content / OpenAPI / oRPC-handler units, the games and party workers under workerd, and the packages' units. Eleven suites run against a real local D1: `startD1` (`packages/service/src/d1.test-utils.ts`) starts Miniflare's D1 and applies the schema `drizzle-kit export` prints from the same TypeScript the push reads, so `packages/service`'s auth, auth-cookies, auth-tables, root-router, games-router, generate-router, recipe-jobs and stripe suites and `apps/web`'s mcp, mcp-tasks and orpc-handler suites run procedures and better-auth against real tables. Nothing in `verify` renders a web route or drives a browser, and upstreams (fal, TypeSafe, Stripe) are local stand-ins — so a green `verify` is a floor, not proof. Drive the change: `vg playtest` for games (see the `playtest` skill), `pnpm e2e` for the web app.

Runtime smoke — with `pnpm dev:web` running on a bootstrapped D1:

```sh
pnpm smoke    # anti-framing headers, sign-in by a code (and a foreign origin's refused), auth.me, credits.me, the seeded token, /mcp and its MCPJam conformance on both protocol eras, sign-out
```

CI's `smoke` job runs the same against `pnpm -F @repo/web dev` on a fresh `pnpm bootstrap --yes`. `SMOKE_URL` points it elsewhere, but its code is minted in the local D1, so the signed-in steps run locally only.

Evidence — with `pnpm dev:web` running on a bootstrapped D1, drive the real web UI and keep what it showed:

```sh
pnpm e2e --list     # the feature map: each flow, its route and the files behind it
pnpm e2e login      # or several names, or --all
```

Each flow starts signed in as `user@vibedgames.com` (or signs in itself) and writes `.evidence/<flow>/` (`before.png`, `after.png`, `a11y.txt`, `result.json` with the words it saw and any console errors). Touched a feature? Run its flow and quote the result in the PR; no flow covers it? Add one to `scripts/e2e/flows.ts`. Where playwright-core's own Chromium is missing, set `E2E_CHROMIUM` to a Chromium binary. The `source` flow serves the seeded game's source from a read-only Artifacts fake it starts on `:8798` (`scripts/e2e/artifacts-fake.ts`), so it needs the dev Worker pointed there: set `ARTIFACTS_ACCOUNT_ID="local"`, `ARTIFACTS_API_TOKEN="local"` and `ARTIFACTS_API_BASE_URL="http://127.0.0.1:8798"` in `.env` and restart `dev:web`; clear them afterwards, since a deploy to the dev Worker fails at the source commit while they point at the fake. Each flow's sign-in requests carry their own `cf-connecting-ip`, which the local dev Worker rate-limits auth on, so one `--all` stays under the limit; a run straight after another, or after `pnpm smoke`, can still get a 429 on the first sign-in: wait out the minute. What each check proves is in the `practices-development` skill.

To poke around by hand, use `vg playtest`, the one browser agent here for the web app and the example games alike (a passthrough to agent-browser; it installs itself and its browser on first use, so there is nothing to set up beyond `node scripts/dogfood.ts`). Exploring finds a problem; a flow tests the fix.

Agents working in parallel each pass their own `--session <name>` to `vg playtest`, or they share one browser. Locate by `snapshot -i` refs or `find role … --name`, never `find text`, which can match a hidden duplicate label. A background tab gets no animation frames, so menus won't open: `vg playtest tab keep live` fixes it.

The auth form uses react-hook-form, so prefer the `data-test` attributes over positional refs for the email and code fields; everything else is reliable off `snapshot`.

By hand, six walks cover all ten oRPC mutations in the app: `/settings` (create + revoke an API key), `/admin` → Credit codes (create + revoke a code), `/admin` → Users (create a user, grant credits, then re-check `/settings`), `/home` (delete a game), `/settings` again (click "Have a code? Redeem it" and type `DEV123` into the dialog — that is the `credits.redeem` mutation; a second redeem by the same account answers 409; the buy buttons, which fire `credits.checkout`, render only when both `STRIPE_*` keys are set — without them `credits.me` reports `purchasesEnabled: false` and the section offers a code button instead), `/settings` → Connected apps (Disconnect an app, after `vg login` against the dev server has connected the CLI). The auth client's own mutations (sign-in, sign-out, the profile name, `/device`) have `pnpm e2e` flows; `/oauth/consent` and the credit section's email confirmation have none.

## Platform matrix

| Surface       | Dev command                      | Where                      | Agent-verifiable at runtime?                                   |
| ------------- | -------------------------------- | -------------------------- | -------------------------------------------------------------- |
| Web app       | `pnpm dev:web`                   | `:5173`                    | **Yes** — `pnpm e2e`, `pnpm smoke`, or curl for the API routes |
| `vg` CLI      | `node scripts/dogfood.ts`        | `vg` on PATH               | **Yes** — `VG_API_URL` + `VG_TOKEN`, `--json` output           |
| Party (DO)    | `pnpm dev:party`                 | `:8787` (`cf dev` default) | Partly — WebSocket protocol, no UI                             |
| Games worker  | `pnpm dev:games`                 | `:3002`                    | Partly — curl; serves R2 bundles, no local fixtures            |
| Example games | `pnpm dev:<game>`                | per-game vite port         | **Yes** — `vg playtest`; see the `playtest` skill              |
| Zero          | `pnpm -F @vibedgames/zero start` | terminal                   | Partly — headless key tests (`createTestApp`), no pty          |

`dev:party` pins its inspector to `:9230`, so it runs beside `dev:games` or `dev:web`, which both take the default `:9229` first.

For the surfaces marked Partly, `pnpm typecheck`, `pnpm build` and their tests are the gate; the part they leave out needs a human. Games are agent-verifiable for _correctness_ (loop alive, input alive, objective reachable, no errors) — whether one is **fun** still needs a human, and headless frame rates are meaningless.

## Dogfooding (build games in ./games using local CLI + skills)

`node scripts/dogfood.ts` builds + npm-links the local `vg` CLI, then runs `node scripts/skills-sync.ts`, which syncs `.claude/skills/` to match `skills/*` (creates new relative symlinks, removes stale ones) and checks cross-skill references. Symlinks are committed, so a fresh clone gets working skills automatically — only the `npm link` step is per-machine. `node scripts/dogfood-reset.ts` undoes the link.

Run `node scripts/skills-sync.ts` after adding, removing or editing a skill: it holds each one to "The pattern" in `skills/README.md`, and CI runs it too. Then commit the symlink change in `.claude/skills/`.

### Using a skill outside this repo

Skills carry no scripts; the commands they run are `vg asset <tool>` and `vg playtest <test>`, so a skill works wherever `vg` is installed (`npm link` it from `apps/cli` to try local changes). To use one skill globally on this machine, link it:

```bash
ln -s "$PWD/skills/<name>" ~/.claude/skills/<name>
```

Do **not** bulk-link them: `~/.claude/skills/` is the global namespace shared with `~/.agents/skills`, and a link shadows any same-named skill already there. Some tools still need runtime deps in the target project (`vg playtest canvas` wants `playwright`; without it, it runs hosted against the build). The `vg asset` Python tools run on Pyodide bundled into the CLI (uv on PATH is a faster path), and `vg asset render-model` falls back to the hosted `render-model` recipe.

## The CLI in a cloud session

A cloud session (see Cloud sessions) starts without `vg` on PATH. For end-to-end CLI testing (`vg deploy`/`generate`/`whoami`) run `node scripts/dogfood.ts` (see Dogfooding above). To reach the backend you also need:

- **Auth:** `VG_TOKEN` set as an environment secret (an API key from Settings: `vg login` needs a person at a browser, and its access token lasts an hour). `VG_API_URL` defaults to prod; override for local/staging. `vg playtest run` needs only these — the decision model's key lives on the server.
- **Network:** egress allowed to `registry.npmjs.org` and the target API host.

## Tech Stack

- **Monorepo**: pnpm workspaces + Turborepo
- **Web app**: TanStack Start (React 19, Vite SSR) on Cloudflare Workers
- **Styling**: Tailwind CSS 4 + Base UI primitives
- **Backend**: oRPC, Drizzle ORM, Cloudflare D1 (SQLite)
- **Auth**: better-auth (manages user/session/account tables — don't modify directly)
- **Multiplayer**: PartyServer (Cloudflare Durable Objects)
- **Game hosting**: Cloudflare Worker + R2

## Structure

```
apps/
  web/         # Main web app (@repo/web)
  party/       # PartyServer for multiplayer (@repo/party)
  games/       # Cloudflare Worker serving user-uploaded games (@repo/games)
  cli/         # CLI tool (vibedgames — published to npm)
  zero/        # Autonomous agent that builds and runs a game (@vibedgames/zero)
  media/       # Worker + Containers running hosted asset recipes (@repo/media)
  openai-plugin/ # ChatGPT/Codex plugin manifest (plugin.json, mcp.json, assets/); `scripts/zip.ts` packs it with skills/
games/         # Bundled example games, one @repo/<name> package each (not platform code):
               # battle-arena, bonk-derby, crazy-waymo, farm, flappy-dragons, flockfort, kapow,
               # lunerfall, moba, pacman, paper-rush, pong, riftveil, showdown, skyreavers, starfall,
               # strikeforce, tetris, turbo-tackle
packages/
  contract/    # oRPC contract: zod inputs, outputs, OpenAPI meta (@repo/contract)
  service/     # oRPC implementation of the contract, better-auth, credits ledger (@repo/service)
  db/          # Drizzle schema + client (@repo/db) — source of truth for data model
  multiplayer/ # Shared multiplayer hooks (@vibedgames/multiplayer) — published to npm
  gamepad/     # Touch + physical controller input (@vibedgames/gamepad) — published to npm
  playtest/    # The playtest contract as types + publishers (@vibedgames/playtest) — published to npm
  animation-lab/ # The `?viewer=1` clip viewer and motion checks (@vibedgames/animation-lab) — published to npm
  embed/       # What the example games share: wrapper bridge, pause menu, mute, saved settings, trailer (@repo/embed)
  asset-tools/ # Image + sprite-sheet logic behind `vg asset` (@repo/asset-tools)
  recipes/     # ffmpeg / Blender recipes, run by the CLI and the media container (@repo/recipes)
  evals/       # Agent evals: real Claude Code and Codex against a mock /mcp and vg (@repo/evals)
  smoke/       # What the example games' browser smokes share: polling, probes, a dev server (@repo/smoke)
  ui/          # Shared UI components (@repo/ui)
skills/        # The skills shipped to end users (44), one directory each
               # skills/* symlinked into .claude/skills/ by node scripts/skills-sync.ts
.agents/skills/ # practices-* skills: which upstream practice each convention follows, with the link
```

`@repo/*` = internal workspace packages. `@vibedgames/*` = published to npm.

### Contract-first API

`@repo/contract` is the single source of truth and `@repo/service` implements it; clients (`apps/web`'s browser code, the `vg` CLI) type against `@repo/contract`, and only server code imports `@repo/service`. Feature layout, bases, middleware and how `root-router.test.ts` holds them: `packages/contract/AGENTS.md`.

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

- **`vg` and `/mcp`**: a command that reaches the server and its tool call one procedure and share a name (`vg generate image`, `generate_image`). `packages/contract/src/surface-parity.ts` lists every command, its procedures and each exception with its reason (no tool, no command, a field with no flag), and tests in the contract and the CLI (`surface-parity.test.ts`) and on `/mcp` (`mcp.test.ts`) fail on a difference it does not explain or one that is gone. A new or renamed tool also changes the `/install/mcp` page and the command tables in `apps/cli/README.md`, which the CLI's test holds to the same list.
- **`/api/v1` and `/openapi.json`**: every procedure, straight from the contract (`openapi-spec.test.ts` holds it).
- **The site alone**: API keys, connected apps, invites and `/admin`, which need a browser session.
- **Our own tools, never `vg`**: `vg` is for people building games, so what only this repo's developers or admins need is a script here. `node scripts/net-check.ts <url>` measures the lag and jitter two players see in one of our games. `node scripts/add-cover.ts <slug> <video>`, `node scripts/add-reference.ts <path...>` and `node scripts/publish-reference.ts [--private] [<id...>]` fill the site's own shelves. All are in `apps/cli/scripts/`, which npm never gets. The server checks the admin role either way. The last three sign in as `vg` does: with an admin's `vg login`, or an admin's API key in `VG_TOKEN`. In a cloud session that key is a network secret for `www.vibedgames.com` and `VG_TOKEN` is any placeholder.
- **References** (prefabs, 3D models and captures) are rows of one D1 table, `reference`, with their files in R2, never files in this repo: `node scripts/add-reference.ts` uploads a new one in private and replaces a prefab or a model the library has at once; `node scripts/publish-reference.ts` lists the private ones, and publishes or hides them by id. `/admin/references` lists them all, and there an admin adds, edits, publishes and, only there, deletes any kind. Search matches words and, where Workers AI is bound (production and Previews, not local dev), meaning.
- **Credit** is bought and redeemed on the site and in `vg credits`, never over MCP (ChatGPT's app rules).
- **`@vibedgames/playtest`** publishes the `window` contract that `vg playtest` and the hosted check tools read, so a change to that contract changes both ends and the `playtest` skill.
- **`@vibedgames/animation-lab`** puts `window.__ANIMATION_LAB__` on a game's viewer page, and `vg animation` has one subcommand per call it drives, so a change to that API changes the command and the `animation-lab` skill.
- **`@vibedgames/multiplayer` and `@vibedgames/gamepad`** run inside a game and have no command or tool: what moves with them is their README and skill. `apps/party` is the server end of `multiplayer`'s protocol.
- **`vgz`** (`apps/zero`) runs `vg` and the skills rather than the API, so a renamed command or skill changes its `src/` and `agents/` too.
- **`skills/`**: a changed command changes every skill that cites it.

## Key Architectural Decisions

- **Games are untrusted user code.** Session cookies are host-only on the web host (`www.vibedgames.com`; `crossSubDomainCookies` stays off). Games on `{slug}.vibedgames.com` subdomains cannot access auth cookies. Nothing may frame the web host: a game is same-site with it, so a framed `/device` or `/oauth/consent` would arrive with the `SameSite=Lax` session. The web Worker's first request middleware (`apps/web/src/start.ts`, headers in `src/lib/security-headers.ts`) puts `Content-Security-Policy: frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin` on every response it renders, redirects included, and `Strict-Transport-Security` for the host alone over HTTPS; static assets are served before the Worker and carry none. The games Worker sends its own `frame-ancestors` (the web host, any `*.vibedgames.com` and localhost) so only the play view frames a game. Never weaken these boundaries.
- **`https://www.vibedgames.com` is the canonical web host; games sit beside it at `{slug}.vibedgames.com`.** The Worker answers both hosts and derives its origin (auth base URL, OAuth issuer and resources, signed URLs) from the request's `Host`, checked against better-auth's `allowedHosts` (`AUTH_ALLOWED_HOSTS` in `apps/web/cloudflare.config.ts`, one list per deployment; a host off the list throws), so tokens and cookies are bound to the host that issued them. A new hostname for web goes on that list first. `src/start.ts`'s request middleware 308s the apex to www except what `canonicalLocation` (`apps/web/src/lib/canonical-host.ts`) keeps there: `/api/*`, `/mcp`, `/.well-known/*`, and sign-in/consent pages carrying an authorize's `sig` — old `vg` installs saved the apex with apex-bound tokens, `fetch` drops `Authorization` across origins, and Stripe does not follow redirects. A game URL is built from a base URL with `gameOrigin` (`@repo/contract/games/game-origin`), which strips the `www.`; never `${slug}.${base.host}`. Defining `src/start.ts` replaces TanStack Start's default server-function CSRF middleware, so it lists `createCsrfMiddleware` itself.
- **Single active deployment per game.** No version history of the built files, no rollback. New deploy replaces old. R2 keys are `games/{gameId}/{deploymentId}/{path}` — immutable per deployment, enabling long cache (1yr) for assets and short cache (60s) for index.html.
- **Game source is Git, in Cloudflare Artifacts; hosting stays on R2.** Each game has one repo (`game-{gameId}` in the `ARTIFACTS_NAMESPACE`), and every publish commits to `main`: the project archive `vg deploy` uploads, else the published files. The Worker writes the objects and the pack itself and pushes over smart HTTP (`packages/service/src/source/`), sending only what the parent tree lacks, so no git binary or local install is involved. Commits always name `Vibedgames <deploy@vibedgames.com>`, never the person, since a fork carries them. A game is remixable unless its owner turns it off (new games start remixable, a fork starts as its original is; the column's database default stays `false` so the push is an `ADD`, and `claimGame` sets it). A remixable game lets anyone read the commit the game points at (`game.source_commit`) through `/api/games/{slug}/source/{commit}/{path}`, and a private game's owner reads it on URLs `games.source` signs. That route never returns history and never renders: only raster images are inline, everything else is an `attachment` under `sandbox`. `games.fork` is Artifacts' shallow fork: one commit, no history, into the forker's new private game, recording `forked_from_id`. Repo tokens are never handed out, since a read token sees every commit. Without `ARTIFACTS_ACCOUNT_ID`/`ARTIFACTS_API_TOKEN` (local dev) publish skips the commit and `source`/`fork` answer 412.
- **`vg login` is OAuth device authorization (RFC 8628).** Details: `packages/service/AGENTS.md`.
- **better-auth keys an account by `(providerId, accountId)`.** Details: `packages/db/AGENTS.md`.
- **Never regenerate the auth schema with `@better-auth/cli`.** Edit `drizzle-schema-auth.ts` by hand; why: `packages/db/AGENTS.md`.
- **Declare uniques as named unique indexes, never `.unique()`, and keep the composite PK named `deployment_file_pk`.** Otherwise drizzle-kit recreates the table and D1 cascades the drop through every child; refuse a `db:push-remote` plan that recreates a table. Details: `packages/db/AGENTS.md`.
- **Every branch gets a Cloudflare Worker Preview of web from Workers Builds.** web builds a Preview per branch (`npx cf previews deploy`, named for the branch; Workers Builds accepts only a Preview command that invokes it), and Cloudflare posts its URLs on the PR and deletes it with the branch; the dashboard settings are in Deploys below. Previews inherit no bindings: each `cloudflare.config.ts` binds, when `isPreview`, `vibedgames-preview` (D1) and `vibedgames-games-preview` (R2) by name, and web's Preview command pushes the branch's schema to that database first. PR code never reaches prod D1 or the prod bucket. party and games build no Previews (why: Deploys). Preview secrets live in each Worker's Previews Base settings (**Settings** → **Variables and secrets**, Previews Base), not in GitHub.
- **Multiplayer is host-authoritative, last-write-wins.** No conflict resolution. First player becomes host; if host leaves, reassigns. Good for turn-based and host-controlled games. Real-time feel comes from the SDK's netcode helpers, never a hand-rolled throttle or lerp. `FixedRate` drives send clocks. `Interpolator` renders remotes from sender-stamped updates. A guest's own body is predicted locally and corrected by `Reconciler`. Intents go to the host only, and the host handles its own locally. The party server relays a host's `state_patch` (path ops: the leaves that changed) to everyone but the host. Beyond relaying, the server runs only game-agnostic room services: server time (`serverNow()`, the timebase every stamp uses), first-come claims, ordered input ticks for lockstep/rollback, radius interest filtering, player-state limits, persistence of shared state and claims, host-set room locks and meta, and lobbies (`VgLobby`) that list the rooms naming them and quick-match players into the fullest open one. No back-compat in this protocol: SDK and server ship together, and a game that changes its own wire format versions its room ids.
- **One copy of the skills, served three ways.** `skills/` is the only place a skill is edited. `/mcp` serves it over MCP's skills extension (how Claude and the Claude directory connector get skills; there is no Claude Code plugin or marketplace); `/.well-known/agent-skills/index.json` lists it as an Agent Skills discovery index (`apps/web/src/lib/agent-skills.ts`: a skill that is `SKILL.md` alone as `skill-md`, any other as a `.tar.gz` of its directory, dated the epoch so every isolate builds the bytes its digest names), which `vg init --skills` and `vg update` install from, checking each digest (`apps/cli/src/lib/skills-install.ts`); and `pnpm build:openai-plugin [out.zip]` packs it with the OpenAI-only manifest in `apps/openai-plugin/` (`plugin.json`, `mcp.json`, `assets/`) into the zip the ChatGPT and Codex directory takes, because that listing counts only skills inside the zip: `plugin.json` at the zip root, `vibedgames-<version>.zip` by default. uicapsule's plugin zip follows the same contract, so keep it stable. The directories' checks allow only Markdown, text, JSON, YAML and raster images in a plugin, so skills ship no scripts: their tools are `vg asset <tool>` and `vg playtest <test>` (`apps/cli/src/commands/asset.ts`, `playtest-tests.ts`), with the Python ones and the tilemap editor's HTML in `apps/cli/assets/`. A skill never fetches or runs code from outside the package either (ChatGPT's plugin review flags it): `image-to-threejs`'s pipeline is img2threejs vendored into `apps/cli/assets/rebuild-object/` and run as `vg asset rebuild-object <step>`. Never edit it there: re-run `pnpm -F vibedgames vendor:rebuild-object <checkout>`, which copies it, rewrites every command it prints to a `vg` step and writes `steps.json`, then re-check the skill's `references/spec-contract.md` against the new version.
- **`vg` publishes as one esbuild bundle with no dependencies.** A runtime dependency of the CLI goes in `devDependencies`. Details: `apps/cli/AGENTS.md`.
- **`vg distribute` packages a build for everywhere that is not Vibedgames, and never uploads.** Details: `apps/cli/AGENTS.md`.
- **A game tells the wrapper from any other frame by `window.name`.** The play view names its iframe `WRAPPER_FRAME_NAME` (`@repo/embed`), and `isEmbedded()` is true only there. A portal frames the same build and speaks none of the pause protocol, so "framed" alone must never be read as "the wrapper's Pause button is there".
- **The party Worker drains rooms on deploy and keeps its namespace's storage.** cf sends no `code_update_strategy`, so `apps/party/cloudflare.config.ts` sets `deferred` with a 5-minute `max_delay` on production (a Preview refuses that metadata and has no live rooms). `VgServer`'s live namespace came from wrangler's v1 `new_classes` migration and stays `legacy-kv`; new namespaces (`VgLobby`, every Preview) are SQLite-backed, and both serve the key-value and alarm APIs the rooms use.
- **The legal pages are checked against the code.** `apps/web/src/content/privacy.ts` and `terms.ts` follow General Legal's templates, kept only where true of Vibedgames; a change to what the platform collects, keeps or sends changes the privacy page in the same commit.
- **Deploy on push to main, from Cloudflare Workers Builds.** Each platform Worker is Git-connected and deploys its own package script (`pnpm -F @repo/<app> run deploy`) when its watch paths change, so Actions minutes go only to CI. Never run `cf deploy` locally. Changed example games (`games/*`, plus anything downstream of a changed package) are not Workers: `.github/workflows/deploy-games.yml` deploys them through `vg deploy`, authenticated by the `VG_TOKEN` repo secret — an API key from Settings — once the Workers Builds of the same commit have finished, when party changed.
- **Signup is open; credit is bought or redeemed.** Details: `packages/service/AGENTS.md`.
- **App-directory reviewers sign in with a fixed code; MCP never sells or redeems credit.** Nothing `/mcp` serves, the skills included, says how to buy or redeem credit; keep it that way. Details: `apps/web/AGENTS.md`.
- **Per-user generation credits (micro-USD ledger).** Never bypass the gate or write ledger rows outside `packages/service/src/credits/`. Details: `packages/service/AGENTS.md`.
- **Plain-JS 3D processing runs wherever the caller is, free: in the CLI with nothing installed, in the web Worker for the API and MCP (`vg asset inspect-model|optimize`, `asset.inspectModel|optimize`, `asset_inspect_model|asset_optimize`).** Details: `packages/recipes/AGENTS.md`.
- **Anything that needs ffmpeg, Blender or a browser is a recipe: local when the tool is installed, else a metered container (`vg asset <recipe>`, `asset_<recipe>` tools, `asset.<recipe>` procedures).** Details: `packages/recipes/AGENTS.md`.
- **Playtest decisions go through TypeSafe Jev (internal only).** `vg playtest run` lets a model play a game. The loop runs _inside the game's page_ (`apps/cli/src/lib/playtest/agent.ts`, injected as source): several times a second it reads `__GAME_DIAGNOSTICS__`, POSTs to `/api/playtest/decide` and holds the answer as real input, with an optional per-frame `reflex` from the game's `window.__GAME_PLAYTEST__` manifest for fast games. Every decision also asks a `score` question — the model's own 0–1 read of progress towards the goal — which the report carries as `decisions.progress`; it is advisory, never a gate. That endpoint is cross-origin and cookie-blind by design — the page is untrusted user code — and honours only a 15-minute HMAC token minted by `playtest.session` for that run (`packages/service/src/playtest/session-token.ts`, signed with `BETTER_AUTH_SECRET`). The server holds `TYPESAFE_API_KEY` and forwards exactly one System One request shape — state plus typed questions — so neither the token nor the key can be used for anything else. Not metered: a run costs a fraction of a cent, and the per-call caps (64 KB state, 32 questions) bound it. `games/pong` is the reference manifest, reflex included. **The globals are the contract; `@vibedgames/playtest` (`packages/playtest`) only types and publishes them** — a game may set them by hand, and the CLI never depends on the package.
- **Media goes through fal (internal only).** `vg generate` exposes the media commands (`image`, `video`, `3d`, `music`, `sound`, `speech`, `remove-background`) and `run`, `models`, `schema`, `upload`, `pricing`, `status`, `docs`. The server holds `FAL_API_KEY`; the CLI proxies through the API. fal is a gateway to OpenAI, Veo, Sora, Kling, Flux, ElevenLabs, Retro Diffusion, etc. — there's no per-provider routing. **End-user-facing surfaces (the `vg generate` CLI help and the skills under `skills/`) must not name fal as a brand.** To the user this is just a CLI that generates assets; "fal" stays an implementation detail. The one exception is model endpoint IDs: they're passed through verbatim (e.g. `fal-ai/flux/dev`, `bytedance/seedance-2.0/...`), exactly as the upstream API expects — the CLI does no id rewriting. Keep branding out of prose and help text, but never alter an endpoint ID.
- **Vibedgames is an OAuth 2.1 authorization server (`@better-auth/mcp`'s `mcp()`, built on `@better-auth/oauth-provider`), for MCP connectors and any app acting for a person.** Details: `packages/service/AGENTS.md`.
- **`/mcp` is the platform as MCP tools, bearer-only (OAuth token or API key).** Details: `apps/web/AGENTS.md`.

## Local development

The dev Worker (`pnpm dev:web`, http://localhost:5173) binds to a **local** Miniflare D1 — separate from prod, isolated, starts empty. Schema management is `drizzle-kit push` (TS schema is the source of truth, no SQL migration files). Following the fleet convention: `db:push` and `db:studio` target the local D1 via `drizzle.config.local.ts` (which resolves the Miniflare SQLite path); `db:push-remote` is the only command that reaches prod, and the only one that reads `.env.production.local`.

Schema workflow: edit `packages/db/src/drizzle-schema*.ts` → `pnpm db:push` (local) / `pnpm db:push-remote` (prod). No migration files. Re-run `pnpm db:seed-local` anytime (idempotent); re-run `db:push` after schema changes, and restart `dev:web` if a change doesn't show.

**Bytes reach R2 through the binding, cover videos aside.** `signUploadUrl` and `signDownloadUrl` (`packages/service/src/storage/signed-urls.ts`) mint `/api/upload` and `/api/download` URLs on the request's own host, HMAC-signed with `BETTER_AUTH_SECRET`; the routes stream to and from `GAMES_BUCKET`. So local dev always lands in Miniflare, a Preview in the preview bucket, and a caller (the CLI, an agent's shell) only ever reaches our host. The one exception is `games.cover`: with `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` set (production only, a key for that bucket alone) it signs a URL straight to R2 (`signDirectUploadUrl`), and without them it falls back to `/api/upload`. A cover sits at `games/{gameId}/cover/` beside the deployments, so no deploy removes it, and deleting the game does. Files that pass between steps (`generate.upload`, and every output of a hosted job or an asset step) are kept 14 days under `files/` (`KEEP_DAYS` in `@repo/contract/keep-days`, which the lifecycle rule repeats) and served at `https://www.vibedgames.com/files/{uuid}/{name}`, public but unguessable, so a model on fal can read them (`packages/service/src/storage/stored-files.ts`). Our own Workers read them from the bucket, never by URL: a Worker's `fetch` of its own zone skips Worker routes. Only what a model makes stays on fal, so a fal outage or an empty fal balance stops generation alone. On a local dev server those URLs are on `localhost`, which fal cannot reach: try an uploaded model input on a Preview. A request is capped by the Worker's 100 MB body limit; deploy files are 10 MB each.

## Agent evals

`node packages/evals/src/run.ts` (`packages/evals`) checks what an end user's agent does with Vibedgames: it runs each case in `src/cases.ts` through the maintainer's own `claude -p` and `codex exec` logins, in a fresh temp project, and grades what was called. Run it before shipping a change to tool descriptions, server instructions, skills or `vg` commands; it is local only, not CI, because each run spends real model usage (about $0.15 per short Claude case). How it works (modes, the mock `/mcp`, grading, host isolation, `long` cases): `packages/evals/AGENTS.md`.

## Rules that matter

- **Never `cf deploy` locally.** A push to `main` deploys, through Cloudflare Workers Builds (below).
- **`vg deploy` against the dev Worker stays local.** Upload and download URLs are signed `/api/upload` / `/api/download` URLs on the request's own host, streamed through the `GAMES_BUCKET` binding (`packages/service/src/storage/signed-urls.ts`), so bytes land in the Miniflare bucket whether you address it as `localhost` or `127.0.0.1`.
- **Never write to remote D1.** Three commands reach production, each prints its plan and waits for a typed `yes`, and agents are denied all of them (`*push-remote*`, every `cf d1` command, and `--remote` on `wrangler`, `create-admin`, `create-invite` and `d1-execute`, in `.claude/settings.json`; `cf` reaches the remote resource unless given `--local`, and local D1 never goes through it): `pnpm db:push-remote` (the schema; the only one that reads `.env.production.local`), and `node scripts/create-admin.ts … --remote` and `node scripts/create-invite.ts … --remote`, which hand `packages/db/d1-execute.ts` a batch of statements whose values are bound parameters (`cf d1 query --batch`), never text inside the SQL; it refuses `--remote` when stdin is not a terminal, and a SQL file (`--file`, the seed) only ever runs locally. `/admin` creates users and credit codes without either script. `pnpm -F @repo/db push:preview` reaches the preview database, from Workers Builds. `pnpm db:push`, `db:studio`, `db:seed-local` and `db:local` are local-only.
- **The auth client throws on failure** (set once, in `apps/web/src/auth/client.ts`), so wrap a call in `useMutation` and show `authFailureOf(error).message` (`#/auth/auth-failure.ts`); per-call `fetchOptions` fail lint.
- **Every mutation invalidates exactly the query keys it touches**, in its own `onSuccess`. There is no blanket invalidation in the query client; if a write should refresh a list, say so at the call site.
- **Follow the upstream guide, and record it.** A convention here follows a tool's own documented practice. The `practices-*` skills (`.agents/skills/`, one per area: development, tooling, cloudflare, drizzle, better-auth, orpc, tanstack-start, ui, testing) say how this repo does each thing and link the public page it follows; they load when you work in that area. Read the linked page before building, since the link is the source of truth. Adding or changing a convention means adding or changing its row in the same commit. No row without a link.
- **No `any`, no non-null `!`, no `as` casts. Kebab-case filenames.** Make illegal states unrepresentable.
- **Package walls are lint-enforced** (`no-restricted-imports` overrides in `oxlint.config.ts`). `@repo/contract` imports neither `@repo/db` nor `@repo/service`, nor a Node built-in outside its tests: it ships to browsers and the CLI bundle. `apps/cli`, `apps/party` and `packages/ui` import neither. `apps/web` imports `@repo/db` only in `src/auth/server.ts`, where the D1 binding arrives per request and becomes the client it hands `@repo/service`. `apps/games` may: it is a Worker with its own D1 binding that reads one row per request and runs no procedure.
- **Node runs the TypeScript.** Scripts and tests run on plain `node` (`node file.ts`, `node --test`, spawned children included): no tsx, no loader, no build step. Type stripping resolves nothing for you, so an import names the file: relative and `#/` imports carry `.ts`/`.tsx` in every workspace (`import/extensions` and `tsrs` enforce it) and syntax must be erasable. Node-run workspaces extend `@kyh/tsconfig/node.json`; web and zero extend `base.json` and set `erasableSyntaxOnly` and `verbatimModuleSyntax` themselves. The published packages (`multiplayer`, `gamepad`, `playtest`, `animation-lab`) build with that config too, so `rewriteRelativeImportExtensions` emits `.js`. The games follow the same rule: their Vite sources import with `.ts` extensions (`allowImportingTsExtensions`, `erasableSyntaxOnly`, `verbatimModuleSyntax`), so their `tools/` and tests run on plain `node` too. Node has no `import.meta.env`, so a module a tool reaches reads it lazily or, as crazy-waymo does, through a `#vite-env` subpath import whose `node` condition stands in for Vite.
- **`#/` subpath imports, never tsconfig `paths`.** An alias is `"#/*": "./src/*"` in the workspace's `package.json` `imports` (`apps/web`, `packages/ui`); code imports `#/lib/doc.ts`, `#/components/x.tsx`. Node, TypeScript, Vite, knip and the shadcn CLI all read that one map. Code in another workspace goes through that package's `exports` (`@repo/ui/components/button`). `#/` needs Node 24.14 / 25.4+ and TypeScript 6.0+ ([Node: subpath imports](https://nodejs.org/api/packages.html#subpath-imports), [shadcn: package imports](https://ui.shadcn.com/docs/package-imports)).
- **JSX stays out of Node-run paths.** Node runs no `.tsx`. A test imports only `.ts` modules, so logic a component needs lives in a `.ts` beside it (`toast` comes from `@repo/ui/components/toast-queue`, not the `toast.tsx` component). Zero's TUI is plain TypeScript on [tui](https://github.com/vercel-labs/tui), so its scripts run `src/index.ts` on `node`; what it publishes is a [scriptc](https://scriptc.dev) native build per platform (`pnpm -F @vibedgames/zero build:native`, cross-compiled with zig, checked on every PR by `zero-native.yml`) behind a launcher that falls back to an esbuild bundle (`build:npm`). scriptc compiles no default import, no `Intl` on most targets and no package that patches builtins, so Zero keeps to that subset (its README, Building the publishable CLI). Nothing renders a component under test, so there is no vitest; add it, beside `node:test`, only for a test that must.
- **`apps/web/src/routeTree.gen.ts` is committed**, as TanStack Router asks. The dev server and the build rewrite it when a route file changes; commit that change with the route. It is excluded from lint and format.
- **Render dates through `apps/web/src/lib/format.ts`.** The Worker renders in UTC and the browser doesn't; an unpinned `toLocaleDateString()` is a hydration mismatch.
- **Games are untrusted user code.** See Key Architectural Decisions.

## Deploys

Each platform Worker is connected to this repo with Cloudflare Workers Builds (the Worker → **Settings** → **Builds**). A push to `main` builds and deploys production; a push to any other branch builds a Worker Preview of web, named for the branch, whose URLs Cloudflare posts on the PR beside its check run. Only web builds Previews. web and party are on Worker Previews (Cloudflare's one-way switch from the old branch builds is done for both), but party's preview builds are off: web never connects to party and every deployed game dials `https://party.vibedgames.com`, `@vibedgames/multiplayer`'s default host, so nothing would reach a party Preview; its integration tests in CI cover it. Nothing deploys a Worker from GitHub Actions. Production runs package scripts; the Preview command must invoke `npx cf previews deploy` itself (the dashboard's default needs a Wrangler file, which this repo has none of), so it spells out what web's `deploy:preview` script runs. Keep the two in step. The dashboard holds only these:

| Setting                     | `vibedgames-web`                                                                                                                                  | `vibedgames-party`                                              | `vibedgames-games`                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Root directory              | `/`                                                                                                                                               | `/`                                                             | `/`                                                                                        |
| Build command               | `pnpm turbo run build --filter=@repo/web^...`                                                                                                     | `pnpm turbo run build --filter=@repo/party^...`                 | `pnpm turbo run build --filter=@repo/games^...`                                            |
| Deploy command              | `pnpm -F @repo/web run deploy`                                                                                                                    | `pnpm -F @repo/party run deploy`                                | `pnpm -F @repo/games run deploy`                                                           |
| Preview command             | `pnpm -F @repo/db push:preview && cd apps/web && npx cf previews deploy`                                                                          | off: nothing connects to a party Preview (see above)            | off: it routes by `{slug}.vibedgames.com`, so a Preview URL has no slug and serves nothing |
| Build watch paths (include) | `apps/web/*`, `packages/contract/*`, `packages/db/*`, `packages/embed/*`, `packages/recipes/*`, `packages/service/*`, `packages/ui/*`, `skills/*` | `apps/party/*`, `packages/contract/*`, `packages/multiplayer/*` | `apps/games/*`, `packages/contract/*`, `packages/db/*`                                     |

Every Worker also watches `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` and `turbo.json`: the watch paths are each Worker's workspace dependencies (`pnpm turbo ls --filter=@repo/<app>...`), so a package added to one is added there too. web also watches `skills/*`, which it bundles and serves: without it a change to skills alone never goes live. `run` matters: `pnpm deploy` is pnpm's own command. The build command builds the workspace packages only; `cf deploy` and `cf previews deploy` build the Worker itself (a Preview with `isPreview`, which binds `vibedgames-preview` and `vibedgames-games-preview`). Node comes from `.node-version` (Workers Builds reads it, or a `NODE_VERSION` build variable; it does not read `engines`), pnpm from `packageManager`.

- **API token**: all four use the account token `Workers Builds - 2026-04-11`, which needs Workers Scripts, Workers Routes, D1 and Workers R2 Storage, each Edit: a Preview binds its database and bucket by name. A token Workers Builds generates fresh may lack D1.
- **Build variables, web's Previews only** (Builds → **Previews Base**): `CLOUDFLARE_ACCOUNT_ID` (a variable) and `CLOUDFLARE_D1_TOKEN` (an encrypted secret, D1 Edit), for `pnpm -F @repo/db push:preview`, which pushes the branch's schema to `vibedgames-preview` with `--force` before the Preview deploys. Production needs none: its schema is `pnpm db:push-remote`'s, by hand.
- **Runtime secrets** stay on each Worker, not in Builds: production's with `cf workers secrets update <NAME> --worker vibedgames-web --type secret_text`, never in the dashboard (below), every name web's `cloudflare.config.ts` declares with `bindings.secret()`; a Preview's in **Settings** → **Variables and secrets** with the Previews Base toggle (cf has no command for Previews Base secrets), the same names, with `OAUTH_PROXY_SECRET` equal to production's.
- **A dashboard edit to web's Worker, a secret included, blocks its next deploy.** `cf deploy` then compares the Worker with the config and, in CI, aborts on a difference, and one never goes away: Cloudflare returns `environment: "production"` on the `MEDIA_JOBS` binding, which the config cannot declare ([workers-sdk#16167](https://github.com/cloudflare/workers-sdk/issues/16167)). To clear it, read the diff in the build log, copy anything real into the config, then set the Deploy command to `pnpm -F @repo/web exec cf deploy --force`, retry the build (a retry takes the current settings) and put the command back. `--force` stays out of the `deploy` script: it also skips the checks for a traffic split and for changes made through the API.
- **Media builds its three container images with Docker** inside `cf deploy`, before it uploads the Worker (the build command bundles the container's server and copies the built CLI, `apps/cli/dist`, that the tools image runs for the `tool` recipe and the browser image for the `playtest-*` recipes; `vibedgames` is a dev dependency of `@repo/media` only so turbo builds it first), watching `apps/media/*`, `apps/cli/*`, `packages/asset-tools/*`, `packages/contract/*` and `packages/recipes/*`, and web's production binds it as `MEDIA_JOBS`, so connect and deploy `vibedgames-media` before web's first deploy that carries the binding. Its build command keeps the trailing `...` without `^`: `@repo/media`'s own `build` writes the container server the images copy.
- **Web's production deploy also applies the R2 lifecycle** (`apps/web/infra/r2/vibedgames-games.lifecycle.json`) after `cf deploy`, with `cf r2 buckets lifecycle replace`: it replaces the bucket's rules whole, so applying it every deploy is applying it when it changes.
- **A Preview goes with its branch** once GitHub deletes the merged head branch (the repo's "Automatically delete head branches"), and it builds on every push, red or green: it never reaches the production database or bucket.

The example games are not Workers: `.github/workflows/deploy-games.yml` runs `vg deploy` for each one a push to `main` changed, with the `VG_TOKEN` repo secret, after every Workers Build of the same commit when the party Worker changed too (a check run's name is Cloudflare's, so it waits on all of them). To retry a failed deploy or redeploy games no push touched, run it by hand: `gh workflow run deploy-games.yml -f games="farm moba"` (empty `games` deploys every one).

## Common Commands

Root `package.json` commands are the main ones for development: `bootstrap`, the builds, the checks, `smoke`, `e2e`, `db:*`, and a `dev:*` per app and example game. Anything else runs as its own file (`node scripts/<file>.ts`) or through its workspace (`pnpm -F <package> <script>`): don't add an alias for it. A script we run by hand lives in the root `scripts/`; a workspace's own `scripts/` holds only what its `build` or `dev` runs, or what makes its files.

```bash
pnpm dev                                        # Run all (web, party, games worker, CLI watch build, db studio; excludes example games)
pnpm dev:web                                    # Run web only
pnpm dev:party                                  # Run party server only
pnpm dev:games                                  # Run games worker only
pnpm dev:cli                                    # Watch-rebuild the vg CLI
pnpm dev:<game>                                 # Run one example game (any folder in games/)
pnpm build                                      # Build all packages
pnpm typecheck                                  # Type check all
pnpm lint                                       # Lint all (oxlint)
pnpm lint --type-check                          # the same plus type errors: the quick check while editing; run typecheck once on a fresh clone first
pnpm lint:fix                                   # Lint + fix
pnpm test                                       # Run all tests (scripts/, then turbo run test)
pnpm format                                     # Format check (oxfmt --check)
pnpm format:fix                                 # Format + write
pnpm knip                                       # Unused files, dependencies and exports
pnpm db:push                                    # Push schema to local D1 (Miniflare file)
pnpm db:push-remote                             # Print the plan, then push schema to prod on a typed yes (.env.production.local)
pnpm db:studio                                  # drizzle-kit studio on the local D1
pnpm db:seed-local                              # Seed local dev identity (packages/db/d1-execute.ts seed.sql)
pnpm db:local                                   # push-local + seed-local (one-shot local DB setup)
pnpm bootstrap                                  # .env from .env.example, init local D1 once, db:push + db:seed-local (--yes: no prompt)
node scripts/sign-in-code.ts                    # Print a fresh sign-in code for user@vibedgames.com (or the email given)
node scripts/create-admin.ts                    # Insert an admin user (local D1; --remote asks first)
node scripts/create-invite.ts                   # Mint credit codes (local D1; --remote asks first)
node scripts/dogfood.ts                         # Link local vg CLI + sync skills
node scripts/dogfood-reset.ts                   # Unlink local vg CLI
node scripts/skills-sync.ts                     # Symlink skills/* into .claude/skills/ and check cross-skill references
pnpm build:openai-plugin                        # Zip apps/openai-plugin with skills/ for the ChatGPT/Codex directory ([out.zip])
node scripts/trailer-capture.ts                 # Capture trailer shots from one example game
pnpm verify                                     # typecheck + lint + format + knip + test (run before every push)
pnpm smoke                                      # Drive a running dev:web end to end: code sign-in, auth.me, credits, token, /mcp + MCPJam conformance (CI runs it)
pnpm e2e                                        # Drive web flows in Chromium against dev:web, evidence in .evidence/ (--list, <flow>, --all)
node packages/evals/src/run.ts                  # With dev:web running: drive local claude + codex through the eval cases (--help)
```

## Map

- `apps/web` — the platform app (routes, auth, oRPC handler) · `apps/party` — multiplayer DO · `apps/games` — R2 game server · `apps/cli` — the published `vg` CLI · `apps/zero` — Node orchestrator with a tui dashboard · `apps/openai-plugin` — the ChatGPT/Codex plugin manifest and its zip script
- `packages/contract` — the oRPC contract: inputs, outputs, OpenAPI meta · `packages/service` — its implementation: routers, auth config, credits ledger · `packages/db` — Drizzle schema (source of truth for the data model) + `seed.sql` · `packages/ui`, `packages/multiplayer`, `packages/gamepad`, `packages/playtest`, `packages/animation-lab`, `packages/embed`, `packages/asset-tools` (the image logic behind `vg asset`) · `packages/evals` — agent evals (`node packages/evals/src/run.ts`) · `packages/smoke` — helpers the example games' browser smokes share
- `games/*` — bundled example games, not platform code
- `skills/*` — the skills shipped to end users; symlinked into `.claude/skills/` by `node scripts/skills-sync.ts`
- `.agents/skills/practices-*` — the upstream practice behind each convention, with its link; symlinked into `.claude/skills/` by hand, and left alone by `node scripts/skills-sync.ts`
- `/llms.txt`, `/.well-known/agent-skills/index.json` — machine-readable surfaces served by the web app
