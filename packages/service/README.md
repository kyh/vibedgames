# @repo/service

The server half of the oRPC API: implements [`@repo/contract`](../contract) — the routers, auth configuration, and everything that touches D1, R2 or a provider key. Runs inside the web app's Worker; only server code imports it.

## Implementing the contract

`src/orpc.ts` builds `os = implement(contract)` and the middlewares that keep each contract base's promise: `requireSession` (`protectedBase`), then `rejectApiKey` (`sessionOnlyBase`), then `requireAdmin` (`adminBase`). Routers apply them on the implementer (`os.<feature>.use(...)`), so they run before input validation, and are plain objects; `src/root-router.ts` mounts them with `os.router`, which fails to compile if a contract procedure is missing or mistyped. `src/root-router.test.ts` walks every procedure in the real router and checks it answers each kind of caller as its contract base's credential declares, before validation.

## Stack

- [oRPC](https://orpc.unnoq.com) with [Zod](https://zod.dev)
- [better-auth](https://better-auth.com) — config lives in `src/identity/auth.ts`
- `@repo/db` for data access (Drizzle + D1)
- HMAC-signed `/api/upload` / `/api/download` URLs for R2 bytes (`src/storage/signed-urls.ts`)
- `/files/` URLs for uploads and job outputs in R2 (`src/storage/stored-files.ts`)

## Credits

Generation is metered; deploys and hosting are free. `src/credits/` owns the
append-only micro-USD ledger — balance is `SUM(delta_micro)`, there is no cached
balance column, and idempotency lives in deterministic entry ids
(`signup:{userId}`, `hold:{requestId}`, …). The generate procedures' internal `forward` hop blocks a non-admin's
submits at balance ≤ 0 or to an endpoint with no published price, debits an estimated
hold, settles to actual provider cost, and refunds the hold on a failed/cancelled job.
Pricing that cannot answer never blocks a submit: it goes ahead and settles at its hold
(`src/credits/endpoint-pricing.ts`). Never write ledger rows from outside this directory.

## Notes

- Runs inside the web app's Cloudflare Worker — context carries D1, R2, and auth bindings.
- R2 is declared structurally (`R2BucketLike` in `src/storage/signed-urls.ts`): the context names only the binding methods the code calls, so any object with them stands in for the bucket.
- Upload and download URLs are signed on the request's own host and streamed through the R2 binding — there are no S3 keys, so `vg deploy` against the dev Worker (`localhost` or `127.0.0.1`) lands in the local Miniflare bucket.
