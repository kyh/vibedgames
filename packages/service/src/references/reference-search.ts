import type {
  ListedReference,
  referencesSearchInput,
} from "@repo/contract/references/references-schema";
import type { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import { CLOSE_ENOUGH, embedQuery } from "./embed.ts";
import { listedReference, referenceDetail } from "./reference-view.ts";

type SearchInput = z.infer<typeof referencesSearchInput>;

const STOP_WORDS = new Set(
  "a an and as at by feel feels for from in into is it its like make makes of off on or out some something that the this to up when with".split(
    " ",
  ),
);

const RANK_OFFSET = 60;

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter((word) => word !== "" && !STOP_WORDS.has(word));

const matches = (word: string, wanted: string) =>
  word === wanted || (wanted.length > 2 && word.startsWith(wanted));

const wordScore = (reference: ListedReference, wanted: readonly string[]) => {
  const fields = [
    { weight: 5, words: wordsOf(reference.name) },
    { weight: 4, words: reference.tags.flatMap(wordsOf) },
    { weight: 2, words: wordsOf(reference.game ?? "") },
    { weight: 1, words: wordsOf(reference.description) },
  ];

  return wanted.reduce(
    (total, term) =>
      total +
      Math.max(
        0,
        ...fields.map(({ weight, words }) =>
          words.some((word) => matches(word, term)) ? weight : 0,
        ),
      ),
    0,
  );
};

const byRank = (scores: readonly number[]) =>
  scores.map((score) =>
    score > 0 ? 1 / (RANK_OFFSET + 1 + scores.filter((other) => other > score).length) : 0,
  );

const dot = (a: readonly number[], b: readonly number[]) =>
  a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);

const closeInMeaning = async (context: ORPCContext, query: string) => {
  if (!context.ai || query === "") {
    return new Map<string, number>();
  }

  try {
    const [entries, wanted] = await Promise.all([
      context.db.query.searchEntry.findMany({ columns: { embedding: true, referenceId: true } }),
      embedQuery(context.ai, query),
    ]);

    return new Map(
      entries
        .map(({ embedding, referenceId }) => [referenceId, dot(embedding, wanted)] as const)
        .filter(([, similarity]) => similarity >= CLOSE_ENOUGH),
    );
  } catch (error) {
    console.warn("[references] searched by words alone", error);

    return new Map<string, number>();
  }
};

const passes = (reference: ListedReference, { engine, kind, tag }: SearchInput) =>
  (kind === undefined || reference.kind === kind) &&
  (engine === undefined || reference.engine === engine) &&
  (tag === undefined || reference.tags.includes(tag));

const bestFirst = (
  references: readonly ListedReference[],
  query: string,
  similarities: ReadonlyMap<string, number>,
) => {
  const wanted = wordsOf(query);
  const similarity = references.map(({ id }) => similarities.get(id) ?? 0);
  const words = byRank(references.map((reference) => wordScore(reference, wanted)));
  const meanings = byRank(similarity);

  return references
    .flatMap((reference, i) => {
      const isExact = reference.id === query || reference.name.toLowerCase() === query;
      const score = (words[i] ?? 0) + (meanings[i] ?? 0) + (isExact ? 1 : 0);

      return score > 0 ? [{ reference, score, similarity: similarity[i] ?? 0 }] : [];
    })
    .toSorted((a, b) => b.score - a.score || b.similarity - a.similarity)
    .map(({ reference }) => reference);
};

/**
 * The public references that pass the filters and match the query, best first,
 * or newest first without one. Words and meaning rank them separately and each
 * adds `1 / (60 + rank)`, so neither scale drowns the other, and the closer
 * meaning breaks a tie; one whose id or name is the query goes first. Words
 * alone find things without a model, or when it does not answer.
 */
export const searchLibrary = async (context: ORPCContext, input: SearchInput) => {
  const [rows, similarities] = await Promise.all([
    context.db.query.reference.findMany({
      orderBy: { createdAt: "desc" },
      where: { visibility: "public" },
    }),
    closeInMeaning(context, input.query),
  ]);

  const library = rows.flatMap((row) => {
    const detail = referenceDetail(context, row);

    return detail === null ? [] : [listedReference(detail)];
  });

  const kept = library.filter((reference) => passes(reference, input));

  return {
    found: input.query === "" ? kept : bestFirst(kept, input.query.toLowerCase(), similarities),
    tags: [...new Set(library.flatMap(({ tags }) => tags))].toSorted(),
  };
};
