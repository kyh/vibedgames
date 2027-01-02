import { z } from "zod";

import { MAX_WAIT_SECONDS } from "../generate/generate-schema.ts";

/** A file a hosted job reads, by the URL generate or another step returned. */
export const mediaUrl = (what: string) =>
  z
    .url({ protocol: /^https?$/u })
    .describe(
      `${what}: a URL generate or another asset step returned, or a local file put through generate upload`,
    );

/** How long a call waits for its job before it answers with the job's id. */
export const waitSeconds = z
  .number()
  .int()
  .min(0)
  .max(MAX_WAIT_SECONDS)
  .default(20)
  .describe("How long to wait for the job before returning its id to follow with job status");
