import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { z } from "zod";

const AUTHORIZE_PATH = "/oauth2/authorize";

const unboundQuery = z.looseObject({ resource: z.literal("").optional() });

/**
 * Binds an authorization request that names no `resource` (RFC 8707) to
 * `resource`. The provider sets a token's `aud` only from that parameter, so
 * a client that omits it, as ChatGPT's per-app connector does, otherwise gets
 * a token every protected surface refuses. The code exchange falls back to
 * the resource stored at authorize, so defaulting here covers the token.
 */
export const defaultResource = (resource: string) =>
  ({
    hooks: {
      before: [
        {
          handler: createAuthMiddleware(async (ctx) => {
            const query = await unboundQuery.safeParseAsync(ctx.query ?? {});

            return query.success ? { context: { query: { ...query.data, resource } } } : undefined;
          }),
          matcher: (ctx) => ctx.path === AUTHORIZE_PATH && ctx.method === "GET",
        },
      ],
    },
    id: "default-resource",
  }) satisfies BetterAuthPlugin;
