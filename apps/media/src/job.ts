import { env } from "cloudflare:workers";
import { fetchAsset } from "./polyhaven.ts";
import { Container } from "@cloudflare/containers";
import type { RecipeName } from "@repo/contract/asset/recipe-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { isMediaUrl } from "@repo/contract/generate/media-hosts";
import {
  CLOUD_DECIDE_URL,
  isRecipeName,
  MAX_RECIPE_OUTPUT_BYTES,
  RECIPES,
} from "@repo/contract/asset/recipe-schema";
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

import { JobFailureError } from "./job-failure.ts";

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
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/wave": "wav",
  "audio/x-wav": "wav",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "model/gltf+json": "gltf",
  "model/gltf-binary": "glb",
  "video/mp4": "mp4",
  "video/webm": "webm",
} as const satisfies Record<string, string>;

const EXT_BY_TYPE: ReadonlyMap<string, string> = new Map(Object.entries(TYPE_EXT));

const extensionOf = (url: string, contentType: string | null) => {
  const fromPath = EXT.exec(new URL(url).pathname)?.groups?.ext?.toLowerCase();
  const type = (contentType ?? "").split(";")[0]?.trim() ?? "";
  const fromType = EXT_BY_TYPE.get(type) ?? null;

  return fromPath ?? fromType;
};

const ascii = (bytes: Uint8Array, from: number, to: number) =>
  String.fromCodePoint(...bytes.subarray(from, to));

