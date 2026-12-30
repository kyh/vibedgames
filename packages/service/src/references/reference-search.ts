import type { ListedReference } from "@repo/contract/references/references-schema";

import type { ORPCContext } from "../orpc.ts";
import { embed } from "./embed.ts";

interface Candidate {
  /** What it means, when the index has it. */
  embedding: readonly number[] | null;
  reference: ListedReference;
}

interface Filters {
  engine?: string | undefined;
  kind?: string | undefined;
  query: string;
  tag?: string | undefined;
}

const STOP_WORDS = new Set(
  "a an and as at by feel feels for from in into is it its like make makes of off on or out some something that the this to up when with".split(
    " ",
  ),
);

const QUERY_TIMEOUT_MS = 2200;
const CLOSE_ENOUGH = 0.72;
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

const meaningScore = (embedding: Candidate["embedding"], wanted: readonly number[] | null) => {
  if (embedding === null || wanted === null) {
    return 0;
  }

  const similarity = embedding.reduce((sum, value, i) => sum + value * (wanted[i] ?? 0), 0);

  return similarity >= CLOSE_ENOUGH ? similarity : 0;
};

const byRank = (scores: readonly number[]) =>
  scores.map((score) =>
    score > 0 ? 1 / (RANK_OFFSET + 1 + scores.filter((other) => other > score).length) : 0,
  );

/** What a query means, or null without a model or when it does not answer: words alone then find it. */
export const queryMeaning = async (context: ORPCContext, query: string) => {
  if (!context.ai || query === "") {
    return null;
  }

  try {
    const [meaning] = await embed(
      context.ai,
      [`task: search result | query: ${query}`],
      QUERY_TIMEOUT_MS,
    );

    return meaning ?? null;
  } catch (error) {
    console.warn("[references] searched by words alone", error);

    return null;
  }
};

/**
 * The references that pass the filters and match the query, best first. Words
 * and meaning rank them separately and each adds `1 / (60 + rank)`, so neither
 * scale drowns the other, and the closer meaning breaks a tie; one whose id or
 * name is the query goes first. A meaning counts from a similarity of 0.72: on the first 27 references, the
 * best match was 0.73 or more for queries they answer, and 0.71 or less for
 * queries they do not. Measure it again when the model changes.
 */
export const searchReferences = (
  candidates: readonly Candidate[],
  filters: Filters,
  meaning: readonly number[] | null,
) => {
  const query = filters.query.toLowerCase();

  const kept = candidates.filter(
    ({ reference }) =>
      (filters.kind === undefined || reference.kind === filters.kind) &&
      (filters.engine === undefined || reference.engine === filters.engine) &&
      (filters.tag === undefined || reference.tags.includes(filters.tag)),
  );

  if (query === "") {
    return kept.map(({ reference }) => reference);
  }

  const wanted = wordsOf(query);
  const words = byRank(kept.map(({ reference }) => wordScore(reference, wanted)));
  const similarity = kept.map(({ embedding }) => meaningScore(embedding, meaning));
  const meanings = byRank(similarity);

  return kept
    .flatMap(({ reference }, i) => {
      const isExact = reference.id === query || reference.name.toLowerCase() === query;
      const score = (words[i] ?? 0) + (meanings[i] ?? 0) + (isExact ? 1 : 0);

      return score > 0 ? [{ reference, score, similarity: similarity[i] ?? 0 }] : [];
    })
    .toSorted((a, b) => b.score - a.score || b.similarity - a.similarity)
    .map(({ reference }) => reference);
};
