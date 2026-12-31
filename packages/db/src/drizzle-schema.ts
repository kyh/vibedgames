import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

import { user } from "./drizzle-schema-auth.ts";

/**
 * Credit codes: a signed-in user redeems one for `creditMicro` of generation
 * credit, at most once per user (`packages/service/src/credits/credit-ledger.ts`).
 * The table keeps its `invite_code` name from when these gated signup —
 * renaming it would be a table recreate.
 *
 * A code is "available" when `revokedAt IS NULL`, `expiresAt` is in the future
 * (or NULL), and `usedCount < maxUses` (or `maxUses IS NULL` for unlimited).
 * `user.invitedByCode` records the code a pre-launch account signed up with;
 * that signup counted as the code's use and carried the old $20 grant.
 */
export const inviteCode = sqliteTable(
  "invite_code",
  {
    code: text("code").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    /** Credit one redemption grants, in micro-USD. Pre-launch codes default to the old $20 grant. */
    creditMicro: integer("credit_micro").notNull().default(20_000_000),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    id: text("id").primaryKey().notNull(),
    maxUses: integer("max_uses").default(1),
    note: text("note"),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
    usedCount: integer("used_count").notNull().default(0),
  },
  (table) => [
    uniqueIndex("invite_code_code_unique").on(table.code),
    index("invite_code_created_by_idx").on(table.createdBy),
  ],
);

export const waitlist = sqliteTable(
  "waitlist",
  {
    email: text("email"),
    id: text("id").primaryKey().notNull(),
    source: text("source"),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  },
  (table) => [index("waitlist_user_id_idx").on(table.userId)],
);

/**
 * A user-owned game identified globally by a unique slug.
 * The active deployment (served at `{slug}.vibedgames.com`) is pinned via
 * `currentDeploymentId`. Each deploy is immutable; a new deploy replaces the
 * previous one atomically.
 */
export const game = sqliteTable(
  "game",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    currentDeploymentId: text("current_deployment_id"),
    forkedFromId: text("forked_from_id"),
    id: text("id").primaryKey().notNull(),
    name: text("name"),
    remixable: integer("remixable", { mode: "boolean" }).default(false).notNull(),
    slug: text("slug").notNull(),
    sourceCommit: text("source_commit"),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("game_slug_unique").on(table.slug),
    index("game_user_idx").on(table.userId),
  ],
);

/**
 * A single upload of a game. Files live in R2 under
 * `games/{gameId}/{deploymentId}/{path}` and are immutable for the life of
 * the deployment.
 */
export const deployment = sqliteTable(
  "deployment",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    fileCount: integer("file_count").notNull(),
    gameId: text("game_id")
      .notNull()
      .references(() => game.id, { onDelete: "cascade" }),
    id: text("id").primaryKey().notNull(),
    sourceBytes: integer("source_bytes"),
    sourceKey: text("source_key"),
    status: text("status", { enum: ["pending", "ready"] }).notNull(),
    totalBytes: integer("total_bytes").notNull(),
  },
  (table) => [index("deployment_game_idx").on(table.gameId)],
);

/**
 * File metadata for a deployment. Content lives in R2; this table records
 * path, mime, size, and sha256 for lookup and integrity.
 */
export const deploymentFile = sqliteTable(
  "deployment_file",
  {
    contentType: text("content_type").notNull(),
    deploymentId: text("deployment_id")
      .notNull()
      .references(() => deployment.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    r2Key: text("r2_key").notNull(),
    sha256: text("sha256").notNull(),
    size: integer("size").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.deploymentId, table.path],
      name: "deployment_file_pk",
    }),
  ],
);

/**
 * Append-only ledger of user credit movements, denominated in micro-USD
 * (1_000_000 = $1). A user's balance is `SUM(delta_micro)` — there is no
 * cached balance column, so the ledger can never disagree with itself.
 *
 * Idempotency lives in the `id`: entries that must exist at most once use a
 * deterministic id (`signup:{userId}`, `code:{codeId}:{userId}`,
 * `purchase:{checkoutSessionId}`, `hold:{requestId}`, `settle:{requestId}`,
 * `release:{requestId}`) inserted with ON CONFLICT DO NOTHING; admin grants
 * key on a client-minted idempotency key. Amounts never change once written; a
 * submit's hold takes its request id when the provider answers.
 */
export const creditEntry = sqliteTable(
  "credit_entry",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    /** Admin who issued a grant; null for system entries. */
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    /** Signed micro-USD. Positive = grant/refund, negative = charge. */
    deltaMicro: integer("delta_micro").notNull(),
    endpointId: text("endpoint_id"),
    id: text("id").primaryKey().notNull(),
    kind: text("kind", {
      enum: [
        "signup_grant",
        "admin_grant",
        "code_redeem",
        "purchase",
        "generation_hold",
        "generation_settle",
        "generation_release",
      ],
    }).notNull(),
    note: text("note"),
    /** Provider request id, set on generation_* entries. */
    requestId: text("request_id"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("credit_entry_user_idx").on(table.userId)],
);

/**
 * One row per generation submitted through the generate procedures, keyed by the
 * provider's request id (`reservation:{uuid}` until the provider answers the
 * submit). Tracks the credit lifecycle:
 *
 *   held    — an estimated hold was debited, before the provider was asked
 *   settled — the result fetch reported actual billable units and the hold
 *             was corrected to `settledMicro`
 *   released — the job failed/was cancelled and the hold was refunded
 *
 * The status transition out of `held` is a conditional UPDATE, so concurrent
 * result fetches settle exactly once. Rows that stay `held` (result never
 * fetched through the proxy) keep their estimated charge.
 */
