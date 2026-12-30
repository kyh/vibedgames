import { createHash } from "node:crypto";
import { searchEntry } from "@repo/db/drizzle-schema";

import type { ORPCContext } from "../orpc.ts";
import { embed, EMBEDDING_MODEL } from "./embed.ts";
import type { ReferenceRow } from "./reference-view.ts";

const MOST_AT_ONCE = 50;
const INDEX_TIMEOUT_MS = 10_000;
const DECIMALS = 5;

const textOf = ({ description, game, name, tags }: ReferenceRow) =>
  `title: ${name} | text: ${[description, ...tags, game].filter(Boolean).join(" ")}`;

const digestOf = (text: string) =>
  createHash("sha256").update(`${EMBEDDING_MODEL}\n${text}`).digest("hex");

const embedOutdated = async (context: ORPCContext, ai: NonNullable<ORPCContext["ai"]>) => {
  const rows = await context.db.query.reference.findMany({
    where: { name: { ne: "" }, status: "ready" },
    with: { entry: { columns: { digest: true } } },
  });

  const outdated = rows
    .map((row) => ({ kept: row.entry?.digest, referenceId: row.id, text: textOf(row) }))
    .map((row) => ({ ...row, digest: digestOf(row.text) }))
    .filter(({ digest, kept }) => digest !== kept)
    .slice(0, MOST_AT_ONCE);

  if (outdated.length === 0) {
    return;
  }

  const embeddings = await embed(
    ai,
    outdated.map(({ text }) => text),
    INDEX_TIMEOUT_MS,
  );

  await Promise.all(
    outdated.map(async ({ digest, referenceId }, i) => {
      const embedding = (embeddings[i] ?? []).map((value) => Number(value.toFixed(DECIMALS)));

      await context.db
        .insert(searchEntry)
        .values({ digest, embedding, referenceId })
        .onConflictDoUpdate({ set: { digest, embedding }, target: searchEntry.referenceId });
    }),
  );
};

/**
 * Brings the search index up to date with the library, after anything in it
 * changed. It never throws: a reference it could not index is still found by
 * its words, and the next change to any reference tries it again.
 */
export const syncSearch = async (context: ORPCContext) => {
  if (!context.ai) {
    return;
  }

  try {
    await embedOutdated(context, context.ai);
  } catch (error) {
    console.warn("[references] search index not updated", error);
  }
};
