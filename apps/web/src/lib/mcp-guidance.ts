import type { ORPCErrorCode } from "@orpc/server";
import { COMMON_ERROR_STATUSES, ORPCError } from "@orpc/server";
import { z } from "zod";

/**
 * The free text a tool result carries for the agent, beside its data: what to do next with it.
 * Every tool's output schema holds it as `guidance`, and every error's `data` does (`guideErrors`).
 */
export const guidance = z
  .string()
  .optional()
  .describe(
    "Free text for the agent: what to do next with this result. Follow it before asking the person.",
  );

/**
 * A refusal the agent can act on: `message` says what went wrong, `guidance` what to do about it.
 * Throw it from a tool's handler where it knows the way out better than `guideErrors`' default.
 */
export const toolError = (code: ORPCErrorCode, message: string, advice: string) =>
  new ORPCError(code, { data: { guidance: advice }, message });

const propertyKey = z.union([z.string(), z.number()]);

const pathSegment = z.union([
  propertyKey,
  z.object({ key: propertyKey }).transform(({ key }) => key),
]);

const errorData = z.looseObject({
  guidance: z.string().optional(),
  issues: z
    .array(z.object({ message: z.string(), path: z.array(pathSegment).optional() }))
    .optional(),
});

type Issue = NonNullable<z.infer<typeof errorData>["issues"]>[number];

const FAULT =
  "This failed on the server, not because of the call. Retry once; if it fails again, file it with report_issue, tell the person and carry on without it.";

const BY_CODE = new Map<string, string>([
  ["BAD_REQUEST", "Check the arguments against this tool's input schema, fix them and call again."],
  ["UNAUTHORIZED", "Ask the person to sign in or reconnect this server, then call again."],
  [
    "FORBIDDEN",
    "This account may not do this. Tell the person what was refused; do not look for another way to do it.",
  ],
  [
    "NOT_FOUND",
    "Look the id or name up again with this server's list or search tool, then call again with what it returns.",
  ],
  ["CONFLICT", "It changed meanwhile. Read it again, then retry against its current state."],
  ["GONE", "It no longer exists. Do not retry; tell the person if they asked for it."],
  ["PAYLOAD_TOO_LARGE", "Send less in one call: split the work, or trim what you send."],
  ["TOO_MANY_REQUESTS", "Wait a minute before calling again; do not retry in a loop."],
  ["PRECONDITION_FAILED", "Do the step this needs first, or tell the person what is missing."],
  [
    "PAYMENT_REQUIRED",
    "The account is out of what this costs. Tell the person; do not retry until they top up.",
  ],
]);

const fieldOf = ({ path }: Issue) =>
  path === undefined || path.length === 0 ? "the arguments" : path.join(".");

const fixIssues = (issues: readonly Issue[]) => {
  const fixes = issues.map((issue) => `${fieldOf(issue)} (${issue.message})`);

  return `Fix ${fixes.join("; ")}, then call again.`;
};

const defaultGuidance = (code: string, issues: readonly Issue[] | undefined) => {
  if (code === "BAD_REQUEST" && issues !== undefined && issues.length > 0) {
    return fixIssues(issues);
  }

  const status = new Map<string, number>(Object.entries(COMMON_ERROR_STATUSES)).get(code) ?? 500;

  return BY_CODE.get(code) ?? (status >= 500 ? FAULT : "Change the call and try again.");
};

/**
 * An oRPC client interceptor for `McpRegistrar` that gives every tool error a `data.guidance`: the
 * handler's own (`toolError`), or a default for its code, naming each field to fix when the input
 * failed validation. Anything not an `ORPCError` becomes a bare internal error, its message unsent.
 * List it first in `clientInterceptors`, so it sees what the others throw.
 */
export const guideErrors = async <T>({ next }: { next: () => Promise<T> }) => {
  try {
    return await next();
  } catch (error) {
    if (!(error instanceof ORPCError)) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", { cause: error, data: { guidance: FAULT } });
    }

    const code = z.string().parse(error.code);
    const data = errorData.safeParse(error.data ?? {});

    if (!data.success || data.data.guidance !== undefined) {
      throw error;
    }

    throw new ORPCError(code, {
      cause: error,
      data: { ...data.data, guidance: defaultGuidance(code, data.data.issues) },
      message: error.message,
    });
  }
};
