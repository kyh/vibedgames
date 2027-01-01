import type { Db } from "@repo/db/drizzle-client";
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { apiKey } from "@better-auth/api-key";
import { cimd } from "@better-auth/cimd";
import { mcp } from "@better-auth/mcp";
import {
  DEFAULT_OAUTH_SCOPES,
  DEVICE_CODE_GRANT_TYPE,
  oauthDeviceAuthorization,
} from "@better-auth/oauth-provider";
import { CLI_OAUTH_CLIENT_ID, CLI_OAUTH_SCOPES } from "@repo/contract/cli";
import { CONNECTOR_OAUTH_SCOPES, OAUTH_SCOPES } from "@repo/contract/auth/oauth-scopes";
import type { BetterAuthPlugin } from "better-auth";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, formCsrfMiddleware } from "better-auth/api";
import { admin, bearer, emailOTP, genericOAuth, jwt, oAuthProxy } from "better-auth/plugins";
import { z } from "zod";

import type { Mailer } from "../email/mailer.ts";
import { confirmEmailCode, signInCodeEmail } from "../email/templates.ts";
import { authorizeDefaults } from "./authorize-defaults.ts";
import { chatgptSignInOf, requireChatGPTIssuer } from "./chatgpt-sign-in.ts";
import { claudeSignInOf, requireClaudeIssuer } from "./claude-sign-in.ts";
import { fetchClientMetadataResource } from "./cimd-fetch.ts";
import { oauthResources } from "./oauth-resources.ts";
import type { ReviewerSignIn } from "./reviewer-sign-in.ts";
import { isReviewer, reviewerCodeOf } from "./reviewer-sign-in.ts";

/** An OAuth app a person signs in with; either is on only when both halves are set. */
export interface SocialProviderCredentials {
  clientId?: string;
  clientSecret?: string;
}

export interface AuthOptions {
  db: Db;
  /** The origin this instance serves; the OAuth resources and issuer are named on it. */
  baseURL: string;
  /**
   * Every host the deployment answers on. better-auth resolves each request's
   * base URL against them and falls back to `baseURL` for any other.
   */
  allowedHosts?: string[];
  secret: string;
  /** Where social sign-in's provider callbacks are registered; oAuthProxy sends other origins through it. */
  productionURL?: string;
  /** Encrypts the profile oAuthProxy hands back; the same on production and every Preview. */
  oauthProxySecret?: string;
  google?: SocialProviderCredentials;
  /** Sign in with Claude, an OpenID provider rather than one of better-auth's social ones. */
  claude?: SocialProviderCredentials;
  /** Sign in with ChatGPT, an OpenID provider like Claude. */
  chatgpt?: SocialProviderCredentials;
  /** Sends sign-in and confirmation codes; without one, sending a code is refused. */
  mailer?: Mailer;
  /** One address that signs in with a fixed code and is never emailed. */
  reviewer?: ReviewerSignIn;
}

interface SocialProviderConfig {
  clientId: string;
  clientSecret: string;
}

interface SocialProviders {
  google?: SocialProviderConfig;
}

const configured = (credentials: SocialProviderCredentials | undefined) =>
  credentials !== undefined &&
  credentials.clientId !== undefined &&
  credentials.clientId !== "" &&
  credentials.clientSecret !== undefined &&
  credentials.clientSecret !== ""
    ? { clientId: credentials.clientId, clientSecret: credentials.clientSecret }
    : undefined;

