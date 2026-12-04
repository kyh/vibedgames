import assert from "node:assert/strict";
import { test } from "node:test";

import { jobEnded, jobStatus, jobUnbilled, readJobStatus } from "./job-status.ts";

test("readJobStatus folds case, and reads anything off the lifecycle as still running", () => {
  assert.equal(readJobStatus({ queue_position: 2, status: "in_queue" }), "IN_QUEUE");
  assert.equal(readJobStatus({ status: "COMPLETED" }), "COMPLETED");
  assert.equal(readJobStatus({ status: "CANCELLATION_REQUESTED" }), "IN_PROGRESS");
  assert.equal(readJobStatus({ request_id: "r" }), "IN_PROGRESS");
  assert.equal(readJobStatus(null), "IN_PROGRESS");
});

test("a job ends completed, failed or cancelled, and only the last two go unbilled", () => {
  assert.deepEqual(
    jobStatus.options.filter((status) => jobEnded(status)),
    ["COMPLETED", "FAILED", "CANCELLED"],
  );
  assert.deepEqual(
    jobStatus.options.filter((status) => jobUnbilled(status)),
    ["FAILED", "CANCELLED"],
  );
});
