import { z } from "zod";

import type { ORPCContext } from "../orpc.ts";

type Model = NonNullable<ORPCContext["ai"]>;

/** The model the index and its queries share; its vectors compare only with its own. */
export const EMBEDDING_MODEL = "@cf/google/embeddinggemma-2";

/**
 * How similar a reference must be to a query to count as a match. On the first
 * 27 references the best match was 0.73 or more for queries they answer, and
 * 0.71 or less for queries they do not. Measure it again when the model changes.
 */
export const CLOSE_ENOUGH = 0.72;

const DIMENSIONS = 256;
const DOCUMENTS_TIMEOUT_MS = 10_000;
const QUERY_TIMEOUT_MS = 2200;

const vectors = z.object({
  data: z.array(z.object({ embedding: z.array(z.number()).length(DIMENSIONS) })),
});

const embed = async (ai: Model, input: string[], timeoutMs: number) => {
  const answer = await ai.run(
    EMBEDDING_MODEL,
    { dimensions: DIMENSIONS, input },
    { signal: AbortSignal.timeout(timeoutMs) },
  );

  const { data } = vectors.parse(answer);

  if (data.length !== input.length) {
    throw new Error(`Asked for ${input.length} embeddings and got ${data.length}.`);
  }

  return data.map(({ embedding }) => {
    const length = Math.hypot(...embedding);

    return embedding.map((value) => value / length);
  });
};

/** A reference's text in the form the model was trained to read a document in. */
export const asDocument = ({ text, title }: { text: string; title: string }) =>
  `title: ${title} | text: ${text}`;

/** Turns texts from `asDocument` into vectors of length 1, in order; throws when the model does not answer in time. */
export const embedDocuments = async (ai: Model, documents: string[]) =>
  await embed(ai, documents, DOCUMENTS_TIMEOUT_MS);

/** Turns a search query into a vector to compare with documents'; throws when the model does not answer in time. */
export const embedQuery = async (ai: Model, query: string) => {
  const [vector = []] = await embed(
    ai,
    [`task: search result | query: ${query}`],
    QUERY_TIMEOUT_MS,
  );

  return vector;
};
