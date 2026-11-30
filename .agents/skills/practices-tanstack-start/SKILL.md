---
name: practices-tanstack-start
description: How this repo does TanStack Start and the public docs each convention follows (request middleware, response headers and the generated route tree). Use before changing apps/web/src/start.ts, the security headers, a server route or how routeTree.gen.ts is handled, so the change follows the current upstream guide.
---

# TanStack Start practices

How this repo does it, and the public guide each choice follows. Each row is a convention, where it lives, and the upstream page that documents it.

- **Read the linked page before you build.** The link is the source of truth, not the row. If upstream has moved on, follow upstream and update the row.
- **Change the row with the code.** Adopting, dropping or changing a convention changes its row in the same commit.
- **No row without a link.** Where upstream is silent, the row says what the choice rests on instead.

| Practice                                                                                                                                                                                                                  | Where                                            | Upstream                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| What must run on every request (security headers, the apex redirect, CSRF for server functions) is global request middleware, listed in `createStart({ requestMiddleware })`.                                             | `apps/web/src/start.ts`                          | [Middleware](https://tanstack.com/start/latest/docs/framework/react/guide/middleware)                                               |
| A middleware sets response headers with `setResponseHeaders` from `@tanstack/react-start/server` before calling `next()`, so they land on whatever answers: a page, a server route or a redirect.                         | `apps/web/src/start.ts`                          | [Server functions](https://tanstack.com/start/latest/docs/framework/react/guide/server-functions)                                   |
| `routeTree.gen.ts` is committed, and excluded from lint and format.                                                                                                                                                       | `apps/web/src/routeTree.gen.ts`, `.oxfmtrc.json` | [Router FAQ](https://tanstack.com/router/latest/docs/framework/react/faq)                                                           |
| Nothing may frame the web host: `Content-Security-Policy: frame-ancestors 'none'`, with `X-Frame-Options: DENY` for older browsers. `frame-ancestors` is not supported in a `<meta>` element, so it is a response header. | `apps/web/src/lib/security-headers.ts`           | [MDN: frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors) |
| `Strict-Transport-Security` goes out over HTTPS only, where browsers honour it, and without `includeSubDomains`: the web Worker does not serve the other hosts.                                                           | `apps/web/src/lib/security-headers.ts`           | [MDN: Strict-Transport-Security](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security)     |
