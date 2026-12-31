# @repo/contract

The oRPC API's single source of truth: every procedure's input, output and OpenAPI description, and no server code. [`@repo/service`](../service) implements it; the web app's browser code and the `vg` CLI type their clients against it (`ContractClient`, `RouterInputs`, `RouterOutputs`) without importing anything server-side.

## Routers

| Router          | Purpose                                                                           |
| --------------- | --------------------------------------------------------------------------------- |
| `auth`          | Session info, admin credit codes                                                  |
| `apiKeys`       | Long-lived API keys for headless/CI clients                                       |
| `connectedApps` | OAuth apps a person has connected, and disconnecting them                         |
| `waitlist`      | Waitlist signup                                                                   |
| `games`         | Deploy (bundle or signed upload URLs, then publish), list, delete, browse, source |
| `generate`      | Asset generation proxy for `vg generate` (server holds the API key)               |
| `asset`         | Hosted asset, Blender, check and playtest jobs, and their status                  |
| `playtest`      | Decision-model proxy for `vg playtest run`, and the in-page token                 |
| `report`        | Files a bug report as a public GitHub issue                                       |
| `credits`       | Balance + usage, code redemption, Stripe checkout (when configured)               |
| `admin`         | Admin-only: users and credit grants                                               |

## Layout

- `src/base.ts` — `publicBase`, `protectedBase`, `sessionOnlyBase`, `adminBase`: the credentials and error statuses each kind of procedure documents, with the credential also recorded as meta (`getRequiredCredential`) because the OpenAPI document cannot say "admin". The service's middleware enforces them, and its `root-router.test.ts` checks every procedure against that meta.
- `src/<feature>/<feature>-schema.ts` — zod inputs, and the wire constants clients share (the deploy caps). A constant the browser needs without the schemas sits in a zod-free file beside them: `src/auth/auth-limits.ts` (`INVITE_CODE_LENGTH`), so the settings page's redeem field pulls no validators into every page.
- `src/<feature>/<feature>-contract.ts` — each procedure: base, OpenAPI meta, input, output.
- `src/openapi.ts` — the shared error body, security schemes and `documented()`; `apps/web` feeds `openAPIComponents` into `/openapi.json`.

Browsers and the published CLI build against this package, so it must stay free of server code: no database client, auth instance, Worker bindings or secrets.
