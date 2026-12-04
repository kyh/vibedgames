import { setTimeout as sleep } from "node:timers/promises";
import type { JobStatus } from "@repo/contract/generate/job-status";
import { readJobStatus } from "@repo/contract/generate/job-status";
import { consola } from "consola";

import type { createClient } from "./api.ts";
import { isJsonNumber, isJsonObject, isJsonString } from "./types.ts";
import type { JsonValue } from "./types.ts";

type Client = ReturnType<typeof createClient>;

const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 30 * 60 * 1000;

const pickErrorReason = (value: JsonValue) => {
  if (!isJsonObject(value)) {
    return null;
  }

  if (isJsonString(value.error) && value.error.length > 0) {
    return value.error;
  }

  if (isJsonString(value.detail) && value.detail.length > 0) {
    return value.detail;
  }

  if (isJsonObject(value.error) && isJsonString(value.error.message)) {
    return value.error.message;
  }

  if (isJsonObject(value.response)) {
    return pickErrorReason(value.response);
  }

  return null;
};

/**
 * Poll `generate.status` from the client side until the job reaches a
 * terminal status, then fetch the result. A Worker request cannot wait
 * minutes, so the loop lives here and each poll is one short call.
 */
export const waitForCompletion = async (
  client: Client,
  endpoint_id: string,
  request_id: string,
  opts: { quiet: boolean },
) => {
  const job = { endpoint_id, request_id };
  const deadline = Date.now() + POLL_TIMEOUT_MS;

  const poll: (lastStatus: JobStatus | undefined) => Promise<void> = async (lastStatus) => {
    if (Date.now() > deadline) {
      throw new Error(
        `Job did not complete within ${POLL_TIMEOUT_MS}ms ` +
          `(endpoint=${endpoint_id} request_id=${request_id}). ` +
          `Use \`vg generate status ${endpoint_id} ${request_id} --result\` to check later.`,
      );
    }

    const raw = await client.generate.status({ ...job, action: "status" });

    const status = readJobStatus(raw) ?? "IN_PROGRESS";

    if (!opts.quiet && status !== lastStatus) {
      const queuePos =
        isJsonObject(raw) && isJsonNumber(raw.queue_position) ? raw.queue_position : null;

      const tag =
        queuePos === null ? status.toLowerCase() : `${status.toLowerCase()} (queue ${queuePos})`;

      consola.log(`  ${tag}`);
    }

    if (status === "COMPLETED") {
      return;
    }

    if (status === "FAILED" || status === "CANCELLED") {
      const reason = pickErrorReason(raw);
      throw new Error(
        reason !== null && reason !== ""
          ? `Job ${status.toLowerCase()}: ${reason}`
          : `Job ${status.toLowerCase()}`,
      );
    }

    await sleep(POLL_INTERVAL_MS);
    await poll(status);
  };

  await poll(undefined);

  const result = await client.generate.status({ ...job, action: "result" });

  return { request_id, result };
};
