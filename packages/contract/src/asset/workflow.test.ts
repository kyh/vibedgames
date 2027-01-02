import assert from "node:assert/strict";
import { test } from "node:test";
import { jobStatusInput } from "./workflow.ts";

test("job status cancels either kind of job and never mixes their ids", () => {
  const job_id = "rcp_blender_12345678";
  const generation = { endpoint_id: "fal-ai/test", request_id: "request" };
  assert.deepEqual(jobStatusInput.parse({ job_id }), {
    action: "status",
    job_id,
    wait_seconds: 20,
  });
  assert.deepEqual(jobStatusInput.parse({ ...generation, action: "result" }), {
    ...generation,
    action: "result",
    logs: false,
    wait_seconds: 0,
  });
  assert.equal(jobStatusInput.parse({ ...generation, wait_seconds: 20 }).wait_seconds, 20);
  assert.equal(jobStatusInput.parse({ job_id, action: "cancel" }).action, "cancel");
  assert.equal(jobStatusInput.safeParse({ job_id, action: "result" }).success, false);
  assert.equal(jobStatusInput.safeParse({ job_id, ...generation }).success, false);
  assert.equal(jobStatusInput.safeParse({ request_id: "request" }).success, false);
});
