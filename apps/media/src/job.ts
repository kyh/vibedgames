import { Container } from "@cloudflare/containers";
import type { RecipeName } from "@repo/contract/asset/recipe-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { isMediaUrl } from "@repo/contract/generate/media-hosts";
import { isRecipeName, MAX_RECIPE_OUTPUT_BYTES, RECIPES } from "@repo/contract/asset/recipe-schema";
import type { RecipeJobState } from "@repo/contract/asset/recipe-job-wire";
import {
  recipeJobEnded,
  recipeJobFinal,
  recipeJobOutput,
  recipeJobStart,
  recipeJobState,
  recipeJobWait,
} from "@repo/contract/asset/recipe-job-wire";
import { z } from "zod";

import { JobFailureError } from "./job-failure";

type JobState = RecipeJobState;

type StartBody = z.infer<typeof recipeJobStart>;

const runAnswer = z.object({
  outputs: z.array(recipeJobOutput),
  result: z.json(),
  seconds: z.number(),
});

const CHUNK_BYTES = 1024 * 1024;
const KEEP_OUTPUTS_MS = 7 * 24 * 60 * 60 * 1000;
const chunkKey = (name: string, index: number) => `out:${name}:${index}`;

const EXT = /\.(?<ext>[a-z0-9]{1,8})$/iu;

const TYPE_EXT = {
  "application/x-tar": "tar",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "image/jpeg": "jpg",
  "image/png": "png",
  "model/gltf-binary": "glb",
  "video/mp4": "mp4",
  "video/webm": "webm",
} as const satisfies Record<string, string>;

const EXT_BY_TYPE: ReadonlyMap<string, string> = new Map(Object.entries(TYPE_EXT));

const extensionOf = (url: string, contentType: string | null) => {
  const fromPath = EXT.exec(new URL(url).pathname)?.groups?.ext?.toLowerCase();
  const type = (contentType ?? "").split(";")[0]?.trim() ?? "";
  const fromType = EXT_BY_TYPE.get(type) ?? null;

  return fromPath ?? fromType ?? "bin";
};

const json = (body: JobState | { error: string }, status = 200) => Response.json(body, { status });

const errorText = async (res: Response) => {
  try {
    const body = z.object({ error: z.string() }).safeParse(await res.json());

    return body.data?.error ?? `${res.status}`;
  } catch {
    return `${res.status}`;
  }
};

/** One recipe job: its state, and the container it runs in, alive only for this job. */
export class RecipeJob extends Container {
  override defaultPort = 8080;
  override enableInternet = false;
  override sleepAfter = "15m";
  private readonly waiters = new Set<() => void>();

  private async load() {
    const raw = await this.ctx.storage.get("job");

    return raw === undefined ? null : recipeJobState.parse(raw);
  }

  private async save(state: JobState) {
    await this.ctx.storage.put("job", state);

    if (recipeJobEnded(state)) {
      for (const wake of this.waiters) {
        wake();
      }

      this.waiters.clear();
    }
  }

  private async untilEnded(seconds: number) {
    const state = await this.load();

    if (!state || recipeJobEnded(state) || seconds === 0) {
      return state;
    }

    // oxlint-disable-next-line promise/avoid-new -- save() wakes the waiter when the job ends, and a timer bounds it
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.waiters.delete(done);
        resolve();
      };

      const timer = setTimeout(done, seconds * 1000);

