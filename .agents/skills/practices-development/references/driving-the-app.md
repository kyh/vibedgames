# Driving the app

How to run each check against `pnpm dev:web`, sign in without a browser, and walk the web app by hand.

## Bootstrap

`pnpm bootstrap` (`scripts/bootstrap.ts`) copies `.env.example` to `.env` if there is none, boots the dev Worker once if the local Miniflare D1 does not exist yet (`packages/db/drizzle.config.local.ts` resolves the SQLite file out of `apps/web/.cloudflare/state/v3/d1/miniflare-D1DatabaseObject/`, which only the dev Worker creates) and stops it again, then runs `pnpm db:push` and `pnpm db:seed-local`. Everything it touches is local: it never reads `.env.production*` and never reaches the remote D1. It is idempotent — re-run it any time, and after every schema change. Without `--yes` it asks once before starting, unless stdin or stdout is not a TTY.

## Signing in

Sign-in is a six-digit code emailed to the address (better-auth `emailOTP`), never a password, and the same form signs a new address up. `node scripts/sign-in-code.ts [email]` (default `user@vibedgames.com`) prints a fresh code for it, so no inbox or log is needed: it builds the real auth (`createAuth`) over the dev Worker's local D1, opened through Miniflare, and asks it for a code with `auth.api.sendVerificationOTP` and a mailer that keeps the message. It runs beside a live `pnpm dev:web` and never touches a remote database.

Five sample games are seeded onto the admin account, so `/home` is non-empty when signed in as `admin@vibedgames.com`, and they show up under Users in `/admin`. (The games themselves are served from the live prod subdomains; only the D1 rows are local.) `/` and `/discover` never read D1 — they render the hardcoded `featuredGames` array (`@repo/contract/games/featured-games`), so re-seeding cannot change them.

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

## Smoke

`pnpm smoke` checks the anti-framing headers, sign-in by a code (and a foreign origin's refused), `auth.me`, `credits.me`, the seeded token, `/mcp` and its MCPJam conformance on both protocol eras, and sign-out. CI's `smoke` job runs the same against `pnpm -F @repo/web dev` on a fresh `pnpm bootstrap --yes`. `SMOKE_URL` points it elsewhere, but its code is minted in the local D1, so the signed-in steps run locally only.

## Evidence

Each flow starts signed in as `user@vibedgames.com` (or signs in itself) and writes `.evidence/<flow>/` (`before.png`, `after.png`, `a11y.txt`, `result.json` with the words it saw and any console errors). Touched a feature? Run its flow and quote the result in the PR; no flow covers it? Add one to `scripts/e2e/flows.ts`. Where playwright-core's own Chromium is missing, set `E2E_CHROMIUM` to a Chromium binary. Each flow's sign-in requests carry their own `cf-connecting-ip`, which the local dev Worker rate-limits auth on, so one `--all` stays under the limit; a run straight after another, or after `pnpm smoke`, can still get a 429 on the first sign-in: wait out the minute.

## By hand

To poke around by hand, use `vg playtest`, the one browser agent here for the web app and the example games alike (a passthrough to agent-browser; it installs itself and its browser on first use, so there is nothing to set up beyond `node scripts/dogfood.ts`). Exploring finds a problem; a flow tests the fix.

Agents working in parallel each pass their own `--session <name>` to `vg playtest`, or they share one browser. Locate by `snapshot -i` refs or `find role … --name`, never `find text`, which can match a hidden duplicate label. A background tab gets no animation frames, so menus won't open: `vg playtest tab keep live` fixes it.

The auth form uses react-hook-form, so prefer the `data-test` attributes over positional refs for the email and code fields; everything else is reliable off `snapshot`.

By hand, six walks cover all ten oRPC mutations in the app: `/settings` (create + revoke an API key), `/admin` → Credit codes (create + revoke a code), `/admin` → Users (create a user, grant credits, then re-check `/settings`), `/home` (delete a game), `/settings` again (click "Have a code? Redeem it" and type `DEV123` into the dialog — that is the `credits.redeem` mutation; a second redeem by the same account answers 409; the buy buttons, which fire `credits.checkout`, render only when both `STRIPE_*` keys are set — without them `credits.me` reports `purchasesEnabled: false` and the section offers a code button instead), `/settings` → Connected apps (Disconnect an app, after `vg login` against the dev server has connected the CLI). The auth client's own mutations (sign-in, sign-out, the profile name, `/device`) have `pnpm e2e` flows; `/oauth/consent` and the credit section's email confirmation have none.
