import { createAuthMiddleware } from "better-auth/api";
import type { GenericOAuthConfig, GenericOAuthUserInfo } from "better-auth/plugins";
import { z } from "zod";

export const CLAUDE_PROVIDER_ID = "claude";

/** The issuer of every Claude ID token, and the `iss` on every redirect back from Claude. */
export const CLAUDE_ISSUER = "https://identity.anthropic.com/users";

const verifiedClaudeEmailSchema = z.object({
  email: z.string().regex(/^[!-~]+$/u),
  email_verified: z.literal(true),
});

const claudeCallbackSchema = z.object({ iss: z.literal(CLAUDE_ISSUER) });

export const claudeEmailVerifiedOf = (profile: GenericOAuthUserInfo) =>
  verifiedClaudeEmailSchema.safeParse(profile).success;

/**
 * The user a Claude profile signs in as: its address only when Claude verified it and it is ASCII.
 * Without one better-auth refuses the sign-in (`email_not_found`), so no account is made on, or
 * linked by, an address nobody proved.
 */
export const claudeUserOf = (profile: GenericOAuthUserInfo) =>
  claudeEmailVerifiedOf(profile) ? { emailVerified: true } : { email: "", emailVerified: false };

/**
 * Sign-in with Claude as an OpenID provider. The endpoints and issuer are named as well as
 * discovered: better-auth 1.7.2 stops every sign-in when discovery fails with no issuer set, so a
 * Worker that can't reach Anthropic as it starts keeps its other sign-ins, and checks the ID token
 * against Anthropic's keys whenever discovery answered.
 */
export const claudeSignInOf = (credentials: { clientId: string; clientSecret: string }) =>
  ({
    accountIssuer: CLAUDE_ISSUER,
    authorizationUrl: "https://auth.claude.com/oauth/authorize",
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
    discoveryUrl: `${CLAUDE_ISSUER}/.well-known/openid-configuration`,
    mapProfileToUser: claudeUserOf,
    name: "Claude",
    pkce: true,
    providerId: CLAUDE_PROVIDER_ID,
    scopes: ["openid", "email", "profile"],
    tokenEndpointAuth: { method: "client_secret_post" },
    tokenUrl: "https://auth.claude.com/v1/oauth/token",
    userInfoUrl: "https://auth.claude.com/v1/oauth/userinfo",
  }) satisfies GenericOAuthConfig;

// WARNING: better-auth accepts a callback with no `iss`; Claude's guide refuses one.
export const requireClaudeIssuer = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== "/callback/:id" || ctx.params?.id !== CLAUDE_PROVIDER_ID) {
    return;
  }

  const callback = await claudeCallbackSchema.safeParseAsync(ctx.query);

  if (callback.success) {
    return;
  }

  const errorURL = ctx.context.options.onAPIError?.errorURL ?? `${ctx.context.baseURL}/error`;

  throw ctx.redirect(`${errorURL}?error=issuer_mismatch`);
});
