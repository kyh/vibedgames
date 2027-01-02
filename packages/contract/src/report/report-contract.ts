import { z } from "zod";

import { publicBase } from "../base.ts";
import { documented } from "../openapi.ts";
import { reportIssueInput } from "./report-schema.ts";

export const reportContract = {
  issue: publicBase
    .meta(
      documented({
        description:
          "Reports a problem with Vibedgames itself that only its developers can fix by changing its code: a tool, command, API or skill that still fails after a retry, answers wrongly or contradicts its description. It files a public GitHub issue, so describe the problem without the user's name, private code, file contents, tokens or private links. Not for a mistake in your own call, a sign-in the user declined, missing credit, a limit you reached or a bug in the user's game. Needs no account, so a broken sign-in can be reported too. Report each problem once. Returns the issue's URL, or the open issue that already has this title. Backs `vg report issue`.",
        errors: [412, 429, 502],
        summary: "Report a Vibedgames bug",
      }),
    )
    .input(reportIssueInput)
    .output(
      z.object({
        created: z.boolean().describe("False when an open issue already had this title."),
        guidance: z.string().describe("Free text for the agent: what to do next."),
        issue_url: z.url(),
        number: z.number().int(),
      }),
    ),
};