      this.waiters.add(done);
    });

    return await this.load();
  }

  private async update(patch: Partial<JobState>) {
    const state = await this.load();

    if (state && !recipeJobEnded(state)) {
      await this.save({ ...state, ...patch });
    }
  }

  override async fetch(request: Request) {
    const url = new URL(request.url);
    const out = /^\/jobs\/[^/]+\/out\/(?<name>.+)$/u.exec(url.pathname)?.groups?.name;

    if (request.method === "POST" && url.pathname.endsWith("/start")) {
      return await this.begin(recipeJobStart.parse(await request.json()));
    }

    if (request.method === "POST" && url.pathname.endsWith("/final")) {
      const final = recipeJobFinal.parse(await request.json());
      const before = await this.load();

      if (!before) {
        return json({ error: "No such job." }, 404);
      }

      if (before.final !== null) {
        return json(before);
      }

      const state = { ...before, final };
      await this.save(state);
      await this.dropOutputs();

      return json(state);
    }

    if (request.method === "GET" && out !== undefined && out !== "") {
      return await this.readOutput(decodeURIComponent(out));
    }

    if (request.method === "GET") {
      const state = await this.untilEnded(recipeJobWait.parse(url.searchParams.get("wait") ?? 0));

      return state ? json(state) : json({ error: "no such job" }, 404);
    }

    return json({ error: "not found" }, 404);
  }

  private async begin(body: StartBody) {
    const existing = await this.load();

    if (existing) {
      return json(existing);
    }

    if (!isRecipeName(body.recipe)) {
      return json({ error: `${body.recipe} is not a recipe` }, 400);
    }

    const state: JobState = {
      capSeconds: RECIPES[body.recipe].capSeconds,
      createdAt: Date.now(),
      endedAt: null,
      error: null,
      final: null,
      outputs: [],
      recipe: body.recipe,
      result: null,
      seconds: null,
      status: "queued",
      userId: body.userId,
    };

    await this.save(state);
    this.ctx.waitUntil(this.runJob(body.recipe, body));

    return json(state);
  }

  private async runJob(recipe: RecipeName, body: StartBody) {
    const cap = RECIPES[recipe].capSeconds;
    let timer: ReturnType<typeof setTimeout> | null = null;

    // oxlint-disable-next-line promise/avoid-new -- the cap is a timer, which has no promise form here
    const overrun = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new JobFailureError(`The job passed its ${cap} s cap and was stopped.`));
      }, cap * 1000);
    });

    const work = this.execute(recipe, body);

    try {
      await Promise.race([work, overrun]);
    } catch (error) {
      await this.update({
        endedAt: Date.now(),
        error: error instanceof Error ? error.message : String(error),
        status: "failed",
      });
      await this.destroy();
    } finally {
      clearTimeout(timer);
    }

    await Promise.allSettled([work]);
  }

  private async execute(recipe: RecipeName, body: StartBody) {
    await this.startAndWaitForPorts();
    await this.update({ status: "running" });
    const singles: Record<string, string> = {};
    const lists: Record<string, string[]> = {};
    const maps: Record<string, Record<string, string>> = {};

    const staged = await runInOrder(body.files, async (file, index) => ({
      file,
      name: await this.stage(file, index),
    }));

    for (const { file, name } of staged) {
      if (file.key !== undefined) {
        maps[file.field] = { ...maps[file.field], [file.key]: name };
      } else if (file.field.endsWith("_urls")) {
        lists[file.field] = [...(lists[file.field] ?? []), name];
      } else {
        singles[file.field] = name;
      }
    }

    const files = { ...singles, ...lists, ...maps };

    const res = await this.containerFetch("http://container/run", {
      body: JSON.stringify({ files, params: body.params, recipe }),
      headers: { "content-type": "application/json" },
      method: "POST",
    });

    if (!res.ok) {
      throw new JobFailureError(await errorText(res));
    }

    const answer = runAnswer.parse(await res.json());
    const now = await this.load();

    if (!now || recipeJobEnded(now)) {
      return;
    }

    await runInOrder(answer.outputs, async (file) => {
      await this.keepOutput(file);
    });

    await this.update({
      endedAt: Date.now(),
      outputs: answer.outputs,
      result: answer.result,
      seconds: answer.seconds,
      status: "done",
    });
    await this.destroy();
    await this.schedule(new Date(Date.now() + KEEP_OUTPUTS_MS), "dropOutputs");
  }

  private async stage(file: StartBody["files"][number], index: number) {
    if (!isMediaUrl(file.url)) {
      throw new JobFailureError(`${file.field}: only media-host URLs can be read.`);
    }

    const res = await fetch(file.url);

    if (!isMediaUrl(res.url || file.url)) {
      throw new JobFailureError(`${file.field}: ${file.url} redirected off the media hosts.`);
    }

    if (!res.ok || !res.body) {
      throw new JobFailureError(`${file.field}: fetching ${file.url} failed (${res.status}).`);
    }

    const name =
      file.key === undefined
        ? `${file.field}-${index}.${extensionOf(res.url || file.url, res.headers.get("content-type"))}`
        : `${file.field}/${file.key}`;

    const put = await this.containerFetch(`http://container/in/${encodeURIComponent(name)}`, {
      body: res.body,
      method: "PUT",
    });

    if (!put.ok) {
      throw new JobFailureError(`${file.field}: ${await errorText(put)}`);
    }

    return name;
  }

  private async keepOutput(file: z.infer<typeof recipeJobOutput>) {
    if (file.bytes > MAX_RECIPE_OUTPUT_BYTES) {
      throw new JobFailureError(
        `${file.name} is ${file.bytes} bytes, over the ${MAX_RECIPE_OUTPUT_BYTES} a recipe returns; ask for less (a lower crf, size or frame count).`,
      );
    }

    const res = await this.containerFetch(`http://container/out/${encodeURIComponent(file.name)}`);

    if (!res.ok) {
      throw new JobFailureError(`${file.name}: ${await errorText(res)}`);
    }

    const bytes = new Uint8Array(await res.arrayBuffer());

    const chunks = Array.from({ length: Math.ceil(bytes.byteLength / CHUNK_BYTES) }, (_, i) => i);

    await runInOrder(chunks, async (index) => {
      await this.ctx.storage.put(
        chunkKey(file.name, index),
        bytes.slice(index * CHUNK_BYTES, (index + 1) * CHUNK_BYTES),
      );
    });
  }

  private async readOutput(name: string) {
    const state = await this.load();
    const file = state?.outputs.find((o) => o.name === name);
    const count = file ? Math.ceil(file.bytes / CHUNK_BYTES) : 0;
    const first = file ? await this.ctx.storage.get(chunkKey(name, 0)) : undefined;

    if (!file || (count > 0 && first === undefined)) {
      return json({ error: `${name} is no longer kept` }, 404);
    }

    const { storage } = this.ctx;
    let next = 0;

    const body = new ReadableStream<Uint8Array>({
      pull: async (controller) => {
        if (next >= count) {
          controller.close();

          return;
        }

        const chunk = await storage.get(chunkKey(name, next));
        next += 1;

        if (chunk instanceof Uint8Array) {
          controller.enqueue(chunk);
        } else {
          controller.error(new Error(`${name} lost a chunk`));
        }
      },
    });

    return new Response(body, {
      headers: { "content-length": String(file.bytes), "content-type": file.contentType },
    });
  }

  async dropOutputs() {
    const kept = await this.ctx.storage.list({ prefix: "out:" });
    const keys = [...kept.keys()];

    const batches = Array.from({ length: Math.ceil(keys.length / 128) }, (_, i) =>
      keys.slice(i * 128, (i + 1) * 128),
    );

    await runInOrder(batches, async (batch) => {
      await this.ctx.storage.delete(batch);
    });
  }

  override async onStop() {
    const state = await this.load();

    if (state && (state.status === "queued" || state.status === "running")) {
      await this.update({
        endedAt: Date.now(),
        error: "The container stopped before the job finished.",
        status: "failed",
      });
    }
  }
}
