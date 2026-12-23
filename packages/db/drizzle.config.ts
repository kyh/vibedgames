import type { Config } from "drizzle-kit";

import { remoteD1Credentials } from "./env.ts";

/**
 * Drizzle Kit configuration for Cloudflare D1.
 *
 * For local development, use `drizzle.config.local.ts` (`pnpm db:push`, `studio`),
 * which points at the local SQLite file under `apps/web/.cloudflare/state/v3/d1`.
 *
 * A remote push (`push:remote`, `push:preview`) reads:
 *   CLOUDFLARE_ACCOUNT_ID
 *   CLOUDFLARE_DATABASE_ID
 *   CLOUDFLARE_D1_TOKEN
 */
export default {
  dbCredentials: remoteD1Credentials(),
  dialect: "sqlite",
  driver: "d1-http",
  schema: ["./src/drizzle-schema-auth.ts", "./src/drizzle-schema.ts"],
} satisfies Config;
