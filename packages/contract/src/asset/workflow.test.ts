import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assetCommands,
  blenderRenderInput,
  blenderExportInput,
  jobStatusInput,
} from "./workflow.ts";
import { RECIPES } from "./recipe-schema.ts";

const session_id = crypto.randomUUID();
const model_url = "https://example.com/prop.glb";

test("render keeps camera and turntable settings separate", () => {
  assert.deepEqual(
    blenderRenderInput.parse({ session_id, mode: "camera" }),
    RECIPES["blender-render"].input.parse({ session_id }),
  );
  assert.deepEqual(
    blenderRenderInput.parse({ model_url, mode: "turntable", frames: 60 }),
    RECIPES.render.input.parse({ model_url, frames: 60 }),
  );
  assert.equal(blenderRenderInput.safeParse({ session_id, view: "side" }).success, false);
  assert.equal(blenderRenderInput.safeParse({ model_url, mode: "camera" }).success, false);
});

test("export accepts direct conversion only for GLB", () => {
  const direct = { model_url: "https://example.com/prop.fbx" };
  assert.deepEqual(
    blenderExportInput.parse({ ...direct, format: "glb" }),
    RECIPES["fbx-to-glb"].input.parse(direct),
  );
  assert.equal(blenderExportInput.safeParse({ ...direct, format: "obj" }).success, false);
  assert.deepEqual(
    blenderExportInput.parse({ session_id, format: "usd" }),
    RECIPES["blender-export"].input.parse({ session_id, format: "usd" }),
  );
});

test("file and session commands require precisely one source", () => {
  assert.ok(assetCommands.every((name) => RECIPES[name].image !== "blender"));

  for (const schema of [blenderRenderInput, blenderExportInput]) {
    assert.equal(schema.safeParse({}).success, false);
    assert.equal(schema.safeParse({ session_id, model_url }).success, false);
  }
});

test("job status never mixes generation and recipe ids or cancels a recipe", () => {
  const job_id = "rcp_blender_12345678";
  const generation = { endpoint_id: "fal-ai/test", request_id: "request" };
  assert.deepEqual(jobStatusInput.parse({ job_id }), { job_id, wait_seconds: 20 });
  assert.deepEqual(jobStatusInput.parse({ ...generation, action: "result" }), {
    ...generation,
    action: "result",
    logs: false,
    wait_seconds: 0,
  });
  assert.equal(jobStatusInput.parse({ ...generation, wait_seconds: 20 }).wait_seconds, 20);
  assert.equal(jobStatusInput.safeParse({ job_id, action: "cancel" }).success, false);
  assert.equal(jobStatusInput.safeParse({ job_id, ...generation }).success, false);
  assert.equal(jobStatusInput.safeParse({ request_id: "request" }).success, false);
});
