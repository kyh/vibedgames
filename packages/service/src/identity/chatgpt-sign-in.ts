import { createAuthMiddleware } from "better-auth/api";
import type { GenericOAuthConfig, GenericOAuthUserInfo } from "better-auth/plugins";
import { z } from "zod";

export const CHATGPT_PROVIDER_ID = "chatgpt";

/** The issuer of every ChatGPT ID token, and the `iss` on every redirect back from OpenAI. */
export const CHATGPT_ISSUER = "https://auth.openai.com";

const verifiedChatGPTEmailSchema = z.object({
  email: z.string().regex(/^[!-~]+$/u),
  email_verified: z.literal(true),
});

const chatgptCallbackSchema = z.object({ iss: z.literal(CHATGPT_ISSUER) });

const chatgptUserOf = (profile: GenericOAuthUserInfo) =>
  verifiedChatGPTEmailSchema.safeParse(profile).success
    ? { emailVerified: true }
    : { email: "", emailVerified: false };

/**
 * Sign-in with ChatGPT as an OpenID provider. The endpoints are named as well as
 * discovered, so a Worker that can't reach OpenAI as it starts still offers ChatGPT, and checks
 * the ID token against OpenAI's keys whenever discovery answered. It signs in only on an
 * address OpenAI verified that is ASCII, whose case folds the same in every lookup. Without one
 * better-auth refuses it (`email_not_found`), so no account is made on, or linked by, an address
 * nobody proved.
 */
export const chatgptSignInOf = (credentials: { clientId: string; clientSecret: string }) =>
  ({
    authorizationUrl: `${CHATGPT_ISSUER}/api/accounts/authorize`,
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
    discoveryUrl: `${CHATGPT_ISSUER}/.well-known/openid-configuration`,
    mapProfileToUser: chatgptUserOf,
    name: "ChatGPT",
    pkce: true,
    providerId: CHATGPT_PROVIDER_ID,
    scopes: ["openid", "email", "profile"],
    tokenEndpointAuth: { method: "client_secret_basic" },
    tokenUrl: `${CHATGPT_ISSUER}/api/accounts/oauth/token`,
    userInfoUrl: `${CHATGPT_ISSUER}/api/accounts/oauth/userinfo`,
  }) satisfies GenericOAuthConfig;

// WARNING: better-auth accepts a callback with no `iss`; OpenAI's discovery document promises one, so RFC 9207 refuses it.
export const requireChatGPTIssuer = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== "/callback/:id" || ctx.params?.id !== CHATGPT_PROVIDER_ID) {
    return;
  }

  const callback = await chatgptCallbackSchema.safeParseAsync(ctx.query);

  if (callback.success) {
    return;
  }

  const errorURL = ctx.context.options.onAPIError?.errorURL ?? `${ctx.context.baseURL}/error`;

  throw ctx.redirect(`${errorURL}?error=issuer_mismatch`);
});
