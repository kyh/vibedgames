---
name: practices-drizzle
description: How this repo does Drizzle and the public docs each convention follows (the schema flow and the D1 connections). Use before changing the database schema, a drizzle config, the client or the push scripts, so the change follows the current upstream guide.
---

# Drizzle practices

How this repo does it, and the public guide each choice follows. Each row is a convention, where it lives, and the upstream page that documents it.

- **Read the linked page before you build.** The link is the source of truth, not the row. If upstream has moved on, follow upstream and update the row.
- **Change the row with the code.** Adopting, dropping or changing a convention changes its row in the same commit.
- **No row without a link.** Where upstream is silent, the row says what the choice rests on instead.

## Schema flow

| Practice                                                                                                                                                                 | Where                                                                           | Upstream                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| **Migrations option 2: codebase first, push.** The TypeScript schema is the source of truth and `drizzle-kit push` applies it. No migration files or `out` folder exist. | `packages/db/src/drizzle-schema*.ts`, `pnpm db:push`                            | [Migrations](https://orm.drizzle.team/docs/migrations)                 |
| A production push prints its plan first (`push --explain`, a dry run) and applies only after a typed `yes`.                                                              | `packages/db` `push:remote`                                                     | [drizzle-kit push](https://orm.drizzle.team/docs/drizzle-kit-push)     |
| A test database gets the schema from the same files: `drizzle-kit export` prints the DDL and the suite applies it to a local D1.                                         | `packages/db/drizzle.config.export.ts`, `packages/service/src/d1.test-utils.ts` | [drizzle-kit export](https://orm.drizzle.team/docs/drizzle-kit-export) |

## Connections

| Practice                                                                                                                                                                                                                                                                                   | Where                                                                  | Upstream                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The runtime client is `drizzle-orm/d1` over the Worker's D1 binding, built per request; there is no module-level client.                                                                                                                                                                   | `packages/db/src/drizzle-client.ts`                                    | [Connect: Cloudflare D1](https://orm.drizzle.team/docs/connect-cloudflare-d1)                                                                          |
| drizzle-kit reaches a remote D1 through the `d1-http` driver (account, database and token from the environment). The local push targets Miniflare's SQLite file instead; drizzle-kit picks an installed driver for the dialect, here `@libsql/client`, which `packages/db` lists for that. | `packages/db/drizzle.config.ts`, `packages/db/drizzle.config.local.ts` | [drizzle-kit push](https://orm.drizzle.team/docs/drizzle-kit-push), [Drizzle config: driver](https://orm.drizzle.team/docs/drizzle-config-file#driver) |
