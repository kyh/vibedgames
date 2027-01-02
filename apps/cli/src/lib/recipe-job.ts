import { createWriteStream, mkdirSync } from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";

import type { RouterOutputs } from "@repo/contract";
import { recipeJobEnded } from "@repo/contract/asset/recipe-job-wire";
import { repeatWhile, runInOrder } from "@repo/contract/run-in-order";

import type { createClient } from "./api.ts";

type Job = RouterOutputs["asset"]["status"];

type Client = ReturnType<typeof createClient>;

/** Downloads a URL to a file, making its folder. */
export const download = async (url: string, target: string) => {
  const res = await fetch(url);

  if (!res.ok || !res.body) {
    throw new Error(`Downloading ${url} failed: ${res.status} ${res.statusText}`);
  }

  mkdirSync(path.dirname(target), { recursive: true });
  await pipeline(res.body, createWriteStream(target));

  return target;
};

/** Downloads a finished hosted job's outputs into `out`. */
export const finish = async (job: Job, out: string, single = false) => {
  if (single && job.outputs.length !== 1) {
    throw new Error("Use a folder for multiple outputs.");
  }

  const outputs = await runInOrder(job.outputs, async (output) => ({
    bytes: output.bytes,
    content_type: output.content_type,
    name: output.name,
    path: await download(output.url, single ? out : path.join(out, output.name)),
    url: output.url,
  }));

  return { ...job, outputs, where: "cloud" };
};

/** Follows a hosted job until it ends. */
export const followJob = async (client: Client, first: Job) => {
  let job = first;

  await repeatWhile(async () => {
    if (recipeJobEnded(job) || job.job_id === null) {
      return false;
    }

    job = await client.asset.status({ job_id: job.job_id, wait_seconds: 20 });

    return true;
  });

  return job;
};

/** Follows a hosted job by its id until it ends, asking it to stop first when `action` is `cancel`. */
export const waitForJob = async (client: Client, jobId: string, action: "cancel" | "status") =>
  await followJob(client, await client.asset.status({ action, job_id: jobId, wait_seconds: 20 }));
