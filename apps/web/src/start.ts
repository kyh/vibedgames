import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";
import { setResponseHeaders } from "@tanstack/react-start/server";

import { canonicalLocation } from "#/lib/canonical-host.ts";
import { securityHeaders } from "#/lib/security-headers.ts";

const security = createMiddleware().server(async ({ next, request }) => {
  setResponseHeaders(securityHeaders(new URL(request.url)));

  return await next();
});

const canonicalHost = createMiddleware().server(async ({ next, request }) => {
  const location = canonicalLocation(new URL(request.url));

  return location === null ? await next() : Response.redirect(location, 308);
});

const csrf = createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === "serverFn" });

export const startInstance = createStart(() => ({
  requestMiddleware: [security, canonicalHost, csrf],
}));
