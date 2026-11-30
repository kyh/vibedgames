# AGENTS.md

**vibedgames** is an infrastructure platform for deploying, hosting and adding multiplayer to browser games: build a game locally, `vg deploy` it, and it is served at `{slug}.vibedgames.com`. The web app is the central hub for discovering and playing games. The stack is a pnpm/Turborepo monorepo — TanStack Start (React 19 + Vite SSR) on Cloudflare Workers, oRPC + Drizzle on D1, better-auth, PartyServer on Durable Objects, R2 for game bundles.

This is the one instruction file for every coding agent, meant to be **run**, not just read. Claude Code, Codex and the rest all load `AGENTS.md`, here and in the workspace directories that carry their own. Don't add a `CLAUDE.md`: Claude Code then reads that file instead of this one.

**The primary user of the `vg` CLI is a coding agent, not a human.** A human prompts their agent ("build me a bomberman game"), and the agent uses `vg` + the bundled skills to scaffold, generate assets, add multiplayer, and deploy. Optimise CLI UX accordingly: machine-readable output (`--json`), self-describing errors, deterministic exit codes, skills that document the exact commands the agent should run. Friction that a human would tolerate ("now open this URL...") blocks an agent.

## Quickstart (headless)

```sh
pnpm install && pnpm bootstrap --yes   # .env, local D1 schema, seeded logins
pnpm dev:web                           # http://localhost:5173
```

`pnpm bootstrap` (`scripts/bootstrap.ts`) copies `.env.example` to `.env` if there is none, boots the dev Worker once if the local Miniflare D1 does not exist yet (`packages/db/drizzle.config.local.ts` resolves the SQLite file out of `apps/web/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/`, which only the dev Worker creates) and stops it again, then runs `pnpm db:push` and `pnpm db:seed-local`. Everything it touches is local: it never reads `.env.production*` and never reaches the remote D1. It is idempotent — re-run it any time, and after every schema change. Without `--yes` it asks once before starting, unless stdin or stdout is not a TTY.

