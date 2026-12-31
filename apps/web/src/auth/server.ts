import type {
  ArtifactsConfig,
  BillingConfig,
  DecisionProviderConfig,
  IssueTrackerConfig,
  MediaJobs,
  MediaProviderConfig,
  ModelRunner,
  R2Config,
  UrlSigning,
} from "@repo/service/orpc";
import { createAuth as initAuth } from "@repo/service/identity/auth";
import { mailerOf, NO_EMAIL_WARNING } from "@repo/service/email/mailer";
import { oauthResources } from "@repo/service/identity/oauth-resources";
import { reviewerSignInOf } from "@repo/service/identity/reviewer-sign-in";
import { createORPCContext } from "@repo/service/orpc";
import { createDb } from "@repo/db/drizzle-client";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { resolveDynamicBaseURL } from "better-auth";
import { waitUntil } from "cloudflare:workers";

import { getCloudflareEnv } from "#/lib/cloudflare.ts";

type Env = ReturnType<typeof getCloudflareEnv>;

const authInstances = new WeakMap<Env, Map<string, ReturnType<typeof initAuth>>>();

let warnedNoEmail = false;

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1"]);

const authFor = (
  env: Env,
  db: ReturnType<typeof createDb>,
  allowedHosts: string[],
  baseUrl: string,
  productionUrl: string,
  mailer: ReturnType<typeof mailerOf>,
) => {
  let byOrigin = authInstances.get(env);

  if (!byOrigin) {
    byOrigin = new Map();
    authInstances.set(env, byOrigin);
  }

  let auth = byOrigin.get(baseUrl);

  if (!auth) {
    if (!mailer && !warnedNoEmail) {
      warnedNoEmail = true;
      console.warn(NO_EMAIL_WARNING);
    }

    auth = initAuth({
      allowedHosts,
      baseURL: baseUrl,
      claude: { clientId: env.CLAUDE_CLIENT_ID, clientSecret: env.CLAUDE_CLIENT_SECRET },
      db,
      google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET },
      mailer,
      oauthProxySecret: env.OAUTH_PROXY_SECRET === "" ? undefined : env.OAUTH_PROXY_SECRET,
      productionURL: env.OAUTH_PROXY_URL ?? productionUrl,
      reviewer: reviewerSignInOf(env.REVIEWER_EMAIL, env.REVIEWER_CODE),
      secret: env.BETTER_AUTH_SECRET,
    });
    byOrigin.set(baseUrl, auth);
    // WARNING: init fetches (Claude discovery) belong to this request; without waitUntil a cached instance awaits them forever once it ends.
    waitUntil(auth.$context);
  }

  return auth;
};

const s3AccessOf = ({
  R2_ACCESS_KEY_ID: accessKeyId = "",
  R2_BUCKET_URL: bucketUrl,
  R2_SECRET_ACCESS_KEY: secretAccessKey = "",
}: Env) =>
  accessKeyId === "" || secretAccessKey === ""
    ? undefined
    : { accessKeyId, bucketUrl, secretAccessKey };

