import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { z } from "zod";

const AUTHORIZE_PATH = "/oauth2/authorize";

const orDefault = (value: string | undefined, fallback: string) =>
  value === undefined || value === "" ? fallback : value;

const authorizeQuery = z.looseObject({
  resource: z.string().optional(),
  scope: z.string().optional(),
});

export interface AuthorizeDefaults {
  /** The protected resource (RFC 8707) a request that names none is bound to. */
  resource: string;
  /** The scopes a request that asks for none is granted. */
  scopes: readonly string[];
}

/**
 * Fills in what an authorization request leaves out. The provider sets a
 * token's `aud` only from `resource`, so a client that omits it, as ChatGPT's
 * per-app connector does, otherwise gets a token every protected surface
 * refuses; the code exchange falls back to the resource stored here. Without
 * `scope` the provider grants every scope it knows, `credits:write` included,
 * which no connector may hold.
 */
export const authorizeDefaults = ({ resource, scopes }: AuthorizeDefaults) =>
  ({
    hooks: {
      before: [
        {
          handler: createAuthMiddleware(async (ctx) => {
            const query = await authorizeQuery.safeParseAsync(ctx.query ?? {});

            return query.success
              ? {
                  context: {
                    query: {
                      ...query.data,
                      resource: orDefault(query.data.resource, resource),
                      scope: orDefault(query.data.scope, scopes.join(" ")),
                    },
                  },
                }
              : undefined;
          }),
          matcher: (ctx) => ctx.path === AUTHORIZE_PATH && ctx.method === "GET",
        },
      ],
    },
    id: "authorize-defaults",
  }) satisfies BetterAuthPlugin;
