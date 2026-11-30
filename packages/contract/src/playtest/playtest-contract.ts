import { z } from "zod";

import { protectedBase, requiresScope } from "../base.ts";
import { jsonValueSchema } from "../json.ts";
import { documented } from "../openapi.ts";
import { decideInput } from "./playtest-schema.ts";

export const playtestContract = {
  decide: protectedBase
    .meta(requiresScope("playtest"))
    .meta(
      documented({
        description:
          "Asks the decision model typed questions (yes/no, choice, score) about a JSON game state and returns its answers verbatim. Backs `vg playtest run`.",
        errors: [412, 413, 429, 502],
        summary: "Ask the playtest decision model",
      }),
    )
    .input(decideInput)
    .output(
      jsonValueSchema.describe("The decision model's reply; `answers` is keyed by question label."),
    ),

  session: protectedBase
    .meta(requiresScope("playtest"))
    .meta(
      documented({
        description:
          "Mints a short-lived token, bound to the caller, that an in-page playtester presents to /api/playtest/decide. It grants nothing else.",
        errors: [412],
        summary: "Mint a playtest token",
      }),
    )
    .output(
      z.object({
        expiresAt: z.number().int().describe("Unix epoch milliseconds."),
        token: z.string(),
      }),
    ),
};
