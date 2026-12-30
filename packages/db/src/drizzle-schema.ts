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
    id: text("id").primaryKey().notNull(),
    name: text("name"),
    slug: text("slug").notNull(),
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

/** What a finished cut of a clip measured. */
export interface ReferenceCut {
  duration_ms: number;
  fps: number;
  height: number;
  moment: ReferenceSheet;
  overview: ReferenceSheet;
  width: number;
}

/** One thing that happens in a clip, and when. */
export interface ReferenceTiming {
  at_ms: number;
  what: string;
}

/**
 * A recorded gameplay clip in the references library. Its media is in R2 under `references/{id}/{cutId}/`:
 * the last finished cut's, so a clip being cut again keeps showing the old one.
 */
export const referenceClip = sqliteTable(
  "reference_clip",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    /** What the finished cut measured, as the `reference-clip` recipe reports it; null before the first. */
    cut: text("cut", { mode: "json" }).$type<ReferenceCut>(),
    /** The finished cut's folder in R2. */
    cutId: text("cut_id"),
    effects: text("effects", { mode: "json" }).$type<string[]>().default([]).notNull(),
    error: text("error"),
    game: text("game").default("").notNull(),
    id: text("id").primaryKey().notNull(),
    /** The media job cutting its frames; null while it waits for a slot. */
    jobId: text("job_id"),
    momentSeconds: real("moment_seconds"),
    /** Set while every agent and the site can see it. */
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    sourceUrl: text("source_url").notNull(),
    state: text("state", { enum: ["processing", "ready", "failed"] }).notNull(),
    summary: text("summary").default("").notNull(),
    tags: text("tags", { mode: "json" }).$type<string[]>().default([]).notNull(),
    take: text("take", { mode: "json" }).$type<string[]>().default([]).notNull(),
    timings: text("timings", { mode: "json" }).$type<ReferenceTiming[]>().default([]).notNull(),
    title: text("title").default("").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("reference_clip_published_idx").on(table.publishedAt)],
);

/**
 * One uploaded version of an effect in the references library: code an agent
 * copies into a game. Its code and pictures are in R2 under `references/{id}/`
 * and never change; a new upload is a new row. At most one version of a
 * `slug` is live and one is a draft.
 */
export const referenceEffect = sqliteTable(
  "reference_effect",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    id: text("id").primaryKey().notNull(),
    /** Its `effect.json`, which the contract's `effectMeta` describes. */
    meta: text("meta", { mode: "json" }).$type<unknown>().notNull(),
    /** The id agents ask for, `hit-burst`; every version of an effect shares it. */
    slug: text("slug").notNull(),
    state: text("state", { enum: ["draft", "live", "old"] }).notNull(),
  },
  (table) => [index("reference_effect_slug_state_idx").on(table.slug, table.state)],
);