export const createAuth = (opts: AuthOptions) => {
  const { db, baseURL, mailer, reviewer, secret, productionURL = baseURL } = opts;
  const resources = oauthResources(baseURL);
  const allScopes = [...DEFAULT_OAUTH_SCOPES, ...Object.keys(OAUTH_SCOPES)];
  const connectorScopes = [...DEFAULT_OAUTH_SCOPES, ...CONNECTOR_OAUTH_SCOPES];
  const socialProviders: SocialProviders = {};
  const google = configured(opts.google);

  if (google) {
    socialProviders.google = google;
  }

  const claude = configured(opts.claude);
  const chatgpt = configured(opts.chatgpt);

  const auth = betterAuth({
    // WARNING: never enable crossSubDomainCookies: {slug}.vibedgames.com serves untrusted game code.
    advanced: {
      crossSubDomainCookies: { enabled: false },
      defaultCookieAttributes: {
        sameSite: "lax",
        secure: true,
      },
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip"],
      },
    },
    baseURL:
      opts.allowedHosts === undefined
        ? baseURL
        : { allowedHosts: opts.allowedHosts, fallback: baseURL },
    database: drizzleAdapter(db, {
      provider: "sqlite",
    }),
    disabledPaths: ["/token"],
    hooks: { before: guardSignInCodes(mailer !== undefined) },
    plugins: [
      oAuthProxy({
        currentURL: baseURL,
        productionURL,
        secret: opts.oauthProxySecret,
      }),
      genericOAuth({
        config: [
          ...(claude === undefined ? [] : [claudeSignInOf(claude)]),
          ...(chatgpt === undefined ? [] : [chatgptSignInOf(chatgpt)]),
        ],
      }),
      bearer(),
      admin(),
      emailOTP({
        generateOTP: reviewerCodeOf(reviewer),
        sendVerificationOTP: codeSenderOf(mailer, reviewer),
      }),
      // WARNING: never enable the API-key plugin's session mocking; keys resolve only through verifyApiKey.
      apiKey({
        defaultPrefix: "vg_",
        rateLimit: { enabled: false },
        requireName: true,
      }),
      jwt(),
      errorResponsesLogged(),
      nativeLoopbackClients(),
      seedFailureContained(
        mcp({
          advertisedMetadata: { scopes_supported: connectorScopes },
          allowDynamicClientRegistration: true,
          allowUnauthenticatedClientRegistration: true,
          cachedResources: new Set([resources.mcp, resources.api]),
          clientRegistrationAllowedResources: [resources.mcp, resources.api],
          clientRegistrationAllowedScopes: allScopes,
          clientRegistrationDefaultResources: [resources.mcp, resources.api],
          clientRegistrationDefaultScopes: connectorScopes,
          consentPage: "/oauth/consent",
          loginPage: "/auth/login",
          refreshTokenReuseInterval: 30,
          resource: resources.mcp,
          resources: [{ identifier: resources.api, name: "Vibedgames API" }],
          scopes: allScopes,
        }),
      ),
      authorizeDefaults({ resource: resources.mcp, scopes: connectorScopes }),
      cimd({
        fetchClientMetadataResource,
        metadataProfile: "mcp-2026-07-28",
      }),
      oauthDeviceAuthorization({ expiresIn: "10m", verificationUri: "/device" }),
      seedFailureContained(firstPartyCliClient(resources.api)),
    ],
    rateLimit: {
      customRules: {
        "/oauth2/register": { max: 120, window: 60 },
        "/oauth2/token": false,
      },
      enabled: true,
      max: 10,
      storage: "database",
      window: 60,
    },
    secret,
    socialProviders,
    user: {
      additionalFields: {
        invitedByCode: { input: false, required: false, type: "string" },
      },
    },
  });

  return auth;
};

type CodeType = "sign-in" | "email-verification" | "forget-password" | "change-email";

const CODE_EMAILS = new Map([
  ["sign-in", signInCodeEmail],
  ["email-verification", confirmEmailCode],
]);

const codeSenderOf =
  (mailer: Mailer | undefined, reviewer: ReviewerSignIn | undefined) =>
  async ({ email, otp, type }: { email: string; otp: string; type: CodeType }) => {
    const message = CODE_EMAILS.get(type);

    if (message === undefined || !mailer || isReviewer(reviewer, email)) {
      return;
    }

    await mailer({ to: email, ...message(otp) });
  };

const SEND_CODE_PATH = "/email-otp/send-verification-otp";

const SIGN_IN_CODE_PATH = "/sign-in/email-otp";

// WARNING: better-auth checks no origin on a code's sign-in and answers success when its sender throws.
const guardSignInCodes = (mails: boolean) =>
  createAuthMiddleware(async (ctx) => {
    await requireClaudeIssuer(ctx);
    await requireChatGPTIssuer(ctx);

    if (ctx.path === SIGN_IN_CODE_PATH) {
      await formCsrfMiddleware(ctx);
    }

    if (ctx.path === SEND_CODE_PATH && !mails) {
      throw APIError.from("SERVICE_UNAVAILABLE", {
        code: "EMAIL_DISABLED",
        message: "Sign-in by email is unavailable: this site sends no email.",
      });
    }
  });

const LOOPBACK_REDIRECT = /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\//u;

