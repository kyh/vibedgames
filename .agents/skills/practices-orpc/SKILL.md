---
name: practices-orpc
description: How this repo does oRPC and the public docs each convention follows (the contract, the monorepo layout and the TanStack Query client). Use before changing the API contract, a router or an oRPC client, so the change follows the current upstream guide.
---

# oRPC practices

How this repo does it, and the public guide each choice follows. Each row is a convention, where it lives, and the upstream page that documents it.

- **Read the linked page before you build.** The link is the source of truth, not the row. If upstream has moved on, follow upstream and update the row.
- **Change the row with the code.** Adopting, dropping or changing a convention changes its row in the same commit.
- **No row without a link.** Where upstream is silent, the row says what the choice rests on instead.

| Practice                                                                                                                                                                                            | Where                                                                 | Upstream                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Contract-first: `@repo/contract` defines each procedure's input and output in zod and has no handler; `@repo/service` implements it.                                                                | `packages/contract`, `packages/service`                               | [Define contract](https://orpc.dev/docs/contract-first/define-contract)         |
| The Hybrid monorepo layout: the contract is its own package with no dependency on the database or the service, clients import it alone, and only the server side of `apps/web` imports the service. | `packages/contract/package.json`, `oxlint.config.ts`                  | [Monorepo setup](https://orpc.dev/docs/best-practices/monorepo-setup)           |
| The RPC route answers `POST` only: `RPCLink` sends `POST` unless told otherwise, and a `GET` would let a cross-site navigation reach a procedure.                                                   | `apps/web/src/routes/api/orpc.$.ts`                                   | [RPCLink: request method](https://orpc.dev/docs/client/rpc-link)                |
| A mutation invalidates with the partial-match `.key()`; `.queryKey()` is the full-match key for reading or writing one cache entry.                                                                 | `apps/web/src/components/**`, `apps/web/src/routes/_account/home.tsx` | [TanStack Query integration](https://orpc.dev/docs/integrations/tanstack-query) |
| Dehydration and hydration use `createHydrationOptions()`, so rich types (dates, bigints, maps, sets, URLs) cross the SSR boundary through oRPC's own serializer.                                    | `apps/web/src/lib/query-client.ts`                                    | [TanStack Query integration](https://orpc.dev/docs/integrations/tanstack-query) |
