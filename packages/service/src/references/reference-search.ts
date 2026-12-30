import type { ListedReference } from "@repo/contract/references/references-schema";

interface Filters {
  engine?: string | undefined;
  kind?: string | undefined;
  query: string;
  tag?: string | undefined;
}

const STOP_WORDS = new Set(["a", "an", "and", "for", "in", "of", "on", "the", "to", "with"]);

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter((word) => word !== "" && !STOP_WORDS.has(word));

const matches = (word: string, wanted: string) =>
  word === wanted || (wanted.length > 2 && word.startsWith(wanted));

const scoreOf = (reference: ListedReference, wanted: readonly string[]) => {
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

/** The references that pass the filters and match any word of the query, best match first. */
export const searchReferences = (references: readonly ListedReference[], filters: Filters) => {
  const wanted = wordsOf(filters.query);

  const kept = references.filter(
    (reference) =>
      (filters.kind === undefined || reference.kind === filters.kind) &&
      (filters.engine === undefined || reference.engine === filters.engine) &&
      (filters.tag === undefined || reference.tags.includes(filters.tag)),
  );

  if (wanted.length === 0) {
    return kept;
  }

  return kept
    .flatMap((reference) => {
      const score = scoreOf(reference, wanted);

      return score > 0 ? [{ reference, score }] : [];
    })
    .toSorted((a, b) => b.score - a.score)
    .map(({ reference }) => reference);
};