export const generation = sqliteTable(
  "generation",
  {
    /** Actual units reported by the provider on the result fetch. */
    billedUnits: real("billed_units"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    endpointId: text("endpoint_id").notNull(),
    /** Estimated charge debited at submit, micro-USD. */
    holdMicro: integer("hold_micro").notNull(),
    requestId: text("request_id").primaryKey().notNull(),
    settledAt: integer("settled_at", { mode: "timestamp_ms" }),
    /** Final charge, micro-USD. Set when status leaves `held`. */
    settledMicro: integer("settled_micro"),
    status: text("status", { enum: ["held", "settled", "released"] }).notNull(),
    /** Provider pricing unit (e.g. "megapixels", "seconds"); null if unknown. */
    unit: text("unit"),
    /**
     * Micro-USD per unit at submit time; null when pricing could not answer,
     * or for an admin's submit to an unpriced endpoint (settle charges the hold).
     */
    unitPriceMicro: integer("unit_price_micro"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("generation_user_idx").on(table.userId)],
);

/** A frame sheet's layout, as the `reference-clip` recipe reports it. */
export interface ReferenceSheet {
  columns: number;
  frames: number;
  rows: number;
  start_ms: number;
  step_ms: number;
}

/** What a finished cut of a recording measured. */
export interface ReferenceCut {
  duration_ms: number;
  fps: number;
  moment: ReferenceSheet;
  overview: ReferenceSheet;
}

/** One thing that happens in a reference, and when. */
export interface ReferenceTiming {
  at_ms: number;
  what: string;
}

/** What an agent needs to use a prefab, beside the columns every reference has. */
export interface ReferencePrefabDetails {
  controls: { default: string; name: string; what: string }[];
  cost: { draw_calls: number; particles: number };
  credit: { license: string; name: string; url: string } | null;
  duration_ms: number | null;
  notes: string[];
  usage: string;
}

/** What an agent needs to use a model: its author's words, and what its file holds. */
export interface ReferenceModelDetails {
  animations: { duration_ms: number; name: string }[];
  bytes: number;
  credit: { license: string; name: string; url: string } | null;
  notes: string[];
  triangles: number;
  usage: string;
}

/** Who made a capture, and its file when it is a screenshot rather than a recording. */
export interface ReferenceCaptureDetails {
  credit: { license?: string; name: string; url: string } | null;
  screenshot: string | null;
}

/**
 * The references library, one row each, of any `kind`. Every row has a name,
 * a description, tags, timings and a `visibility`: a `private` one is for
 * admins, a `public` one is in every agent's search and on the site. Files are
 * in R2 under `references/{id}/{bundle}/`, and a folder there never changes.
 *
 * A `prefab` is code an agent copies into a game, always `ready`, with
 * `engine` and `details` set. Its author picks its `id`, and uploading that id
 * again points the row at the new files.
 *
 * A `model` is a 3D model an agent loads into a game. It is stored the same way,
 * with a GLB for code and no `engine`.
 *
 * A `capture` is a game to study. One that is a screenshot is `ready` at once,
 * with its file named in `details`. One that is a recording has a `sourceUrl`,
 * and `status` is where its cut is: `processing`, then `ready` or `failed`, and
 * `processing` again when it is cut anew. `cut` and `bundle` are the last
 * finished cut's, so a recording being cut again keeps showing the old one.
 */
export const reference = sqliteTable(
  "reference",
  {
    /** The folder of files it serves: a reference's last upload, or the job that made a recording's last cut. */
    bundle: text("bundle"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    /** What the finished cut measured, as the `reference-clip` recipe reports it. */
    cut: text("cut", { mode: "json" }).$type<ReferenceCut>(),
    description: text("description").default("").notNull(),
    details: text("details", { mode: "json" }).$type<
      ReferenceCaptureDetails | ReferenceModelDetails | ReferencePrefabDetails
    >(),
    engine: text("engine", { enum: ["three", "phaser"] }),
    error: text("error"),
    /** The game a capture is from, credited beside it. */
    game: text("game").default("").notNull(),
    id: text("id").primaryKey().notNull(),
    /** The media job cutting a recording's frames; null while it waits for a slot. */
    jobId: text("job_id"),
    kind: text("kind", { enum: ["prefab", "model", "capture"] }).notNull(),
    momentSeconds: real("moment_seconds"),
    name: text("name").default("").notNull(),
    /** Ids of prefabs that do what a capture shows. The column keeps the name from when they were called effects. */
    prefabs: text("effects", { mode: "json" }).$type<string[]>().default([]).notNull(),
    /** The recording a capture is cut from; null for a screenshot. */
    sourceUrl: text("source_url"),
    status: text("status", { enum: ["processing", "ready", "failed"] }).notNull(),
    tags: text("tags", { mode: "json" }).$type<string[]>().default([]).notNull(),
    take: text("take", { mode: "json" }).$type<string[]>().default([]).notNull(),
    timings: text("timings", { mode: "json" }).$type<ReferenceTiming[]>().default([]).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
    visibility: text("visibility", { enum: ["private", "public"] })
      .default("private")
      .notNull(),
  },
  (table) => [index("reference_visibility_idx").on(table.visibility, table.createdAt)],
);

/**
 * What a reference means, as numbers a search compares with its query's.
 * Derived data, rebuilt from its reference at any time: `digest` says which
 * text and model it was made from. It never says who may see the reference; a
 * search reads that from the reference's own row.
 */
export const searchEntry = sqliteTable("search_entry", {
  digest: text("digest").notNull(),
  embedding: text("embedding", { mode: "json" }).$type<number[]>().notNull(),
  referenceId: text("reference_id")
    .primaryKey()
    .notNull()
    .references(() => reference.id, { onDelete: "cascade" }),
});
