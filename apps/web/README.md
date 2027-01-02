# @repo/web

Main web app for Vibedgames. Game hub, authentication, dashboard — and the host
Worker for the oRPC API.

## Stack

- [TanStack Start](https://tanstack.com/start) + React 19
- [Cloudflare Workers](https://workers.cloudflare.com) via `@cloudflare/vite-plugin`
- [better-auth](https://better-auth.com) for authentication
- [oRPC](https://orpc.unnoq.com) for API layer ([`@repo/service`](../../packages/service) implements [`@repo/contract`](../../packages/contract) inside this Worker)
- [Tailwind CSS 4](https://tailwindcss.com) + [`@repo/ui`](../../packages/ui)

## Surfaces

| Route                                                | What                                                                                                                        |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `/`, `/discover`                                     | landing + game hub — renders the hardcoded `featuredGames`                                                                  |
| `/build`, `/install`, `/install/cli`, `/install/mcp` | how to build with an agent; CLI and MCP install (`/install` is markdown to an agent, and sends a browser to `/install/cli`) |
| `/docs`                                              | developer docs index — CLI, API, packages, endpoints                                                                        |
| `/about`, `/contact`, `/privacy`, `/terms`           | trust anchors — who runs this, how to reach us, what is stored                                                              |
| `/home`, `/settings`                                 | signed-in dashboard: your games, account, credits                                                                           |
| `/admin`                                             | admin-only: users, credit codes                                                                                             |
| `/auth/*`                                            | login and register (an emailed code or a social provider)                                                                   |
| `/device`, `/oauth/consent`                          | approve a `vg login` device code; approve an OAuth app                                                                      |
| `/mcp`                                               | the platform as MCP tools (Streamable HTTP, bearer-only)                                                                    |
| `/api/orpc/*`, `/api/auth/*`                         | oRPC + better-auth handlers                                                                                                 |
| `/api/stripe/webhook`                                | Stripe Checkout webhook that credits a purchase                                                                             |
| `/api/v1/*`, `/openapi.json`                         | the same router as plain-JSON REST, and its OpenAPI 3.1 document                                                            |
| `/.well-known/api-catalog`                           | RFC 9727 catalog pointing at `/openapi.json` and `/docs`                                                                    |
| `/api/*` (unmatched)                                 | JSON `404` (`src/routes/api/$.ts`)                                                                                          |
| `/api/upload`, `/api/download`                       | every upload/download URL the API hands out (HMAC-signed, through the R2 binding)                                           |
| `/files/*`                                           | stored files: uploads and the outputs of hosted jobs, public, kept 14 days                                                  |
| `/api/playtest/decide`                               | the in-page playtester's decisions: cross-origin, honours only a `playtest.session` token                                   |
| `/api/trpc/*`                                        | legacy: tells CLI copies up to 0.4.x to upgrade                                                                             |
| `/.well-known/agent-skills/*`                        | the Vibedgames skills, served for agents to fetch                                                                           |
| `/llms.txt`, `/robots.txt`, `/sitemap.xml`           | machine-readable site descriptions                                                                                          |
| anything else                                        | `404` with a markdown recovery note (`src/routes/$.tsx`)                                                                    |

## The agent-facing contract

Everything an agent needs to read this site without a browser lives in four
places, and they share one source of truth so they cannot drift:

- **`src/content/*.ts`** — every prose page is authored once as a `Doc`
  (`src/lib/doc.ts`). `components/site/prose` renders it as HTML (the Privacy
  Policy and Terms of Use through the same blocks in `components/legal`);
  `docToMarkdown` serializes the same object to markdown. `/build`'s card deck
  and `/discover`'s gallery read the same `Doc` data the markdown does.
- **Markdown content negotiation** — `src/lib/content-negotiation.ts` is a
  spec-correct `Accept` parser (q-values, `q=0` refusals, specificity
  tie-breaks) per [acceptmarkdown.com](https://acceptmarkdown.com). Every prose
  route answers `Accept: text/markdown` with markdown, `406` when it can take
  neither representation, and carries `Vary: Accept, Accept-Encoding` so a CDN
  keeps the variants apart. `/` also varies on `User-Agent`, because named AI
  crawlers get `/install` instead of the page text.
- **`src/lib/structured-data.ts`** — the schema.org `@graph`
  (Organization + WebSite + SoftwareApplication + the featured games), rendered
  server-side in `__root.tsx` so a crawler that never runs JavaScript still
  reads it. Contact fields are emitted only when `siteConfig.contact` is filled
  in; see the comment there before adding an address.
- **`components/site/text-fallback`** — `/` and `/discover` are pictures, so
  they carry an `sr-only` heading and lead plus a `<noscript>` link list. Both
  render the page's own `Doc`; neither changes a pixel.

`pnpm test` (in this package) covers the negotiation vectors, the markdown
serializer, the JSON-LD shape and the content floors for the trust anchors.

Games themselves are **not** served here — they live on
`{slug}.vibedgames.com` via [`@repo/games`](../games). Session cookies are
host-only on `www.vibedgames.com` so untrusted game code on a subdomain can never
read them.

## Development

```sh
pnpm dev:web   # once, to create the local D1, then stop it
pnpm db:local  # push schema + seed dev logins
pnpm dev:web   # http://localhost:5173
```

The local Miniflare D1 and R2 are isolated from production and start empty.
Upload and download URLs are signed on the request's own host and stream through
the R2 binding, so local deploys land in the local bucket.

Liveness check: `/auth/login` returns 200 — `/` answers 307 (it redirects to a
featured game). Seeded logins and headless auth recipes:
[AGENTS.md](../../AGENTS.md).

Social previews (`public/og/`): `node apps/web/scripts/og-video.ts` re-records the
`og:video` trailer — `scripts/og-scene.html`, one continuous wireframe shot
in which a single hero travels through a platformer, a bomberman grid, a
paddle court, a 3D arena and a falling-block well, each game re-forming into
the next, before folding back into the icon over its tagline — stepped one
frame at a time in Playwright and encoded by ffmpeg, draws its poster
(`public/og/og-poster.jpg`) from the same scene, and
re-renders the per-page Open Graph cards from the
pages' titles (`--only video|cards`). The scene is opened from disk, never
routed. It needs Chromium (Playwright) and ffmpeg, and is never part of
`pnpm verify` or the build; `src/lib/og-media.ts` names every file it writes.
The site's `og:image` (`public/og.jpg`, also the games Worker's fallback
cover) is the painted brand illustration, kept by hand; nothing regenerates it.

## Environment

Worker secrets (`BETTER_AUTH_SECRET`, `FAL_API_KEY`, `TYPESAFE_API_KEY`, and the
optional `STRIPE_*`, `GOOGLE_*`, `RESEND_API_KEY`, …) go in the repo-root `.env`, alongside the CLI
credentials. They reach the Worker because
`cloudflare.config.ts` declares them with `bindings.secret()`, which makes the
dev server fold `process.env` into the binding and filter it to those names — so
a secret that is not declared there never arrives. Other bindings are declared
in `cloudflare.config.ts` as usual.
