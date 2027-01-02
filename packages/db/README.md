# @repo/db

Drizzle ORM schema + client for Cloudflare D1 (SQLite). **Source of truth for the data model.**

## Schema

- `src/drizzle-schema.ts` — platform tables: `inviteCode`, `waitlist`, `game`, `deployment`, `deploymentFile`, `creditEntry` (append-only micro-USD ledger), `generation` (per-request generation lifecycle)
- `src/drizzle-schema-auth.ts` — better-auth tables (user/session/account, plus verification, apikey, rate_limit, and the OAuth provider's jwks, `oauth_*` and device_code tables) — **maintained by hand**: `@better-auth/cli` is stuck at 1.4.21 and would drop the hand-added indexes and `rate_limit`, so `generate:auth-schema` refuses to run
- `src/drizzle-client.ts` — `Db` client factory bound to a D1 instance

## Workflow

No SQL migration files — the TS schema is pushed directly with `drizzle-kit push`:

```sh
pnpm db:push         # push schema to the local Miniflare D1 (dev:web's D1)
pnpm db:seed-local   # seed dev identity (seed.sql, idempotent)
pnpm db:local        # both of the above
pnpm db:push-remote  # push schema to prod D1 (.env.production.local)
```

Edit schema → `pnpm db:push` → restart `dev:web` if the change doesn't show.

## Seed data (`seed.sql`)

- `user@vibedgames.com` — regular user (browser login: `node packages/service/scripts/sign-in-code.ts` prints a code)
- `admin@vibedgames.com` — admin, owns the sample games (`node packages/service/scripts/sign-in-code.ts admin@vibedgames.com`)
- `dev@vibedgames.local` — bearer-token identity (role `admin`)
- long-lived session token `dev-local-session-token-0000000000`
- credit code `DEV123`, $20, unlimited uses (once per account)
- five sample games on the admin account so `/home` and the users list in `/admin` aren't empty

Re-running the seed replaces rows, which invalidates existing browser sessions —
sign in again after seeding. `/` and `/discover` never read D1; they render the
hardcoded `featuredGames` array in the web app.

## Studio

```sh
pnpm --filter @repo/db studio  # drizzle-kit studio against the local D1
```
