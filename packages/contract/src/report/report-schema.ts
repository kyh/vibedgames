import { z } from "zod";

export const reportIssueInput = z.object({
  call: z
    .string()
    .trim()
    .max(4000)
    .optional()
    .describe("The call or command that went wrong, cut down to what reproduces it."),
  error: z.string().trim().max(4000).optional().describe("The error you got back, word for word."),
  problem: z
    .string()
    .trim()
    .min(1)
    .max(4000)
    .describe("What you were doing, what happened, and what should have happened instead."),
  title: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .describe('The problem in one line, e.g. "deploy returns 500 when the slug has a digit".'),
  tool_name: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe("The tool, `vg` command or skill it happened with, e.g. `model_optimize`."),
});

export type ReportIssueInput = z.infer<typeof reportIssueInput>;
