import { reportIssueInput } from "@repo/contract/report/report-schema";
import { defineCommand } from "citty";
import { consola } from "consola";

import { createPublicClient } from "../lib/api.ts";
import { flagName } from "../lib/media-args.ts";
import { outputArgs, writeStructured } from "../lib/output.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";

const issueArgs = {
  call: {
    description: "The command that went wrong, cut down to what reproduces it.",
    type: "string",
  },
  error: { description: "The error exactly as printed.", type: "string" },
  problem: {
    description: "What you were doing, what happened, and what should have happened instead.",
    required: true,
    type: "string",
  },
  title: {
    description: "The problem in one line, naming the command (up to 120 characters).",
    required: true,
    type: "string",
  },
  "tool-name": {
    description: 'The command, MCP tool or skill it happened with, e.g. "asset optimize".',
    type: "string",
  },
  ...outputArgs,
} as const;

const issueCommand = defineCommand({
  args: issueArgs,
  meta: {
    description:
      "File a bug in Vibedgames itself as a public GitHub issue, when only a code change can fix it (no login needed). Leave out names, emails, keys and private content. Same as the report_issue MCP tool.",
    name: "issue",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, issueArgs);

    const input = reportIssueInput.safeParse({ ...args, tool_name: args["tool-name"] });

    if (!input.success) {
      for (const { message, path } of input.error.issues) {
        consola.error(`--${flagName(path.join("."))}: ${message}`);
      }

      process.exit(2);
    }

    try {
      const {
        created,
        issue_url: issueUrl,
        number,
      } = await createPublicClient().report.issue(input.data);

      if (writeStructured({ created, issue_url: issueUrl, number }, args)) {
        return;
      }

      consola.success(created ? `Filed ${issueUrl}` : `Already reported: ${issueUrl}`);
    } catch (error) {
      consola.error(
        `Could not report it: ${error instanceof Error ? error.message : String(error)}`,
      );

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
