---
name: practices-testing
description: How this repo does Testing and the public docs each convention follows (the runner, test globs and the D1-backed suites). Use before writing or changing tests, a test script or the D1 test helper, so the change follows the current upstream guide.
---

# Testing practices

How this repo does it, and the public guide each choice follows. Each row is a convention, where it lives, and the upstream page that documents it.

- **Read the linked page before you build.** The link is the source of truth, not the row. If upstream has moved on, follow upstream and update the row.
- **Change the row with the code.** Adopting, dropping or changing a convention changes its row in the same commit.
- **No row without a link.** Where upstream is silent, the row says what the choice rests on instead.

| Practice                                                                                                                                                                                                                                                       | Where                                                                           | Upstream                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Tests run on Node's built-in runner with `node:assert/strict`, on plain `node --test`: no tsx, loader, vitest, jest or runner config.                                                                                                                          | each workspace's `test` script                                                  | [Node.js test runner](https://nodejs.org/api/test.html)                     |
| A test imports only `.ts` modules, never `.tsx`: Node strips types but runs no JSX, so logic a component needs lives in a `.ts` beside it. Only a test that must render a component would add vitest, beside `node:test`; none does.                           | `apps/web/src/lib/query-client.ts`, `packages/ui/src/components/toast-queue.ts` | [Node.js: TypeScript](https://nodejs.org/api/typescript.html)               |
| A `test` script puts its globs in double quotes, so Node expands them, not the shell.                                                                                                                                                                          | each workspace's `test` script                                                  | [Node.js test runner](https://nodejs.org/api/test.html)                     |
| A test with one owning module sits beside it as `*.test.ts`, or in the workspace's `test/` directory; shared helpers are `<name>.test-utils.ts`.                                                                                                               | `packages/*/src`, `apps/*/src`, `apps/*/test`                                   | [Node.js test runner](https://nodejs.org/api/test.html)                     |
| A test that touches the database runs against a real local D1 (Miniflare's) holding the schema `drizzle-kit export` prints, the same TypeScript the push reads: no migration files, no driver fake. It asserts on what a procedure returns, throws and stores. | `packages/service/src/d1.test-utils.ts`, the eleven suites that call `startD1`  | [drizzle-kit export](https://orm.drizzle.team/docs/drizzle-kit-export)      |
| A suite that needs the auth config builds it with the real `createAuth`, so a plugin production runs is in the test.                                                                                                                                           | `packages/service/src/identity/*.test.ts`                                       | [better-auth: database](https://www.better-auth.com/docs/concepts/database) |

Drizzle publishes no testing guide. Its [migrations](https://orm.drizzle.team/docs/migrations) page fixes how a schema reaches a database (here, push), so a test database gets its schema from the same source.

## What `pnpm test` covers

`pnpm test` runs each workspace's own suite: the `vg` CLI's units, the sims and smoke checks in all nineteen example games, `apps/web`'s content-negotiation / structured-data / page-content / OpenAPI / oRPC-handler units, the games and party workers under workerd, and the packages' units. Eleven suites run against a real local D1: `startD1` (`packages/service/src/d1.test-utils.ts`) starts Miniflare's D1 and applies the schema `drizzle-kit export` prints from the same TypeScript the push reads, so `packages/service`'s auth, auth-cookies, auth-tables, root-router, games-router, generate-router, recipe-jobs and stripe suites and `apps/web`'s mcp, mcp-tasks and orpc-handler suites run procedures and better-auth against real tables.
