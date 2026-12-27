import { reportIssueInput } from "@repo/contract/report/report-schema";
import { defineCommand } from "citty";
import { consola } from "consola";

import { authErrorCode, createClient } from "../lib/api.ts";
import { getToken, notLoggedIn } from "../lib/config.ts";
import { outputArgs, writeStructured } from "../lib/output.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";

const issueArgs = {
  error: { description: "The error exactly as printed.", type: "string" },
  expected: { description: "What should have happened instead.", type: "string" },
  problem: {
    description: "What went wrong, and why the command itself was right (20+ characters).",
    required: true,
    type: "string",
  },
  steps: {
    description: "The commands that trigger it, in order, with their arguments.",
    type: "string",
  },
  title: {
    description: "The fault in one line, naming the command (10–120 characters).",
    required: true,
    type: "string",
  },
  tool_name: {
    description: 'The command or MCP tool at fault, e.g. "asset optimize".',
    type: "string",
  },
  ...outputArgs,
} as const;

const issueCommand = defineCommand({
  args: issueArgs,
  meta: {
    description:
      "File a bug in Vibedgames itself as a public GitHub issue, when only a code change can fix it. Leave out names, emails, keys and private content. Same as the report_issue MCP tool.",
    name: "issue",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, issueArgs);

    const input = reportIssueInput.safeParse(args);

    if (!input.success) {
      for (const { message, path } of input.error.issues) {
        consola.error(`--${path.join(".")}: ${message}`);
      }

      process.exit(2);
    }

    if ((getToken() ?? "") === "") {
      consola.warn(notLoggedIn());
      process.exit(1);
    }

    try {
      const { created, number, url } = await createClient().report.issue(input.data);

      if (writeStructured({ created, number, url }, args)) {
        return;
      }

      consola.success(created ? `Filed ${url}` : `Already reported: ${url}`);
    } catch (error) {
      if (authErrorCode(error) === "UNAUTHORIZED") {
        consola.warn("Not authenticated. Run `vg login`, or check your VG_TOKEN / API key.");
      } else {
        consola.error(
          `Could not report it: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      process.exit(1);
    }
  },
});

export const reportCommand = defineCommand({
  meta: {
    description: "Report a bug in Vibedgames to its developers (`vg report issue --help`).",
    name: "report",
  },
  subCommands: { issue: issueCommand },
});