const sniffExtension = (head: Uint8Array) => {
  const magic = [
    ["glb", ascii(head, 0, 4) === "glTF"],
    ["fbx", ascii(head, 0, 18) === "Kaydara FBX Binary"],
    ["png", ascii(head, 1, 4) === "PNG"],
    ["jpg", head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff],
    ["webp", ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WEBP"],
    ["wav", ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WAVE"],
    ["ogg", ascii(head, 0, 4) === "OggS"],
    ["mp3", ascii(head, 0, 3) === "ID3" || (head[0] === 0xff && (head[1] ?? 0) >= 0xe0)],
    ["mp4", ascii(head, 4, 8) === "ftyp"],
    ["webm", head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3],
    ["gltf", ascii(head, 0, 1) === "{"],
  ] as const;

  return magic.find(([, hit]) => hit)?.[0] ?? "bin";
};

const toBytes = (read: ReadableStreamReadResult<unknown>) => {
  if (read.value instanceof Uint8Array) {
    return read.value;
  }

  return read.value instanceof ArrayBuffer ? new Uint8Array(read.value) : new Uint8Array();
};

const peek = async (body: ReadableStream<unknown>) => {
  const reader = body.getReader();
  const first = await reader.read();
  const head = toBytes(first);

  const stream = new ReadableStream<Uint8Array>({
    cancel: async (reason) => {
      await reader.cancel(reason);
    },
    pull: async (controller) => {
      const next = await reader.read();

      if (next.done) {
        controller.close();
      } else {
        controller.enqueue(toBytes(next));
      }
    },
    start: (controller) => {
      if (first.done) {
        controller.close();
      } else {
        controller.enqueue(head);
      }
    },
  });

  return { head, stream };
};

const withinCap = async (cap: number, run: (beginCommit: () => number) => Promise<void>) => {
  const deadline = Date.now() + cap * 1000;
  const timeout = () => new JobFailureError(`The job passed its ${cap} s cap and was stopped.`);
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  // oxlint-disable-next-line promise/avoid-new -- the cap is a timer, which has no promise form here
  const overrun = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      expired = true;
      reject(timeout());
    }, cap * 1000);
  });

  const work = run(() => {
    if (expired || Date.now() >= deadline) {
      throw timeout();
    }

    clearTimeout(timer);

    return deadline;
  });

  try {
    await Promise.race([work, overrun]);
  } finally {
    clearTimeout(timer);
  }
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
    try {
      if (body.decide !== undefined) {
        await this.setOutboundByHost(new URL(CLOUD_DECIDE_URL).hostname, "decide", body.decide);
      }

      await this.startAndWaitForPorts();
      await this.update({ status: "running" });
      const files = await this.stageAll(body.files);

      const scene = recipe.startsWith("blender-") ? await this.stageScene(body, files) : undefined;
      await withinCap(RECIPES[recipe].capSeconds, async (beginCommit) => {
        await this.execute(recipe, files, body.params, beginCommit, scene);
      });
    } catch (error) {
      await this.update({
        endedAt: Date.now(),
        error: error instanceof Error ? error.message : String(error),
        status: "failed",
      });
      await this.destroy();
    }
  }

  private async stageScene(body: StartBody, files: Record<string, string | string[]>) {
    const { params } = body;
    const id = z.uuid().parse(params.session_id);
    const store = env.SCENES.getByName(body.userId);
    const snapshot = await store.read(id, z.number().optional().parse(params.revision));
    const revision = Number(snapshot.headers.get("x-revision"));

    if (snapshot.body) {
      files.scene = await this.put("session.blend", snapshot.body);
    }

    if (body.recipe === "blender-import-asset" && params.source === "polyhaven") {
      files.model_url = await fetchAsset(
        z.string().parse(params.id),
        z.string().parse(params.asset_type),
        async (name, source) => await this.put(name, source),
      );
    }

    return { id, store, revision };
  }

  private async put(name: string, source: ReadableStream<unknown>) {
    const { stream: body } = await peek(source);

    const response = await this.containerFetch(`http://container/in/${name}`, {
      method: "PUT",
      body,
    });

    if (!response.ok) {
      throw new JobFailureError(await errorText(response));
    }

    return name;
  }

  private async stageAll(list: StartBody["files"]) {
    const singles: Record<string, string> = {};
    const lists: Record<string, string[]> = {};

    const staged = await runInOrder(list, async (file, index) => ({
      file,
      name: await this.stage(file, index),
    }));

    for (const { file, name } of staged) {
      if (file.field.endsWith("_urls")) {
        lists[file.field] = [...(lists[file.field] ?? []), name];
      } else {
        singles[file.field] = name;
      }
    }

    return { ...singles, ...lists };
  }

  private async stillRunning() {
    const now = await this.load();

    return now !== null && !recipeJobEnded(now);
  }

  private async execute(
    recipe: RecipeName,
    files: Record<string, string | string[]>,
    params: StartBody["params"],
    beginCommit: () => number,
    scene?: Awaited<ReturnType<RecipeJob["stageScene"]>>,
  ) {
    const started = Date.now();

    const res = await this.containerFetch("http://container/run", {
      body: JSON.stringify({ files, params, recipe }),
      headers: { "content-type": "application/json" },
      method: "POST",
    });

    if (!res.ok) {
      throw new JobFailureError(await errorText(res));
    }

    const answer = runAnswer.parse(await res.json());

    if (!(await this.stillRunning())) {
      return;
    }

    if (scene) {
      const { id, store, revision } = scene;
      const result = z.record(z.string(), z.json()).parse(answer.result);

      if (JSON.stringify(result).length > 200_000) {
        throw new JobFailureError("Blender report too large. Request fewer objects.");
      }

      let checkpoint = { session_id: id, revision };

      if (recipe === "blender-execute-code" || recipe === "blender-import-asset") {
        const snapshot = answer.outputs.find((f) => f.name === "session.blend");

        if (answer.outputs.length !== 1 || !snapshot || snapshot.bytes > MAX_RECIPE_OUTPUT_BYTES) {
          throw new JobFailureError("Expected one private snapshot under 64 MiB.");
        }

        const data = await this.containerFetch("http://container/out/session.blend");

        if (!data.ok || !data.body || !(await this.stillRunning())) {
          throw new JobFailureError("Snapshot unavailable.");
        }

        const { stream } = await peek(data.body);
        checkpoint = await store.commit(id, revision, stream, beginCommit());
        answer.outputs = [];
      } else if (
        answer.outputs.length > 8 ||
        answer.outputs.some(
          (f) =>
            !/^[a-z0-9_-]+\.(?:png|mp4|glb|fbx|obj|mtl|usd|blend)$/u.test(f.name) ||
            f.name === "session.blend",
        )
      ) {
        throw new JobFailureError("Unexpected Blender output.");
      }

      answer.result = { ...result, ...checkpoint };
    }

    await runInOrder(answer.outputs, async (file) => {
      await this.keepOutput(file);
    });

    if (!(await this.stillRunning())) {
      await this.dropOutputs();

      return;
    }

    await this.update({
      endedAt: Date.now(),
      outputs: answer.outputs,
      result: answer.result,
      seconds: scene ? (Date.now() - started) / 1000 : answer.seconds,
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

    const known = extensionOf(res.url || file.url, res.headers.get("content-type"));
    const { head, stream } = await peek(res.body);
    const name = `${file.field}-${index}.${known ?? sniffExtension(head)}`;

    const put = await this.containerFetch(`http://container/in/${encodeURIComponent(name)}`, {
      body: stream,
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
        } else if (chunk instanceof ArrayBuffer) {
          controller.enqueue(new Uint8Array(chunk));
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