export const getServerContext = () => {
  const env = getCloudflareEnv();
  const db = createDb(env.DB);

  const allowedHosts = [...env.AUTH_ALLOWED_HOSTS];
  const baseUrl = resolveDynamicBaseURL({ allowedHosts }, new Headers(getRequestHeaders()), "");
  const isLocalhost = LOOPBACK_HOSTNAMES.has(new URL(baseUrl).hostname);

  const productionUrl = env.PRODUCTION_URL || baseUrl;

  const mailer = mailerOf({ apiKey: env.RESEND_API_KEY, local: isLocalhost });
  const auth = authFor(env, db, allowedHosts, baseUrl, productionUrl, mailer);

  const r2: R2Config = {
    bucket: env.GAMES_BUCKET,
    s3: s3AccessOf(env),
    siteUrl: isLocalhost ? baseUrl : productionUrl,
  };

  const artifacts: ArtifactsConfig | undefined =
    env.ARTIFACTS_ACCOUNT_ID !== undefined &&
    env.ARTIFACTS_ACCOUNT_ID !== "" &&
    env.ARTIFACTS_API_TOKEN !== undefined &&
    env.ARTIFACTS_API_TOKEN !== ""
      ? {
          accountId: env.ARTIFACTS_ACCOUNT_ID,
          apiBaseUrl: env.ARTIFACTS_API_BASE_URL === "" ? undefined : env.ARTIFACTS_API_BASE_URL,
          apiToken: env.ARTIFACTS_API_TOKEN,
          namespace: env.ARTIFACTS_NAMESPACE,
        }
      : undefined;

  const signing: UrlSigning | undefined = env.BETTER_AUTH_SECRET
    ? { baseUrl, secret: env.BETTER_AUTH_SECRET }
    : undefined;

  const media: MediaProviderConfig = {
    fal: env.FAL_API_KEY,
    falDocsBaseUrl: env.FAL_DOCS_BASE_URL,
    falPlatformBaseUrl: env.FAL_PLATFORM_BASE_URL,
    falQueueBaseUrl: env.FAL_QUEUE_BASE_URL,
  };

  const decision: DecisionProviderConfig = {
    tokenSecret: env.BETTER_AUTH_SECRET,
    typesafe: env.TYPESAFE_API_KEY,
    typesafeBaseUrl: env.TYPESAFE_BASE_URL,
  };

  const billing: BillingConfig = {
    stripeApiBaseUrl: env.STRIPE_API_BASE_URL,
    stripeSecretKey: env.STRIPE_SECRET_KEY,
    stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET,
  };

  const issueTracker: IssueTrackerConfig = {
    apiBaseUrl: env.GITHUB_API_BASE_URL,
    token: env.GITHUB_ISSUES_TOKEN,
  };

  const recipeService: MediaJobs | undefined = env.MEDIA_JOBS;

  const mediaJobs: MediaJobs | undefined =
    recipeService === undefined
      ? undefined
      : { fetch: async (request) => await recipeService.fetch(request) };

  const workersAi = env.AI;

  const ai: ModelRunner | undefined =
    workersAi === undefined
      ? undefined
      : { run: async (model, inputs, options) => await workersAi.run(model, inputs, options) };

  return {
    ai,
    artifacts,
    auth,
    baseUrl,
    billing,
    db,
    decision,
    issueTracker,
    media,
    mediaJobs,
    productionUrl,
    r2,
    sendsEmail: mailer !== undefined,
    signing,
  };
};

/** The social sign-in providers this deployment has credentials for, in button order. */
export const socialSignInProviders = () => {
  const providers = getServerContext().auth.options.socialProviders ?? {};
  const env = getCloudflareEnv();
  const claude = Boolean(env.CLAUDE_CLIENT_ID) && Boolean(env.CLAUDE_CLIENT_SECRET);

  return (["google", "claude"] as const).filter((id) =>
    id === "claude" ? claude : id in providers,
  );
};

/**
 * Which protected resource a request is for: OAuth access tokens are
 * audience-bound, so one granted for MCP never drives the API and back.
 */
export type OAuthSurface = keyof ReturnType<typeof oauthResources>;

/**
 * The one place the Worker bindings are mapped onto the oRPC context.
 *
 * Both transports go through it — the `/api/orpc/$` route and the in-process
 * SSR client in `lib/orpc.tsx` — so a binding added here can't reach one and
 * silently miss the other.
 */
export const createRpcContext = async (headers: Headers, surface: OAuthSurface = "api") => {
  const {
    ai,
    artifacts,
    baseUrl,
    db,
    auth: betterAuth,
    billing,
    productionUrl,
    r2,
    media,
    mediaJobs,
    decision,
    issueTracker,
    sendsEmail,
    signing,
  } = getServerContext();

  return await createORPCContext({
    ai,
    artifacts,
    auth: betterAuth,
    billing,
    db,
    decision,
    headers,
    issueTracker,
    media,
    mediaJobs,
    oauthResource: oauthResources(baseUrl)[surface],
    productionURL: productionUrl,
    r2,
    sendsEmail,
    signing,
  });
};

/**
 * Shorthand for handlers that only need `auth` (e.g. `api/auth.$.ts`).
 *
 * Builds the context once per access so the same betterAuth instance is
 * reused for both the handler and any internal getSession calls.
 */
export const auth = {
  handler: async (request: Request) => {
    const { auth: betterAuth } = getServerContext();

    return await betterAuth.handler(request);
  },
};
