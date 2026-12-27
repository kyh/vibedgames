import { z } from "zod";

import { protectedBase, requiresScope } from "../base.ts";
import { documented } from "../openapi.ts";
import { reportIssueInput } from "./report-schema.ts";

export const reportContract = {
  issue: protectedBase
    .meta(requiresScope("profile"))
    .meta(
      documented({
        description:
          "Files a bug in Vibedgames itself (a tool, command, API or skill) for its developers, as a public GitHub issue. For faults only a code change can fix: a tool that keeps failing on valid input, returns a wrong result or contradicts its description. Not for bugs in the user's game, bad arguments, sign-in, credit or a failure a retry clears. The issue is public: leave out names, emails, keys, private URLs and the user's own content. Returns the issue's URL, or the open issue that already has this title. Backs `vg report issue`.",
        errors: [412, 429, 502],
        summary: "Report a Vibedgames bug",
      }),
    )
    .input(reportIssueInput)
    .output(
      z.object({
        created: z.boolean().describe("False when an open issue already had this title."),
        number: z.number().int(),
        url: z.string(),
      }),
    ),
};