Liveness: `curl -s -o /dev/null -w '%{http_code}' localhost:5173/auth/login` → `200`. (`/` answers `307` — it redirects to a featured game — so don't use it as a health check.)

## Environment

One file, two consumers. Everything lives in the repo-root `.env`; template is `.env.example`.

| Consumer                                         | Reaches it via                                                  | Holds                                                                                                         |
| ------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| drizzle-kit, the cf CLI                          | `process.env`, loaded by each package's `with-env` (dotenv-cli) | `CLOUDFLARE_ACCOUNT_ID` / `_DATABASE_ID` / `_D1_TOKEN` / `_API_TOKEN`                                         |
| the dev Worker, via the Cloudflare `env` binding | `bindings.secret()` in `apps/web/cloudflare.config.ts`          | `BETTER_AUTH_SECRET`, `FAL_API_KEY`, `TYPESAFE_API_KEY`, `STRIPE_*`, `GITHUB_*`, `GOOGLE_*`, `RESEND_API_KEY` |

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

Sign-in is a six-digit code emailed to the address (better-auth `emailOTP`), never a password, and the same form signs a new address up. `pnpm sign-in-code [email]` (default `user@vibedgames.com`) writes a fresh code for it into the local D1 and prints it, so no inbox or log is needed; it never touches a remote database.

Five sample games are seeded onto the admin account, so `/home` is non-empty when signed in as `admin@vibedgames.com`, and they show up under Users in `/admin`. (The games themselves are served from the live prod subdomains; only the D1 rows are local.) `/` and `/discover` never read D1 — they render the hardcoded `featuredGames` array in `apps/web/src/components/game/data.ts`, so re-seeding cannot change them.

Headless auth without a browser:

```sh
# CLI — overrides the saved login without clobbering ~/.config/vg/auth.json
VG_API_URL=http://localhost:5173 VG_TOKEN=dev-local-session-token-0000000000 vg whoami

# raw oRPC — POST only; GET is not a supported method and 404s
curl -s -X POST 'http://localhost:5173/api/orpc/deploy/list' \
  -H 'Authorization: Bearer dev-local-session-token-0000000000' \
  -H 'content-type: application/json' \
  -d '{"json":{}}'

# the same procedure over REST (plain JSON, described by /openapi.json)
curl -s -X POST 'http://localhost:5173/api/v1/deploy/list' \
  -H 'Authorization: Bearer dev-local-session-token-0000000000'

# the same procedure as an MCP tool (Streamable HTTP; tools/list needs no credential)
curl -s http://localhost:5173/mcp \
  -H 'Authorization: Bearer dev-local-session-token-0000000000' \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"deployments","arguments":{}}}'

# a real session cookie, for handing to a browser context
curl -s -i -X POST http://localhost:5173/api/auth/sign-in/email-otp \
  -H 'content-type: application/json' -H 'Origin: http://localhost:5173' \
  -d "{\"email\":\"user@vibedgames.com\",\"otp\":\"$(pnpm --silent sign-in-code)\"}" | grep -i set-cookie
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

Everything here is local and disposable — Miniflare D1/R2, seeded logins, headless browsers, no production access. Run it, fix failures your change caused, rerun what it touched, and do not stop to ask between steps. A change is done when this gate is green **and** the surface it touched has been driven once (a game via `vg playtest`, the web app via the recipe below); a first implementation that has not been run is not done.

Static gate — before a commit:

```sh
pnpm verify   # typecheck · lint · format · test
```

**Lint is a clean gate.** `oxlint.config.ts` extends the ultracite presets (`ultracite/oxlint/core`, `react`, `anti-slop`, `landmines`); every rule is an error, `lint` fails on the first one, and it is type-aware (`options.typeAware`, run by the `oxlint-tsgolint` devDependency), so a file no tsconfig covers lints as `any` and fails. Fix the code, don't add config overrides or `oxlint-disable` comments; when a rule is genuinely wrong for a line, a `// oxlint-disable-next-line rule -- why` needs a stated reason. Landmines bans prose comments (TSDoc on exported API, functional directives and a single-line `// WARNING:` for a recurring footgun stay; rationale goes in the PR or here), annotated return types (pin a contract on the variable, `const f: (a: A) => T = (a) => …`, or with `satisfies`), test doubles (talk to a real local server through a base-URL override, as `packages/service/src/upstream.test-utils.ts` does; for a host that can't be overridden, MSW intercepts it, as `cimd-fetch.test.ts` and `inline-files.test.ts` do), fixed sleeps (wait on a fence or event), and tests away from their module (a test with one owning module sits beside it or in its `test/` directory). The deliberate exceptions, each for a reason:

- `no-use-before-define` ignores functions and variables: scripts read entry point first, helpers below, and a reference inside a function body runs after the module has evaluated, so only same-scope use (a real TDZ error) fails.
- `typescript/consistent-type-definitions` is off for the games' JSON payload modules (`jsonPayloadModules`): a type alias gets an implicit index signature and an interface never does, and those payloads are handed to JSON-shaped index-signature types; `[key: string]: unknown` on an interface would admit any key. Outside `games/` the consuming boundary is generic over the payload instead.
- `games/strikeforce/src/core/strikeforce-core.js` is ignored: a de-minified bundle vendored whole, whose `[net]` hooks are the only hand edits; the TypeScript around it is linted.
- The generated `**/scripts/_lib/**` bundles are ignored: `pnpm --filter @repo/asset-tools build` writes them from `packages/asset-tools`, whose TypeScript is linted.
- `typescript/no-floating-promises` treats `node:test`'s `describe`/`it`/`suite`/`test` as safe to leave unawaited.
- `no-fixed-sleep` allows one sleep in `apps/party/test/integration.test.ts`: the restart test waits out the server's persist debounce, which sends no signal when it fires.

`pnpm test` runs each workspace's own suite: the `vg` CLI's units, the sims and smoke checks in all fourteen example games, `apps/web`'s content-negotiation / structured-data / page-content / OpenAPI / oRPC-handler units, the games and party workers under workerd, and the packages' units. Nothing in `verify` renders a web route, drives a browser or runs a procedure against a database (`packages/service`'s suites stop at middleware, auth config, and the generate and playtest proxies against a local stand-in upstream) — so a green `verify` is a floor, not proof. Drive the change: `vg playtest` for games (see the `playtest` skill), the recipe below for the web app.

Runtime smoke — with `pnpm dev:web` running on a bootstrapped D1:

```sh
pnpm smoke    # sign-in by a code (and a foreign origin's refused), auth.me, credits.me, the seeded token, /mcp, sign-out
```

CI's `smoke` job runs the same against `pnpm -F @repo/web dev` on a fresh `pnpm bootstrap --yes`. `SMOKE_URL` points it elsewhere, but its code is minted in the local D1, so the signed-in steps run locally only.

Runtime — the web app and the example games are both browser-reachable. `vg playtest` is the one browser driver (a passthrough to agent-browser; it installs itself and its browser on first use, so there is nothing to set up beyond `pnpm dogfood`). With `pnpm dev:web` running:

```sh
vg playtest open http://localhost:5173/auth/login
vg playtest fill '[data-test="email-input"]' user@vibedgames.com
vg playtest press Enter                       # sends a code; the form asks for it
vg playtest fill '[data-test="code-input"]' "$(pnpm --silent sign-in-code)"   # a full code submits; lands on /home
vg playtest open http://localhost:5173/settings
vg playtest snapshot                          # accessibility tree with @eN refs
vg playtest fill @e10 my-key                  # refs come from the snapshot above
vg playtest click @e12                        # "Create key" — the list should refresh
vg playtest screenshot /tmp/after.png
```

Agents working in parallel each pass their own `--session <name>` to `vg playtest`, or they share one browser. Locate by `snapshot -i` refs or `find role … --name`, never `find text`, which can match a hidden duplicate label. A background tab gets no animation frames, so menus won't open: `vg playtest tab keep live` fixes it.

The auth form uses react-hook-form, so prefer the `data-test` attributes over positional refs for the email and code fields; everything else is reliable off `snapshot`.

Six flows cover all ten `useMutation` sites in the app: `/settings` (create + revoke an API key), `/admin` → Credit codes (create + revoke a code), `/admin` → Users (create a user, grant credits, then re-check `/settings`), `/home` (delete a game), `/settings` again (click "Have a code? Redeem it" and type `DEV123` into the dialog — that is the `credits.redeem` mutation; a second redeem by the same account answers 409; the buy buttons, which fire `credits.checkout`, render only when both `STRIPE_*` keys are set — without them `credits.me` reports `purchasesEnabled: false` and the section offers a code button instead), `/settings` → Connected apps (Disconnect an app, after `vg login` against the dev server has connected the CLI). `/device` is not a `useMutation` site: `vg login` against the dev server prints a code, and its page approves or denies it through the auth client.

## Platform matrix

| Surface       | Dev command                   | Where                      | Agent-verifiable at runtime?                         |
| ------------- | ----------------------------- | -------------------------- | ---------------------------------------------------- |
| Web app       | `pnpm dev:web`                | `:5173`                    | **Yes** — `vg playtest`, or curl for the API routes  |
| `vg` CLI      | `pnpm dogfood`                | `vg` on PATH               | **Yes** — `VG_API_URL` + `VG_TOKEN`, `--json` output |
| Party (DO)    | `pnpm dev:party`              | `:8787` (`cf dev` default) | Partly — WebSocket protocol, no UI                   |
| Games worker  | `pnpm dev:games`              | `:3002`                    | Partly — curl; serves R2 bundles, no local fixtures  |
| Example games | `pnpm dev:<game>`             | per-game vite port         | **Yes** — `vg playtest`; see the `playtest` skill    |
| Factory       | `pnpm -F @repo/factory start` | terminal                   | No — interactive Ink app                             |

`dev:party` pins its inspector to `:9230`, so it runs beside `dev:games` or `dev:web`, which both take the default `:9229` first.

For the surfaces marked No, `pnpm typecheck` and `pnpm build` are the gate; a real check needs a human. Games are agent-verifiable for _correctness_ (loop alive, input alive, objective reachable, no errors) — whether one is **fun** still needs a human, and headless frame rates are meaningless.

## Dogfooding (build games in ./games using local CLI + skills)

`pnpm dogfood` builds + npm-links the local `vg` CLI and syncs `.claude/skills/` to match `plugins/*/skills/*` (creates new relative symlinks, removes stale ones). Symlinks are committed, so a fresh clone gets working skills automatically — only the `npm link` step is per-machine. `pnpm dogfood:reset` undoes the link.

Re-run `pnpm dogfood` after adding or removing a skill, then commit the symlink change in `.claude/skills/`.

### Using a skill outside this repo

Skill docs resolve their scripts through a `SKILL` variable. Under Claude Code it is `${CLAUDE_SKILL_DIR}`, which Claude Code substitutes into the skill body for project, global and plugin (marketplace) installs alike. Other agents leave that literal unset, so the snippet falls back to probing `.agents/skills`, `.claude/skills`, `~/.agents/skills`, `~/.claude/skills` — every location `vg init` writes. In this repo the project probe hits the committed `.claude/skills/` symlinks; the home fallbacks only resolve for a skill you have deliberately linked there — one per skill, per machine, exactly like the `vg` `npm link`:

```bash
ln -s "$PWD/plugins/vibedgames/skills/<name>" ~/.claude/skills/<name>
```

Linked so far: `image-to-threejs`, `generate`. Do **not** bulk-link all 42 — `~/.claude/skills/` is the global namespace shared with `~/.agents/skills`, and a link shadows any same-named skill already there. Scripts still need their own runtime deps in the target project (`image-to-threejs` also wants `three`, `vite` and `playwright` there).

## Claude Code on the web (remote sessions)

A fresh remote clone resolves `.claude/skills/` automatically (the symlinks are committed), but `node_modules` and the `vg` CLI are not present and `vg` is not on PATH. Most sessions only need `pnpm install`; for end-to-end CLI testing (`vg deploy`/`generate`/`whoami`) run `pnpm install && pnpm dogfood` (see Dogfooding above). To reach the backend you also need:

- **Auth:** `VG_TOKEN` set as an environment secret (an API key from Settings: `vg login` needs a person at a browser, and its access token lasts an hour). `VG_API_URL` defaults to prod; override for local/staging. `vg playtest run` needs only these — the decision model's key lives on the server.
- **Network:** egress allowed to `registry.npmjs.org` and the target API host.

## Product & Business Context

- **The bet (why us):** _Seed your coding agent with the abilities of a full game studio._ The wedge isn't "another hosting platform" — it's that an agent, armed with `vg` + the bundled skills, can do everything a studio does (scaffold, generate art/audio, add multiplayer, ship) without the human assembling an engine, art pipeline, or server stack. The differentiator is being _agent-native and end-to-end_.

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
  factory/     # Autonomous agent that builds and runs a game (@repo/factory)
games/         # Bundled example games, one @repo/<name> package each (not platform code):
               # battle-arena, bomberman, bonk-derby, crazy-waymo, farm, flappy-dragons, lunerfall,
               # moba, pacman, pong, showdown, starfall, strikeforce, tetris
packages/
  contract/    # oRPC contract: zod inputs, outputs, OpenAPI meta (@repo/contract)
  service/     # oRPC implementation of the contract, better-auth, credits ledger (@repo/service)
  db/          # Drizzle schema + client (@repo/db) — source of truth for data model
  multiplayer/ # Shared multiplayer hooks (@vibedgames/multiplayer) — published to npm
  gamepad/     # Touch + physical controller input (@vibedgames/gamepad) — published to npm
  playtest/    # The playtest contract as types + publishers (@vibedgames/playtest) — published to npm
  embed/       # postMessage bridge between an embedded game and its wrapper (@repo/embed)
  asset-tools/ # Image + sprite-sheet logic bundled into the skills' scripts (@repo/asset-tools)
  ui/          # Shared UI components (@repo/ui)
plugins/       # The vibedgames Claude Code plugin (plugins/vibedgames/skills/*, one plugin, 42 skills)
               # skills/* symlinked into .claude/skills/ for dogfooding
```

`@repo/*` = internal workspace packages. `@vibedgames/*` = published to npm.

### Contract-first API

`@repo/contract` is the single source of truth: every feature has `<f>-contract.ts` (OpenAPI meta and outputs, built on `publicBase` / `protectedBase` / `sessionOnlyBase` / `adminBase` from `base.ts`), registered in `src/index.ts`, and a feature that takes input keeps it in `<f>-schema.ts` (zod inputs, plus the wire constants clients share; one the browser needs without the schemas, like `INVITE_CODE_LENGTH`, sits in a zod-free file beside it, `auth/auth-limits.ts` or `credits/credits-limits.ts`). `@repo/service` implements it with `os = implement(contract)` — protected: `const authed = os.<f>.use(requireSession); export const <f>Router = { <proc>: authed.<proc>.handler(...) }`; `sessionOnlyBase` adds `.use(rejectApiKey)`, `adminBase` `.use(rejectApiKey).use(requireAdmin)`; public procedures implement `os.<f>.<proc>` directly (see `waitlist-router.ts`). Mount in `root-router.ts`; `os.router` fails to compile if a procedure is missing or mistyped. A service feature folder mirrors its contract folder and holds routers and their helpers, which sit above `orpc.ts`; what `orpc.ts` itself needs sits below it, so no folder both imports it and is imported by it: better-auth and credential resolution in `identity/` (`resolveCaller`, `isDelegated`), and `storage/`'s config types (`R2Config`, `UrlSigning`). A config type whose consumer shares a folder with a router (`BillingConfig`, used by `credits/stripe.ts`) stays in `orpc.ts`. All three middlewares go on the implementer, which runs them before input validation (anonymous → UNAUTHORIZED, an API key on a session-only procedure → FORBIDDEN); `.use` on a procedure runs after it. Feature routers stay plain objects — `os.<f>.router()` re-applies implementer middleware, so it would run twice. Nothing ties a base to its middleware at compile time: the base declares the credential (in the OpenAPI security, and as the meta `getRequiredCredential` reads, which also names the admin role the document cannot), the router enforces it, and `root-router.test.ts` walks every procedure in `appRouter` and holds it to its base's credential. Clients — `apps/web`'s browser code and the `vg` CLI — type against `ContractClient` / `RouterInputs` / `RouterOutputs` from `@repo/contract`; only server code (route handlers, the SSR branch of `apps/web/src/lib/orpc.tsx`, scripts) imports `@repo/service`. Layout follows oRPC's Hybrid monorepo recipe.

## Key Architectural Decisions

- **Games are untrusted user code.** Session cookies are host-only on the web host (`www.vibedgames.com`; `crossSubDomainCookies` stays off). Games on `{slug}.vibedgames.com` subdomains cannot access auth cookies. CSP `frame-ancestors` restricts embedding. Never weaken these boundaries.
- **`https://www.vibedgames.com` is the canonical web host; games sit beside it at `{slug}.vibedgames.com`.** The Worker answers both hosts and derives its origin (auth base URL, OAuth issuer and resources, signed URLs) from the request, so tokens and cookies are bound to the host that issued them. `src/start.ts`'s request middleware 308s the apex to www except what `canonicalLocation` (`apps/web/src/lib/canonical-host.ts`) keeps there: `/api/*`, `/mcp`, `/.well-known/*`, and sign-in/consent pages carrying an authorize's `sig` — old `vg` installs saved the apex with apex-bound tokens, `fetch` drops `Authorization` across origins, and Stripe does not follow redirects. A game URL is built from a base URL with `gameOrigin` (`@repo/contract/deploy/game-origin`), which strips the `www.`; never `${slug}.${base.host}`. Defining `src/start.ts` replaces TanStack Start's default server-function CSRF middleware, so it lists `createCsrfMiddleware` itself.
- **Single active deployment per game.** No version history, no rollback. New deploy replaces old. R2 keys are `games/{gameId}/{deploymentId}/{path}` — immutable per deployment, enabling long cache (1yr) for assets and short cache (60s) for index.html.
- **`vg login` is OAuth device authorization (RFC 8628).** The CLI is the first-party public client `vibedgames-cli` (`CLI_OAUTH_CLIENT_ID`/`CLI_OAUTH_SCOPES` in `@repo/contract/cli`), seeded at auth init with only the device-code and refresh-token grants, every scope and the `/api` resource. `oauthDeviceAuthorization()` (`device_code` table) issues the code; the person approves it at `/device`, which claims the code for the signed-in person and shows the client and scopes before Approve/Deny. The CLI saves an hour-long access token with its refresh token and expiry in `~/.config/vg/auth.json` and refreshes before a request that would find it expired (`apps/cli/src/lib/oauth.ts`); refresh tokens rotate, and `refreshTokenReuseInterval` replays a just-rotated response so parallel `vg` commands do not trip reuse detection, which revokes the family. `vg logout` revokes the refresh token. The CLI shows in Settings → Connected apps by its live refresh token (a device grant records no consent). The pre-OAuth login (`auth.cliInit`/`cliPoll`/`cliConfirm`, `/auth/cli`) is gone: a `vg` from before it must update to log in, though a login it already saved works until that session ends.
- **better-auth 1.7 scopes account identity by `(issuer, accountId)`.** `account.issuer` is NOT NULL with a unique `(issuer, accountId)` index (`account_issuer_account_id_uidx` in `packages/db/src/drizzle-schema-auth.ts`). Credential accounts carry `local:credential` with `accountId` = the owning user's id; an OAuth provider with no real issuer carries `local:oauth:<providerId>`. Keep `better-auth`, `@better-auth/api-key` and `@better-auth/expo` on the same minor. Nothing in `pnpm verify` touches D1, so a schema/column mismatch surfaces only as a failed sign-in against the live database — any further change to these tables needs a matching `db:push` plus a backfill of existing rows.
- **Never regenerate the auth schema with `@better-auth/cli`.** It is stuck at 1.4.21: `generate:auth-schema` emits no `issuer`, and it strips the hand-curated `index(...)` calls and the hand-added `rate_limit` table. Edit `drizzle-schema-auth.ts` by hand.
- **Declare uniques as named unique indexes, never `.unique()`, and keep the composite PK named `deployment_file_pk`.** Production D1 was pushed by drizzle-kit 0.31, which spelled every `.unique()` as a `CREATE UNIQUE INDEX <table>_<column>_unique` and left the `deployment_file` PK unnamed (introspected as `deployment_file_pk`). drizzle-kit 1.0 spells `.unique()` as an inline `UNIQUE` constraint and names PKs, and treats either difference as a table recreate: `PRAGMA foreign_keys=OFF; CREATE __new; INSERT; DROP; RENAME`. D1 ignores that PRAGMA, so the `DROP` cascades through every `ON DELETE CASCADE` child (`account`, `session`, `game`, ...). With `uniqueIndex("<table>_<column>_unique")` in the table's extra config and that PK name, `drizzle-kit push --explain` against a 0.31-shaped database reports no changes. `drizzle-kit push` applies a recreate without asking, so `db:push-remote` prints the `--explain` plan first and applies only on a typed `y` — refuse a plan that recreates a table.
- **Every branch gets a Cloudflare Worker Preview of web from Workers Builds.** web builds a Preview per branch (`npx cf previews deploy`, named for the branch; Workers Builds accepts only a Preview command that invokes it or `wrangler preview`, and there is no Wrangler file), and Cloudflare posts its URLs on the PR and deletes it with the branch; the dashboard settings are in Deploys below. Previews inherit no bindings: each `cloudflare.config.ts` binds, when `isPreview`, `vibedgames-preview` (D1) and `vibedgames-games-preview` (R2) by name, and web's Preview command pushes the branch's schema to that database first. PR code never reaches prod D1 or the prod bucket. party has preview builds off (it is on Worker Previews, so they can come back): web never connects to party and every game hardcodes `https://party.vibedgames.com`, so nothing would reach a party Preview. The games Worker has no preview because it routes by `{slug}.vibedgames.com`. Preview secrets live in Cloudflare's Previews base config (`wrangler preview base-config secret put --worker-name <worker>`), not in GitHub.
- **Multiplayer is host-authoritative, last-write-wins.** No conflict resolution. First player becomes host; if host leaves, reassigns. Good for turn-based and host-controlled games. Real-time feel comes from the SDK's netcode helpers, never a hand-rolled throttle or lerp. `FixedRate` drives send clocks. `Interpolator` renders remotes from sender-stamped updates. A guest's own body is predicted locally and corrected by `Reconciler`. Intents go to the host only, and the host handles its own locally. The party server relays a host's `state_patch` (path ops: the leaves that changed) to everyone but the host. Beyond relaying, the server runs only game-agnostic room services: server time (`serverNow()`, the timebase every stamp uses), first-come claims, ordered input ticks for lockstep/rollback, radius interest filtering, player-state limits, persistence of shared state and claims, host-set room locks and meta, and lobbies (`VgLobby`) that list the rooms naming them and quick-match players into the fullest open one. No back-compat in this protocol: SDK and server ship together, and a game that changes its own wire format versions its room ids.
- **Plugins ship from a mirror repo.** `kyh/vibedgames-plugins` holds only `plugins/`, `.claude-plugin/` and `LICENSE`, synced by `.github/workflows/sync-plugins.yml` (deploy key in the `PLUGINS_MIRROR_DEPLOY_KEY` secret). `vg init` and the plugin directory listing point at the mirror because both download a whole repo archive and this one is ~140 MiB compressed. Edit skills here; anything committed straight to the mirror is overwritten on the next sync.
- **`vg` publishes as one esbuild bundle with no dependencies.** `apps/cli/scripts/build.ts` inlines every dependency (their licences go to `dist/THIRD_PARTY_NOTICES.txt`) and splits each command into a chunk loaded when it runs, so a cold `npx vibedgames` is one small download that no transitive package can print a deprecation warning into. A runtime dependency of the CLI goes in `devDependencies`. Source (`src/lib/`) and chunks (`dist/`) sit at different depths, so a file the package ships is found from `PACKAGE_ROOT` (`src/lib/package-root.ts`), never spelled as `../..`. Every request carries `x-vg-cli: <version>` (`@repo/contract/cli`). Builds before it (≤0.6.3, oRPC 2.0.0-beta.31) refuse an error body without oRPC's old `inferable` field, so `apps/web`'s RPC handler adds it back for Node requests without the header; delete that once those installs are gone.
- **`vg distribute` packages a build for everywhere that is not vibedgames, and never uploads.** It has one subcommand per platform, named for it (`vg distribute itch|newgrounds|crazygames|poki|gamedistribution|youtube|web|ios|android`), each generated from the `PORTALS` table or a native shell. A portal's command audits a build against that portal's published limits (`apps/cli/src/lib/distribute/portals.ts`: a limit is listed only when the portal documents it) and against what every portal does to a game — unpacks it under a folder, frames it cross-origin — then writes a reproducible zip. `ios` / `android` wrap the build in a Capacitor 8 shell at the project root, the way Capacitor lays one out. The `distribute` block of `vibedgames.json` is the shell's only source of truth: every run rewrites identity, version, orientation, permissions and icons from it (text transforms in `ios-shell.ts` / `android-shell.ts`, each idempotent), so a shell is never edited to match. It is all local, so it is no MCP tool and needs no login. Submission stays with the person: each store ends at an account only they own, and Apple rejects apps submitted on an owner's behalf (4.2.6). In this repo `games/*/{ios,android,distribute}` are gitignored as regenerable. `--preview` then serves the zip the way its portal does (unpacked under a folder, framed from another origin, under the portal's CSP) and, for YouTube Playables, swaps YouTube's SDK script for a recording stand-in (`ytgame-stub.ts`), because YouTube's own test suite only runs releases already uploaded through an invite-only portal. The packager, not the game, adds a portal SDK's script tag, so no youtube.com script ever loads on vibedgames; in-repo games reach `ytgame` through `@repo/embed`'s `playables.ts`, which is inert outside Playables and makes `isOfflineRequested()` true inside it.
- **A game tells the wrapper from any other frame by `window.name`.** The play view names its iframe `WRAPPER_FRAME_NAME` (`@repo/embed`), and `isEmbedded()` is true only there. A portal frames the same build and speaks none of the pause protocol, so "framed" alone must never hide a game's own pause button.
- **The party Worker drains rooms on deploy and keeps its namespace's storage.** cf sends no `code_update_strategy`, so `apps/party/cloudflare.config.ts` sets `deferred` with a 5-minute `max_delay` on production (a Preview refuses that metadata and has no live rooms). `VgServer`'s live namespace came from wrangler's v1 `new_classes` migration and stays `legacy-kv`; new namespaces (`VgLobby`, every Preview) are SQLite-backed, and both serve the key-value and alarm APIs the rooms use.
- **The legal pages are checked against the code.** `apps/web/src/content/privacy.ts` and `terms.ts` follow General Legal's templates, kept only where true of vibedgames; a change to what the platform collects, keeps or sends changes the privacy page in the same commit.
- **Deploy on push to main, from Cloudflare Workers Builds.** Each platform Worker is Git-connected and deploys its own package script (`pnpm -F @repo/<app> run deploy`) when its watch paths change, so Actions minutes go only to CI. Never run `cf deploy` locally. Changed example games (`games/*`, plus anything downstream of a changed package) are not Workers: `.github/workflows/deploy-games.yml` deploys them through `vg deploy`, authenticated by the `VG_TOKEN` repo secret — an API key from Settings — once the Workers Builds of the same commit have finished, when party changed.
- **Signup is open; credit is bought or redeemed.** New accounts start at $0. Credit arrives three ways, all as ledger entries: a Stripe Checkout purchase (`credits.checkout` returns a hosted URL; only the signed `checkout.session.completed`/`async_payment_succeeded` webhook at `/api/stripe/webhook` credits it, keyed `purchase:{checkoutSessionId}`, $1 paid = $1 credit), a credit code redeemed in Settings or with `vg credits redeem` (`code:{codeId}:{userId}`, once per account per code, within the code's `max_uses`, and only from a confirmed email address — signing in with an emailed code confirms it, and an account whose social provider left it unconfirmed confirms it with a code from Settings, so a throwaway address cannot farm codes; `credits.me` reports `mustVerifyEmail`, redeem answers 412 meanwhile, and a deployment without `RESEND_API_KEY` skips the check because it cannot send the code), or an admin grant. Credit codes live in the `invite_code` table — it predates launch, when the same codes gated signup, and renaming it would be a recreate. Accounts that signed up with an invite before launch (`user.invited_by_code` set) still get the old $20 `signup:{userId}` grant, lazily on first credit access; nobody else does. Either of `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` unset turns purchases off, nothing else: `credits.me` reports `purchasesEnabled: false`, Settings shows only the code button, checkout answers 412 and the `insufficient_credits` message offers codes only. Neither is required to deploy: `apps/web/cloudflare.config.ts` leaves them out of production builds, and a key set later with `cf workers secrets update` binds anyway.
- **App-directory reviewers sign in with a fixed code; MCP never sells credit.** ChatGPT's review needs a login with no emailed code, so `REVIEWER_EMAIL` + `REVIEWER_CODE` (both optional secrets, both or neither) give that one address a fixed 6-digit sign-in code and skip its email (`identity/reviewer-sign-in.ts`). The login form only takes 6 digits, so the address is half the secret: keep it unguessable and unset both when no review is open. There is no `credits_buy` MCP tool: ChatGPT's plugin rules ban selling credits or linking checkout from a plugin, so buying stays on the site and in `vg credits buy`.
- **Per-user generation credits (micro-USD ledger).** `credit_entry` is an append-only ledger of integer micro-USD deltas — balance is `SUM(delta_micro)`, there is no cached balance column, and idempotency lives in deterministic entry ids (`signup:{userId}`, `code:{codeId}:{userId}`, `purchase:{sessionId}`, `hold:{requestId}`, ...). `generation` tracks the per-request lifecycle: every generate procedure reaches the provider through one metered hop (`forward` in `generate-router.ts`, internal, no longer a procedure), which blocks a non-admin's queue submits at balance ≤ 0 (`insufficient_credits`) or to an endpoint `GET /v1/models/pricing` lists no price for (`unknown_endpoint`; an admin's are metered but never blocked), debits an estimated hold at submit (provider historical per-call estimate, clamped $0.01–$5), settles to actual cost from the `x-fal-billable-units` result-fetch header and the endpoint's unit price, and refunds holds when a status poll reports FAILED/CANCELLED. Pricing that cannot answer (network error, 5xx, 429) never blocks a submit: it holds the estimate, else a flat $0.10, and settles at the hold; only a priced answer is cached (`packages/service/src/credits/endpoint-pricing.ts`). The ledger reads a queue hop's endpoint and request id off `path` as sent, while fal percent-decodes the path and finds its application whatever the case, so `forward-input.ts` holds a queue path to lowercase letters, digits and `-._~/`, and every queue POST bills as a submit whatever its path: otherwise the ledger prices or settles a hop other than the one fal runs. Only generation is metered; deploys/hosting are free. Never bypass the gate or write ledger rows outside `packages/service/src/credits/`.
- **Playtest decisions go through TypeSafe Jev (internal only).** `vg playtest run` lets a model play a game. The loop runs _inside the game's page_ (`apps/cli/src/lib/playtest/agent.ts`, injected as source): several times a second it reads `__GAME_DIAGNOSTICS__`, POSTs to `/api/playtest/decide` and holds the answer as real input, with an optional per-frame `reflex` from the game's `window.__GAME_PLAYTEST__` manifest for fast games. Every decision also asks a `score` question — the model's own 0–1 read of progress towards the goal — which the report carries as `decisions.progress`; it is advisory, never a gate. That endpoint is cross-origin and cookie-blind by design — the page is untrusted user code — and honours only a 15-minute HMAC token minted by `playtest.session` for that run (`packages/service/src/playtest/session-token.ts`, signed with `BETTER_AUTH_SECRET`). The server holds `TYPESAFE_API_KEY` and forwards exactly one System One request shape — state plus typed questions — so neither the token nor the key can be used for anything else. Not metered: a run costs a fraction of a cent, and the per-call caps (64 KB state, 32 questions) bound it. `games/pong` is the reference manifest, reflex included. **The globals are the contract; `@vibedgames/playtest` (`packages/playtest`) only types and publishes them** — a game may set them by hand, and the CLI never depends on the package.
- **Media goes through fal (internal only).** `vg generate` exposes `run`, `models`, `schema`, `upload`, `pricing`, `status`, `docs`. The server holds `FAL_API_KEY`; the CLI proxies through the API. fal is a gateway to OpenAI, Veo, Sora, Kling, Flux, ElevenLabs, Retro Diffusion, etc. — there's no per-provider routing. **End-user-facing surfaces (the `vg generate` CLI help and the skills under `plugins/vibedgames/skills/`) must not name fal as a brand.** To the user this is just a CLI that generates assets; "fal" stays an implementation detail. The one exception is model endpoint IDs: they're passed through verbatim (e.g. `fal-ai/flux/dev`, `bytedance/seedance-2.0/...`), exactly as the upstream API expects — the CLI does no id rewriting. Keep branding out of prose and help text, but never alter an endpoint ID.
- **vibedgames is an OAuth 2.1 authorization server (`@better-auth/mcp`'s `mcp()`, built on `@better-auth/oauth-provider`), for MCP connectors and any app acting for a person.** Issuer `${origin}/api/auth`; two protected resources, `${origin}/mcp` and `${origin}/api` (`packages/service/src/identity/oauth-resources.ts`). Discovery documents are served by the plugin from `auth.handler`, so the root `/.well-known/oauth-authorization-server/api/auth` and `/.well-known/oauth-protected-resource{,/mcp}` routes forward to it. Clients identify themselves with a Client ID Metadata Document (`cimd()`, the MCP 2026-07-28 way: the `client_id` is an HTTPS URL the Worker fetches through `cimd-fetch.ts`, which leaves address filtering to Cloudflare's edge and refuses IP literals, plain HTTP and redirects) or register themselves (RFC 7591, unauthenticated, for clients from before it); a registration whose every redirect is `http://localhost|127.0.0.1|[::1]` and that names no `application_type` is rewritten to `native` before routing (`nativeLoopbackClients` in `auth.ts`), because the provider otherwise defaults it to `web` and refuses the loopback redirects Claude Code and Cursor send. PKCE is required. The person signs in at `/auth/login` (the plugin's signed query rides along; `oauthProviderClient()` re-attaches it to sign-in and consent POSTs, and the credentials form must not navigate while `sig` is in the URL) and approves at `/oauth/consent`. Access tokens are `jwt()`-signed JWTs bound to one resource; `resolveOAuthSession` (`oauth-token.ts`) verifies them against the JWKS read in-process (`auth.api.getJwks`, never an HTTP fetch of ourselves), refuses DPoP-bound (`cnf`) tokens, and synthesizes an `oauth:`-prefixed session, which `rejectApiKey` keeps off session-only procedures exactly like a key. Scopes say what a token may do: one per kind of action (`games:read`, `games:write`, `generate`, `credits:read`, `credits:write`, `playtest`; `@repo/contract/auth/oauth-scopes`) plus OpenID's `profile`. Every `protectedBase` procedure declares its scope with `requiresScope` beside its credential, `requireSession` refuses a token without it (FORBIDDEN, `insufficient_scope`), `root-router.test.ts` holds every procedure to having one, and `/mcp` checks a `tools/call` before dispatch so a missing scope is the HTTP 403 `WWW-Authenticate: Bearer error="insufficient_scope"` challenge a client steps up from (built, like the 401, with the provider's `createResourceServerChallenge`). Session cookies, session tokens and API keys carry no scopes and act in full. People list and disconnect apps in Settings (`connectedApps.list`/`revoke`): revoking deletes the consent and the app's refresh tokens, which the provider's own `delete-consent` leaves alive. `createRpcContext(headers, surface)` picks the audience: `/mcp` passes `"mcp"`, every other API route `"api"`, so a token never crosses surfaces. Tokens cannot be revoked before their hour runs out. The JWT plugin's own `/token` is disabled. The token endpoint has no rate limit and registration a loose one, since every claude.ai user arrives from the same few IPs. The provider seeds its `oauth_resource` rows at auth init, and a failed init would fail every auth call, so `seedFailureContained` (`auth.ts`) logs it and starts auth without it: a database missing the OAuth tables (`jwks`, `oauth_*`) costs OAuth alone, and the seed retries on the first OAuth request. `getServerContext` caches one auth instance per isolate and origin so the seed runs once. `string[]`/`json` plugin fields are `text(..., { mode: "json" })` columns: the relations-v2 drizzle adapter passes arrays through to the driver. Social sign-in (GitHub, Google) is on per provider once its `*_CLIENT_ID`/`*_CLIENT_SECRET` pair is set, optional secrets like Stripe's; `/auth`'s loader reports which are on. The providers' callbacks are registered on production only, so a Preview signs in through it with `oAuthProxy` (`OAUTH_PROXY_URL`), which hands the Preview the profile encrypted with `OAUTH_PROXY_SECRET`: the same value on production and in the preview base config, never `BETTER_AUTH_SECRET`.
- **`/mcp` is the platform as MCP tools, bearer-only (OAuth token or API key).** One tool per `vg` command that reaches the server, named for the command with `_` for spaces (`whoami`, `credits_redeem`, `deploy`, `deployments_delete`, `fork`, …; `vg generate run` is plain `generate`) so the CLI and MCP read the same; the asset tools are `vg generate image|video|3d|animate-3d|music|sound|speech|remove-background`. `vg skills` and the `skills` tool read the same bundle, the CLI through `/.well-known/agent-skills`. They live in `apps/web/src/lib/mcp-tools.ts`; `mcp.ts` serves them with `@orpc/mcp`'s `McpRegistrar` on a fresh `McpServer` per request (stateless Streamable HTTP). Most tools are `appRouter`'s own procedures; the `generate_*` family is the same `generate.run`/`status`/`models`/`schema`/`pricing`/`docs` procedures `vg generate`'s subcommands call, each built from that internal `forward` hop so the session check, input rules and credit ledger run once for both (the CLI only parses args, prints and downloads; it polls `generate.status` itself because a Worker request cannot wait minutes); the dedicated asset tools (`generate_image`, `generate_video`, `generate_3d`, …) and their `vg generate <asset>` commands call one procedure each (`generate.image`, `generate.model3d`, …; inputs in `@repo/contract/generate/media-schema`, handlers in `generate/media-router.ts`) on the defaults `MEDIA_MODELS` names, which `mcp.test.ts` holds to the model-catalog skill. Each tool and its command call the same procedure, e.g. `generate_upload` and `vg generate upload` both call `generate.upload`. Large bytes never ride a tool call: `generate.upload` returns an `/api/upload` URL the caller PUTs to (forwarded to the storage slot), `fork` an `/api/download` URL, and `deploy.upload`'s `presign` files get `/api/upload` URLs, which publish refuses until R2 holds each at its declared size. The `deploy` tool and `vg deploy` are both `deploy.upload`, and the regular way in is one bundle: `bundle: true` returns a signed URL for a `.tgz` of the build (`tar -czf game.tgz -C dist .`), and publish streams it apart into the staged deployment (`deploy/bundle-extract.ts`: ustar, pax and GNU names; caps per file, count and total) before checking `index.html`. `vg deploy` packs the bundle (and `--source`'s `sourceArchive`), PUTs it and publishes in a second call; `presign` (per-file signed URLs) and inline `files` remain for partial updates and shell-less agents. Bundles wait at `bundles/{gameId}/{deploymentId}.tgz`, outside `games/`, and are deleted once unpacked or with their game; `deploy.create`/`deploy.finalize` stay only for CLI installs from before it, and go once those are gone. `deploy.upload` writes inline files through the R2 binding into a staged deployment beside the live one and, on `publish`, points the game at it before removing every other deployment of the game: unlike `deploy.create`, nothing goes dark mid-upload. A `url` file is fetched by the Worker only from the media hosts `isMediaUrl` (`@repo/contract/generate/media-hosts`, shared with the CLI's downloads) names, so it is no general fetch proxy; `source: true` tars the published files in the Worker (`source-archive.ts`) into the same `sources/` archive `vg deploy --source` uploads, so an uploaded game forks like any other. The `mcp.tool` meta lives in `apps/web`, never in `@repo/contract`: the CLI bundles the contract and `@orpc/mcp` would drag the MCP SDK in. The cookie is dropped before the context is built, so only an OAuth access token for `/mcp`, a `vg_…` key or a session bearer signs a call: a game page is same-site with the apex, and SameSite=Lax would otherwise carry the session into a tool call. Auth is optional until a tool needs it: an anonymous client can `initialize`, list tools and read the skills (`skills`, `skill://`), and each tool advertises `_meta.securitySchemes` (`oauth2` with its scope, or `noauth`) for OpenAI's mixed auth. A call to a tool that names a scope (batches included), or any request carrying a refused credential, answers HTTP 401 with `WWW-Authenticate: Bearer resource_metadata=…/.well-known/oauth-protected-resource/mcp, scope=…`, which is how a connector starts OAuth. POST is the only method (405 otherwise): the server is stateless, so there is no stream to open with GET or session to end with DELETE. One tool has no `vg` command: `games_browse` lists the site's gallery (`featuredGames` in `apps/web/src/components/game/data.ts`, anonymous and read-only), named `games_` for what it reads since there is nothing to mirror. It is also an MCP App (`io.modelcontextprotocol/ui`, `mcp-gallery.ts`): its `_meta.ui.resourceUri` names `ui://vibedgames/gallery-v1.html`, a React view under `apps/web/mcp-apps/gallery/` that `mcp-apps/vite-plugin.ts` builds into one self-contained HTML file and hands the Worker as `virtual:mcp-apps`; it is served to every client (the stateless server never sees `initialize`), plays a game through `openLink`, never inline, and gets a new URI version when a change would break a host's cached copy. Not tools: what only touches the caller's machine (`init`, `login`, `new`, `update`, `distribute`, …) and `playtest run`, which drives a local browser. The skills are also served under MCP's Skills extension (SEP-2640, `io.modelcontextprotocol/skills`, `mcp-skills.ts`): every file of every skill is a `skill://<name>/<path>` resource, and `skills/list`/`skills/get` give each skill's frontmatter and every file's digest and size; the `skills` tool stays for clients without the extension. Generations also speak MCP's Tasks extension (`io.modelcontextprotocol/tasks`, 2026-07-28, `mcp-tasks.ts`): a `tools/call` on `generate` or an asset tool from a client that declares it returns a `CreateTaskResult` as soon as the job is queued, and `tasks/get`/`tasks/cancel` follow it. Every task state carries the generation under `_meta["com.vibedgames/generation"]` (`endpoint_id`, `request_id`) and in its `statusMessage`, so an agent can switch to `generate_status` or `vg generate status` without the `taskId`, which nothing outside `tasks/*` takes. Nothing is stored: the task id is the queue job (endpoint, request id, caller, creation time) HMAC-signed with `BETTER_AUTH_SECRET`, refused for any other account, and every poll goes through `generate.status` so the ledger holds, settles and refunds as for `generate_status`; `wait_seconds` and `generate_status` stay for clients without the extension. `mcp.test.ts` holds the tool list, the annotations, the skills extension, the cookie drop and that no prose names fal. `server.json` is its MCP Registry entry (`com.vibedgames/platform`, DNS-verified by a `v=MCPv1; k=ed25519; p=…` TXT record on `vibedgames.com`); `/mcp` ships with each deploy, so republish with `mcp-publisher publish` only when that metadata changes, bumping `version` first (the registry refuses a republished one). The login token expires, so a 401 means logging in again with the DNS key, kept outside the repo at `~/.config/vibedgames/mcp-registry-ed25519.pem` on the maintainer's machine: `mcp-publisher login dns --domain vibedgames.com --private-key "$(openssl pkey -in <pem> -outform DER | tail -c 32 | xxd -p -c 64)"`.

## Local development

The dev Worker (`pnpm dev:web`, http://localhost:5173) binds to a **local** Miniflare D1 — separate from prod, isolated, starts empty. Schema management is `drizzle-kit push` (TS schema is the source of truth, no SQL migration files). Following the fleet convention: `db:push` and `db:studio` target the local D1 via `drizzle.config.local.ts` (which resolves the Miniflare SQLite path); `db:push-remote` is the only command that reaches prod, and the only one that reads `.env.production.local`.

Schema workflow: edit `packages/db/src/drizzle-schema*.ts` → `pnpm db:push` (local) / `pnpm db:push-remote` (prod). No migration files. Re-run `pnpm db:seed-local` anytime (idempotent); re-run `db:push` after schema changes, and restart `dev:web` if a change doesn't show.

**Bytes reach R2 only through the binding.** `signUploadUrl` and `signDownloadUrl` (`packages/service/src/storage/signed-urls.ts`) mint `/api/upload` and `/api/download` URLs on the request's own host, HMAC-signed with `BETTER_AUTH_SECRET`; the routes stream to and from `GAMES_BUCKET`. There are no S3 keys and no direct-to-R2 URLs, so local dev always lands in Miniflare, a Preview in the preview bucket, and a caller (the CLI, an agent's shell) only ever reaches our host. `/api/upload` also forwards a PUT to the one external URL it was signed for — `generate_upload`'s storage slot. A request is capped by the Worker's 100 MB body limit; deploy files are 10 MB each.

## Rules that matter

- **Never `cf deploy` (or `wrangler deploy`) locally.** A push to `main` deploys, through Cloudflare Workers Builds (below).
- **`vg deploy` against the dev Worker stays local.** Upload and download URLs are signed `/api/upload` / `/api/download` URLs on the request's own host, streamed through the `GAMES_BUCKET` binding (`packages/service/src/storage/signed-urls.ts`), so bytes land in the Miniflare bucket whether you address it as `localhost` or `127.0.0.1`.
- **Never push schema to remote.** `pnpm db:push-remote` is the only command that touches production D1; it is the only one that reads `.env.production.local`. `pnpm db:push`, `db:studio` and `db:local` are local-only.
- **Every mutation invalidates exactly the query keys it touches**, in its own `onSuccess`. There is no blanket invalidation in the query client; if a write should refresh a list, say so at the call site.
- **No `any`, no non-null `!`, no `as` casts. Kebab-case filenames.** Make illegal states unrepresentable.
- **Render dates through `apps/web/src/lib/format.ts`.** The Worker renders in UTC and the browser doesn't; an unpinned `toLocaleDateString()` is a hydration mismatch.
- **Games are untrusted user code.** Session cookies stay host-only on the web host. Never weaken that boundary — see Key Architectural Decisions.

## Deploys

Each platform Worker is connected to this repo with Cloudflare Workers Builds (the Worker → **Settings** → **Builds**). A push to `main` builds and deploys production; a push to any other branch builds a Worker Preview of web, named for the branch, whose URLs Cloudflare posts on the PR beside its check run. Only web builds Previews. web and party are on Worker Previews (Cloudflare's one-way switch from the old branch builds is done for both), but party's preview builds are off: web never connects to party and every game hardcodes `https://party.vibedgames.com`, so nothing would reach a party Preview; its integration tests in CI cover it. Nothing deploys a Worker from GitHub Actions. Production runs package scripts; the Preview command must invoke `npx cf previews deploy` or `npx wrangler preview` itself, so it spells out what web's `deploy:preview` script runs (the default `npx wrangler preview` needs a Wrangler file, which this repo has none of). Keep the two in step. The dashboard holds only these:

| Setting                     | `vibedgames-web`                                                                                                | `vibedgames-party`                                              | `vibedgames-games`                                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Root directory              | `/`                                                                                                             | `/`                                                             | `/`                                                                                        |
| Build command               | `pnpm turbo run build --filter=@repo/web^...`                                                                   | `pnpm turbo run build --filter=@repo/party^...`                 | `pnpm turbo run build --filter=@repo/games^...`                                            |
| Deploy command              | `pnpm -F @repo/web run deploy`                                                                                  | `pnpm -F @repo/party run deploy`                                | `pnpm -F @repo/games run deploy`                                                           |
| Preview command             | `pnpm -F @repo/db push:preview && cd apps/web && npx cf previews deploy`                                        | off: nothing connects to a party Preview (see above)            | off: it routes by `{slug}.vibedgames.com`, so a Preview URL has no slug and serves nothing |
| Build watch paths (include) | `apps/web/*`, `packages/contract/*`, `packages/db/*`, `packages/embed/*`, `packages/service/*`, `packages/ui/*` | `apps/party/*`, `packages/contract/*`, `packages/multiplayer/*` | `apps/games/*`, `packages/contract/*`, `packages/db/*`                                     |

Every Worker also watches `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` and `turbo.json`: the watch paths are each Worker's workspace dependencies (`pnpm turbo ls --filter=@repo/<app>...`), so a package added to one is added there too. `run` matters: `pnpm deploy` is pnpm's own command. The build command builds the workspace packages only; `cf deploy` and `cf previews deploy` build the Worker itself (a Preview with `isPreview`, which binds `vibedgames-preview` and `vibedgames-games-preview`). Node and pnpm come from `engines` and `packageManager`.

- **API token**: all three use the account token `Workers Builds - 2026-04-11`, which needs Workers Scripts, Workers Routes, D1 and Workers R2 Storage, each Edit: a Preview binds its database and bucket by name. A token Workers Builds generates fresh may lack D1.
- **Build variables, web's Previews only** (Builds → **Previews Base**): `CLOUDFLARE_ACCOUNT_ID` (a variable) and `CLOUDFLARE_D1_TOKEN` (an encrypted secret, D1 Edit), for `pnpm -F @repo/db push:preview`, which pushes the branch's schema to `vibedgames-preview` with `--force` before the Preview deploys. Production needs none: its schema is `pnpm db:push-remote`'s, by hand.
- **Runtime secrets** stay on each Worker, not in Builds: production's in **Settings** → **Variables & Secrets** (or `cf workers secrets update`), every name web's `cloudflare.config.ts` declares with `bindings.secret()`; a Preview's in the Previews base config (`pnpm -F @repo/web exec wrangler preview base-config secret put <NAME> --worker-name vibedgames-web`), the same names, with `OAUTH_PROXY_SECRET` equal to production's.
- **Web's production deploy also applies the R2 lifecycle** (`apps/web/infra/r2/vibedgames-games.lifecycle.json`) after `cf deploy`: it replaces the bucket's rules whole, so applying it every deploy is applying it when it changes.
- **A Preview goes with its branch** once GitHub deletes the merged head branch (the repo's "Automatically delete head branches"), and it builds on every push, red or green: it never reaches the production database or bucket.

The example games are not Workers: `.github/workflows/deploy-games.yml` runs `vg deploy` for each one a push to `main` changed, with the `VG_TOKEN` repo secret, after every Workers Build of the same commit when the party Worker changed too (a check run's name is Cloudflare's, so it waits on all of them). To retry a failed deploy or redeploy games no push touched, run it by hand: `gh workflow run deploy-games.yml -f games="farm moba"` (empty `games` deploys every one).

## Common Commands

```bash
pnpm dev              # Run all (web + party + db studio, excludes example games)
pnpm dev:web          # Run web only
pnpm dev:party        # Run party server only
pnpm dev:games        # Run games worker only
pnpm dev:cli          # Watch-rebuild the vg CLI
pnpm dev:<game>       # Run one example game (any folder in games/)
pnpm build            # Build all packages
pnpm typecheck        # Type check all
pnpm lint             # Lint all (oxlint)
pnpm lint:fix         # Lint + fix
pnpm test             # Run all tests (turbo run test)
pnpm format           # Format check (oxfmt --check)
pnpm format:fix       # Format + write
pnpm db:push          # Push schema to local D1 (Miniflare file)
pnpm db:push-remote   # Print the plan, then push schema to prod on confirm (.env.production.local)
pnpm db:seed-local    # Seed local dev identity (packages/db/d1-execute.ts seed.sql)
pnpm db:local         # push-local + seed-local (one-shot local DB setup)
pnpm bootstrap        # .env from .env.example, init local D1 once, db:push + db:seed-local (--yes: no prompt)
pnpm dogfood          # Link local vg CLI + sync plugin skills into .claude/skills/
pnpm dogfood:reset    # Unlink local vg CLI
pnpm verify           # typecheck + lint + format + test (run before every commit)
pnpm smoke            # Drive a running dev:web end to end: code sign-in, auth.me, credits, token, /mcp (CI runs it)
```

## Map

- `apps/web` — the platform app (routes, auth, oRPC handler) · `apps/party` — multiplayer DO · `apps/games` — R2 game server · `apps/cli` — the published `vg` CLI · `apps/factory` — Node/Ink orchestrator
- `packages/contract` — the oRPC contract: inputs, outputs, OpenAPI meta · `packages/service` — its implementation: routers, auth config, credits ledger · `packages/db` — Drizzle schema (source of truth for the data model) + `seed.sql` · `packages/ui`, `packages/multiplayer`, `packages/gamepad`, `packages/playtest`, `packages/embed`, `packages/asset-tools` (the image logic bundled into the skills' scripts)
- `games/*` — bundled example games, not platform code
- `plugins/*/skills/*` — the skills shipped to end users; symlinked into `.claude/skills/` by `pnpm dogfood`
- `/llms.txt`, `/.well-known/agent-skills/index.json` — machine-readable surfaces served by the web app