const untypedRegistration = z.looseObject({
  application_type: z.never().optional(),
  redirect_uris: z.array(z.string()).min(1),
});

const loopbackRegistration = async (request: Request) => {
  if (request.method !== "POST" || !new URL(request.url).pathname.endsWith("/oauth2/register")) {
    return null;
  }

  const registration = untypedRegistration.safeParse(
    await request
      .clone()
      .json()
      .catch(() => null),
  );

  if (
    !registration.success ||
    !registration.data.redirect_uris.every((uri) => LOOPBACK_REDIRECT.test(uri))
  ) {
    return null;
  }

  return registration.data;
};

const withoutContentLength = (source: Headers) => {
  const headers = new Headers(source);
  headers.delete("content-length");

  return headers;
};

const nativeLoopbackClients = () =>
  ({
    id: "native-loopback-clients",
    onRequest: async (request: Request) => {
      const registration = await loopbackRegistration(request);

      return registration === null
        ? undefined
        : {
            request: new Request(request.url, {
              body: JSON.stringify({ ...registration, application_type: "native" }),
              headers: withoutContentLength(request.headers),
              method: "POST",
            }),
          };
    },
  }) satisfies BetterAuthPlugin;

const oauthErrorBody = z.object({
  error: z.string(),
  error_description: z.string().optional(),
});

const errorResponsesLogged = () =>
  ({
    id: "error-responses-logged",
    onResponse: async (response, ctx) => {
      if (response.status < 400 || response.status >= 500) {
        return;
      }

      const body = oauthErrorBody.safeParse(
        await response
          .clone()
          .json()
          .catch(() => null),
      );

      if (body.success) {
        ctx.logger.warn(
          `${response.status} ${body.data.error} ${body.data.error_description ?? ""}`,
        );
      }
    },
  }) satisfies BetterAuthPlugin;

const seedFailureContained: <P extends BetterAuthPlugin>(plugin: P) => P = <
  P extends BetterAuthPlugin,
>(
  plugin: P,
) => {
  const { init } = plugin;

  if (!init) {
    return plugin;
  }

  return {
    ...plugin,
    init: async (ctx) => {
      try {
        return await init(ctx);
      } catch (error) {
        ctx.logger.error(
          "OAuth provider init failed; OAuth is unavailable until it succeeds",
          error,
        );

        return {};
      }
    },
  };
};

const firstPartyCliClient = (apiResource: string) =>
  ({
    id: "first-party-cli-client",
    init: async (ctx) => {
      const existing = await ctx.adapter.findOne<{ scopes?: string[] | null }>({
        model: "oauthClient",
        where: [{ field: "clientId", value: CLI_OAUTH_CLIENT_ID }],
      });

      const now = new Date();

      if (!existing) {
        await ctx.adapter.create({
          data: {
            applicationType: "native",
            clientId: CLI_OAUTH_CLIENT_ID,
            createdAt: now,
            disabled: false,
            grantTypes: [DEVICE_CODE_GRANT_TYPE, "refresh_token"],
            name: "vg CLI",
            redirectUris: [],
            requirePKCE: false,
            responseTypes: [],
            scopes: CLI_OAUTH_SCOPES,
            skipConsent: true,
            tokenEndpointAuthMethod: "none",
            updatedAt: now,
            uri: "https://www.npmjs.com/package/vibedgames",
          },
          model: "oauthClient",
        });
      } else if (JSON.stringify(existing.scopes) !== JSON.stringify(CLI_OAUTH_SCOPES)) {
        await ctx.adapter.update({
          model: "oauthClient",
          update: { scopes: CLI_OAUTH_SCOPES, updatedAt: now },
          where: [{ field: "clientId", value: CLI_OAUTH_CLIENT_ID }],
        });
      }

      const bound = await ctx.adapter.findOne<{ id: string }>({
        model: "oauthClientResource",
        where: [
          { field: "clientId", value: CLI_OAUTH_CLIENT_ID },
          { field: "resourceId", value: apiResource },
        ],
      });

      if (!bound) {
        await ctx.adapter.create({
          data: { clientId: CLI_OAUTH_CLIENT_ID, createdAt: now, resourceId: apiResource },
          model: "oauthClientResource",
        });
      }
    },
  }) satisfies BetterAuthPlugin;

export type Auth = ReturnType<typeof createAuth>;

export type Session = Auth["$Infer"]["Session"];
