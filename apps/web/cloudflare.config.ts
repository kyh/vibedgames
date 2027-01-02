import { bindings, defineConfig, triggers } from "cf/config";

const secrets = {
  BETTER_AUTH_SECRET: bindings.secret(),
  FAL_API_KEY: bindings.secret(),
  TYPESAFE_API_KEY: bindings.secret(),
};

const stripeSecrets = {
  STRIPE_SECRET_KEY: bindings.secret(),
  STRIPE_WEBHOOK_SECRET: bindings.secret(),
};

const socialSecrets = {
  CLAUDE_CLIENT_ID: bindings.secret(),
  CLAUDE_CLIENT_SECRET: bindings.secret(),
  GOOGLE_CLIENT_ID: bindings.secret(),
  GOOGLE_CLIENT_SECRET: bindings.secret(),
  OAUTH_PROXY_SECRET: bindings.secret(),
};

const openaiSecrets = {
  OPENAI_APPS_CHALLENGE: bindings.secret(),
};

const reviewerSecrets = {
  REVIEWER_CODE: bindings.secret(),
  REVIEWER_EMAIL: bindings.secret(),
};

const emailSecrets = {
  RESEND_API_KEY: bindings.secret(),
};

const artifactsNamespace = (name: string) => bindings.text(name);

const artifactsSecrets = {
  ARTIFACTS_ACCOUNT_ID: bindings.secret(),
  ARTIFACTS_API_TOKEN: bindings.secret(),
};

// WARNING: dev only; it points the source pages at the fake `pnpm e2e source` starts.
const localArtifacts = {
  ARTIFACTS_API_BASE_URL: bindings.secret(),
};

const issueTrackerSecrets = {
  GITHUB_ISSUES_TOKEN: bindings.secret(),
};

const storageSecrets = {
  R2_ACCESS_KEY_ID: bindings.secret(),
  R2_SECRET_ACCESS_KEY: bindings.secret(),
};

// WARNING: only production binds the recipe Worker; a Preview would otherwise run jobs on prod containers.
const recipeService = {
  MEDIA_JOBS: bindings.worker({ worker: "vibedgames-media" }),
};

// WARNING: Workers AI has no local stand-in, so local dev goes without it instead of needing a Cloudflare sign-in.
const deployedOnly = { AI: bindings.ai() };

const optionalSecrets = {
  ...stripeSecrets,
  ...socialSecrets,
  ...openaiSecrets,
  ...reviewerSecrets,
  ...emailSecrets,
  ...artifactsSecrets,
  ...issueTrackerSecrets,
  ...storageSecrets,
};

const PRODUCTION_HOSTS: string[] = [
  "vibedgames.com",
  "www.vibedgames.com",
  "vibedgames-web.*.workers.dev",
];

const PREVIEW_HOSTS: string[] = ["*-vibedgames-web.*.workers.dev"];

const LOCAL_HOSTS: string[] = ["localhost:*", "127.0.0.1:*"];

const S3_URL = "https://2afe2480349f71d80252735bbade2c93.r2.cloudflarestorage.com";

// WARNING: a Preview binds only preview D1/R2; never let it reach the prod database or bucket.
const previewEnv = {
  ...secrets,
  ARTIFACTS_NAMESPACE: artifactsNamespace("vibedgames-games-preview"),
  AUTH_ALLOWED_HOSTS: bindings.json(PREVIEW_HOSTS),
  DB: bindings.d1({ name: "vibedgames-preview" }),
  GAMES_BUCKET: bindings.r2({ name: "vibedgames-games-preview" }),
  OAUTH_PROXY_URL: bindings.text("https://www.vibedgames.com"),
  PRODUCTION_URL: bindings.text(""),
  R2_BUCKET_URL: bindings.text(`${S3_URL}/vibedgames-games-preview`),
};

const productionEnv = {
  ...secrets,
  ARTIFACTS_NAMESPACE: artifactsNamespace("vibedgames-games"),
  AUTH_ALLOWED_HOSTS: bindings.json(PRODUCTION_HOSTS),
  DB: bindings.d1({ id: "8aba7674-bee1-4532-b5f0-36243172cf81", name: "vibedgames" }),
  GAMES_BUCKET: bindings.r2({ name: "vibedgames-games" }),
  OAUTH_PROXY_URL: bindings.text("https://www.vibedgames.com"),
  PRODUCTION_URL: bindings.text("https://www.vibedgames.com"),
  R2_BUCKET_URL: bindings.text(`${S3_URL}/vibedgames-games`),
};

export default defineConfig(({ isPreview, mode }) => {
  const base = isPreview ? previewEnv : productionEnv;

  const hosts = isPreview ? PREVIEW_HOSTS : PRODUCTION_HOSTS;

  const deployed = isPreview
    ? { ...base, ...deployedOnly }
    : { ...base, ...deployedOnly, ...recipeService };

  const env: typeof base &
    Partial<
      typeof optionalSecrets & typeof localArtifacts & typeof recipeService & typeof deployedOnly
    > =
    mode === "production"
      ? deployed
      : {
          ...base,
          ...optionalSecrets,
          ...localArtifacts,
          ARTIFACTS_NAMESPACE: artifactsNamespace("vibedgames-games-dev"),
          AUTH_ALLOWED_HOSTS: bindings.json([...hosts, ...LOCAL_HOSTS]),
        };

  return {
    worker: {
      compatibilityDate: "2026-12-16",
      compatibilityFlags: ["nodejs_compat"],
      entrypoint: "@tanstack/react-start/server-entry",
      env,
      name: "vibedgames-web",
      observability: { enabled: true },
      // WARNING: a Preview must not claim the production hostnames.
      triggers: isPreview
        ? []
        : [
            triggers.fetch({ pattern: "vibedgames.com/*", zone: "vibedgames.com" }),
            triggers.fetch({ pattern: "www.vibedgames.com/*", zone: "vibedgames.com" }),
          ],
      workersDev: true,
    },
  };
});
