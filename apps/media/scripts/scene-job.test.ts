import { z } from "zod";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { build } from "esbuild";
import { Miniflare } from "miniflare";

const RUN_MS = 1200;

const jobState = z.looseObject({ error: z.string().nullable(), status: z.string() });

const cancelled = z.object({ seconds: z.number(), status: z.string() });

const startWorker = async () => {
  const bundle = await build({
    stdin: {
      contents: `
 import {SceneContainer} from "./src/scene-container.ts";
 import {SceneJob} from "./src/scene-job.ts";
 export class Session extends SceneContainer {
 async runNow(){
 await this.ctx.storage.put("runs",(await this.runs())+1);
 await scheduler.wait(${RUN_MS});
 return {billing:{at:1,before:null,wake:false},idleSeconds:0,outputs:[],result:{revision:1},seconds:1};
 }
 async runs(){return (await this.ctx.storage.get("runs"))??0}
 restart(){this.ctx.abort("restart")}
 }
 export class Job extends SceneJob {restart(){this.ctx.abort("restart")}}
 export default {async fetch(request,env){
 const url=new URL(request.url);
 const session=env.BLENDER_SESSIONS.getByName(url.searchParams.get("session"));
 const job=env.SCENE_JOBS.getByName("job");
 if(url.pathname==="/runs")return Response.json(await session.runs());
 if(url.pathname==="/restart-job"){await job.restart().catch(()=>null);return new Response()}
 if(url.pathname==="/restart-session"){await session.restart().catch(()=>null);return new Response()}
 return await job.fetch(request);
 }}`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    external: ["cloudflare:workers"],
    format: "esm",
    write: false,
  });

  const worker = new Miniflare({
    workers: [
      {
        config: {
          compatibilityDate: "2026-04-12",
          env: {
            BLENDER_SESSIONS: { exportName: "Session", type: "durable-object", worker: "media" },
            SCENE_JOBS: { exportName: "Job", type: "durable-object", worker: "media" },
          },
          exports: {
            Job: { storage: "sqlite", type: "durable-object" },
            Session: { storage: "sqlite", type: "durable-object" },
          },
          manifest: {
            mainModule: "index.js",
            modules: { "index.js": { contents: bundle.outputFiles[0]?.text ?? "", type: "esm" } },
          },
          name: "media",
        },
      },
    ],
  });

  const session = randomUUID();

  const send = async (path: string, body?: string) =>
    await worker.dispatchFetch(
      `https://media${path}${path.includes("?") ? "&" : "?"}session=${session}`,
      body === undefined ? {} : { body, method: "POST" },
    );

  await send(
    "/jobs/rcp_scene_test/start",
    JSON.stringify({
      files: [],
      params: { session_id: session },
      recipe: "blender-execute-code",
      userId: "alice",
    }),
  );

  const ended = async () => {
    const res = await send("/jobs/rcp_scene_test?wait=10");

    return jobState.parse(await res.json());
  };

  const runs = async () => {
    const res = await send("/runs");

    return await res.json();
  };

  return { ended, runs, send, worker };
};

test("a job interrupted while Blender works still ends with that run's outcome", async () => {
  const { ended, runs, send, worker } = await startWorker();

  try {
    await send("/restart-job");
    const state = await ended();
    assert.equal(state.status, "done", String(state.error));
    assert.equal(await runs(), 1);
  } finally {
    await worker.dispose();
  }
});

test("a job whose session restarted fails, and the script does not run again", async () => {
  const { ended, runs, send, worker } = await startWorker();

  try {
    await send("/restart-session");
    await send("/restart-job");
    const state = await ended();
    assert.equal(state.status, "failed");
    assert.equal(await runs(), 1);
  } finally {
    await worker.dispose();
  }
});

test("a cancelled job ends at once, bills the time it ran, and a second cancel changes nothing", async () => {
  const { ended, send, worker } = await startWorker();

  try {
    await send("/runs");
    const res = await send("/jobs/rcp_scene_test/cancel", "");
    const state = cancelled.parse(await res.json());
    assert.equal(state.status, "cancelled");
    assert.ok(state.seconds < RUN_MS / 1000, String(state.seconds));

    await send("/jobs/rcp_scene_test/cancel", "");
    assert.deepEqual(cancelled.parse(await ended()), state);
  } finally {
    await worker.dispose();
  }
});

test("a job that already ended keeps its outcome when it is cancelled", async () => {
  const { ended, send, worker } = await startWorker();

  try {
    await ended();
    await send("/jobs/rcp_scene_test/cancel", "");
    const state = await ended();
    assert.equal(state.status, "done");
  } finally {
    await worker.dispose();
  }
});
