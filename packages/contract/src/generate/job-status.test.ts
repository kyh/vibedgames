import assert from "node:assert/strict";
import { test } from "node:test";

import { JOB_STATUSES, jobEnded, jobUnbilled, readJobStatus } from "./job-status.ts";

test("readJobStatus folds case and keeps only lifecycle statuses", () => {
  assert.equal(readJobStatus({ queue_position: 2, status: "in_queue" }), "IN_QUEUE");
  assert.equal(readJobStatus({ status: "COMPLETED" }), "COMPLETED");
  assert.equal(readJobStatus({ status: "CANCELLATION_REQUESTED" }), null);
  assert.equal(readJobStatus({ request_id: "r" }), null);
  assert.equal(readJobStatus(null), null);
});

test("a job ends completed, failed or cancelled, and only the last two go unbilled", () => {
  assert.deepEqual(
    JOB_STATUSES.filter((status) => jobEnded(status)),
    ["COMPLETED", "FAILED", "CANCELLED"],
  );
  assert.deepEqual(
    JOB_STATUSES.filter((status) => jobUnbilled(status)),
    ["FAILED", "CANCELLED"],
  );
  assert.equal(jobUnbilled(null), false);
});
