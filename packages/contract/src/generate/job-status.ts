import { z } from "zod";

import type { JsonValue } from "../json.ts";

/** A generate job's lifecycle: queued, running, then one of three endings. */
export const JOB_STATUSES = [
  "IN_QUEUE",
  "IN_PROGRESS",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
] as const;

/** A generate job's status, as every surface (API, CLI, MCP) reports it. */
export const jobStatus = z
  .enum(JOB_STATUSES)
  .describe(
    "`IN_QUEUE`, then `IN_PROGRESS`, then it ends `COMPLETED`, `FAILED` or `CANCELLED`. Follow a job that has not ended with generate status.",
  );

export type JobStatus = z.infer<typeof jobStatus>;

const queueAnswer = z.looseObject({
  status: z
    .string()
    .transform((status) => status.toUpperCase())
    .pipe(jobStatus),
});

/**
 * The status a queue answer carries, case-folded; null when it carries none
 * or one outside the lifecycle (fal's `CANCELLATION_REQUESTED`, say).
 */
export const readJobStatus = (body: JsonValue) => {
  const parsed = queueAnswer.safeParse(body);

  return parsed.success ? parsed.data.status : null;
};

/** True once a job can no longer change: completed, failed or cancelled. */
export const jobEnded = (status: JobStatus) =>
  status === "COMPLETED" || status === "FAILED" || status === "CANCELLED";

/** True for the endings the queue does not bill, whose hold is refunded. */
export const jobUnbilled = (status: JobStatus | null) =>
  status === "FAILED" || status === "CANCELLED";

/** How each status reads to a person. */
export const JOB_PHASE = {
  CANCELLED: "Cancelled",
  COMPLETED: "Completed",
  FAILED: "The model failed",
  IN_PROGRESS: "Generating",
  IN_QUEUE: "Queued",
} satisfies Record<JobStatus, string>;
