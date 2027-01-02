import { z } from "zod";

import { protectedBase, requiresScope } from "../base.ts";
import { jsonValueSchema } from "../json.ts";
import { documented } from "../openapi.ts";
import { recipeJob } from "../asset/asset-contract.ts";
import { RECIPES } from "../asset/recipe-schema.ts";
import { decideInput } from "./playtest-schema.ts";

type HostedPlaytest = "playtest-canvas" | "playtest-run" | "playtest-scripted";

const hosted = (name: HostedPlaytest, backs: string) =>
  protectedBase.meta(requiresScope("playtest")).meta(
    documented({
      description: `${RECIPES[name].description} Runs in a Vibedgames container and bills its compute time to credits (from $0.01); follow a returned job_id with job status. Backs \`${backs} --where cloud\`; with a shell, \`${backs}\` runs it on the user's machine.`,
      errors: [400, 412, 429, 502],
      summary: RECIPES[name].title,
    }),
  );

export const playtestContract = {
  canvas: hosted("playtest-canvas", "vg playtest canvas")
    .input(RECIPES["playtest-canvas"].input)
    .output(recipeJob),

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

  run: hosted("playtest-run", "vg playtest run")
    .input(RECIPES["playtest-run"].input)
    .output(recipeJob),

  scripted: hosted("playtest-scripted", "vg playtest scripted")
    .input(RECIPES["playtest-scripted"].input)
    .output(recipeJob),
};
