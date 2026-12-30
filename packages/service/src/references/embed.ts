import { z } from "zod";

import type { ORPCContext } from "../orpc.ts";

/** The model the index and its queries share; its vectors compare only with its own. */
export const EMBEDDING_MODEL = "@cf/google/embeddinggemma-2";

const DIMENSIONS = 256;

const vectors = z.object({
  data: z.array(z.object({ embedding: z.array(z.number()).length(DIMENSIONS) })),
});

/** Turns texts into vectors of length 1, in order; throws when the model does not answer in time. */
export const embed = async (
  ai: NonNullable<ORPCContext["ai"]>,
  input: string[],
  timeoutMs: number,
) => {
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
