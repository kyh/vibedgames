import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { createDb } from "@repo/db/drizzle-client";

import type { R2BucketLike } from "./storage/signed-urls.ts";

const dbPackage = path.dirname(
  path.dirname(fileURLToPath(import.meta.resolve("@repo/db/drizzle-schema"))),
);

const schemaStatements = () =>
  execFileSync(
    process.execPath,
    [
      path.join(dbPackage, "node_modules/drizzle-kit/bin.js"),
      "export",
      "--config",
      "drizzle.config.export.ts",
    ],
    { cwd: dbPackage, encoding: "utf-8" },
  )
    .split(/;\s*\n/u)
    .map((statement) => statement.trim())
    .filter((statement) => statement !== "");

/**
 * Starts a local D1 (Miniflare's, the one `wrangler dev` runs) holding the
 * whole schema, empty, and the drizzle client over it, with an empty R2 bucket
 * beside it.
 */
export const startD1 = async () => {
  const miniflare = new Miniflare({
    workers: [
      {
        config: {
          compatibilityDate: "2026-12-16",
          env: { DB: { type: "d1" }, GAMES_BUCKET: { type: "r2" } },
          manifest: {
            mainModule: "index.js",
            modules: {
              "index.js": {
                contents: "export default { fetch: () => new Response(null, { status: 404 }) };",
                type: "esm",
              },
            },
          },
          name: "d1",
        },
      },
    ],
  });

  const { DB: d1, GAMES_BUCKET: bucket } = await miniflare.getBindings<{
    DB: D1Database;
    GAMES_BUCKET: R2BucketLike;
  }>();

  await d1.batch(schemaStatements().map((statement) => d1.prepare(statement)));

  return {
    bucket,
    close: async () => {
      await miniflare.dispose();
    },
    db: createDb(d1),
  };
};
