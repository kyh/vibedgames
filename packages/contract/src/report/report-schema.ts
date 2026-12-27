import { z } from "zod";

export const reportIssueInput = z.object({
  error: z
    .string()
    .trim()
    .max(4000)
    .optional()
    .describe("The error exactly as returned, its code and message included."),
  expected: z.string().trim().max(2000).optional().describe("What should have happened instead."),
  problem: z
    .string()
    .trim()
    .min(20)
    .max(4000)
    .describe("What went wrong, and why the call itself was right."),
  steps: z
    .string()
    .trim()
    .max(4000)
    .optional()
    .describe("The calls or commands that trigger it, in order, with their arguments."),
  title: z
    .string()
    .trim()
    .min(10)
    .max(120)
    .describe(
      "The fault in one line, naming the tool, e.g. `deploy returns 500 when slug has a digit`.",
    ),
  tool_name: z
    .string()
    .trim()
    .regex(/^[\w .-]{1,64}$/u, "must be a tool or command name")
    .optional()
    .describe("The MCP tool or `vg` command at fault, e.g. `asset_optimize`."),
});

export type ReportIssueInput = z.infer<typeof reportIssueInput>;
