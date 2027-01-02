import type { RecipeJobState } from "@repo/contract/asset/recipe-job-wire";
import { isRecipeName, RECIPES } from "@repo/contract/asset/recipe-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import {
  recipeJobEnded,
  recipeJobFinal,
  recipeJobStart,
  recipeJobState,
  recipeJobWait,
} from "@repo/contract/asset/recipe-job-wire";
import type { z } from "zod";

type JobState = RecipeJobState;

export type StartBody = z.infer<typeof recipeJobStart>;

const CHUNK_BYTES = 1024 * 1024;

const HEARTBEAT_MS = 30_000;

const KEEP_OUTPUTS_MS = 7 * 24 * 60 * 60 * 1000;

const chunkKey = (name: string, index: number) => `out:${name}:${index}`;

const json = (body: JobState | { error: string }, status = 200) => Response.json(body, { status });

/**
 * One recipe job's record in its Durable Object's storage: its state, a long-poll that wakes when
 * it ends, and the outputs it keeps until the web Worker has stored them. The class that owns it
 * decides how the job runs.
 */
export class JobBook {
  private readonly waiters = new Set<() => void>();
  private readonly storage: DurableObjectStorage;

  constructor(storage: DurableObjectStorage) {
    this.storage = storage;
  }

  async load() {
    const raw = await this.storage.get("job");

    return raw === undefined ? null : recipeJobState.parse(raw);
  }

  private async save(state: JobState) {
    await this.storage.put("job", state);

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

  /** Changes a job that has not ended yet; an ended job keeps its outcome. */
  async update(patch: Partial<JobState>) {
    const state = await this.load();

    if (state && !recipeJobEnded(state)) {
      await this.save({ ...state, ...patch });
    }
  }

  async stillRunning() {
    const now = await this.load();

    return now !== null && !recipeJobEnded(now);
  }

  async fail(error: string) {
    await this.update({ endedAt: Date.now(), error, status: "failed" });
  }

  /** Ends a job its owner stopped, after this many seconds of work. */
  async cancel(seconds: number) {
    await this.update({ endedAt: Date.now(), error: "Cancelled.", seconds, status: "cancelled" });
  }

  /** Sets the first alarm of a job that starts. */
  async beat() {
    await this.storage.setAlarm(Date.now() + HEARTBEAT_MS);
  }

  /**
   * The owner's alarm: keeps a running job's Durable Object awake, and drops an ended job's outputs
   * when their time is up. Answers whether the job still runs.
   */
  async tend() {
    const state = await this.load();

    if (state !== null && !recipeJobEnded(state)) {
      await this.beat();

      return true;
    }

    const until = (state?.endedAt ?? 0) + KEEP_OUTPUTS_MS;
    await (Date.now() < until ? this.storage.setAlarm(until) : this.dropOutputs());

    return false;
  }

  /** Copies one output into storage, in chunks a Durable Object value can hold. */
  async keep(name: string, bytes: Uint8Array) {
    const chunks = Array.from({ length: Math.ceil(bytes.byteLength / CHUNK_BYTES) }, (_, i) => i);

    await runInOrder(chunks, async (index) => {
      await this.storage.put(
        chunkKey(name, index),
        bytes.slice(index * CHUNK_BYTES, (index + 1) * CHUNK_BYTES),
      );
    });
  }

  async dropOutputs() {
    const kept = await this.storage.list({ prefix: "out:" });
    const keys = [...kept.keys()];

    const batches = Array.from({ length: Math.ceil(keys.length / 128) }, (_, i) =>
      keys.slice(i * 128, (i + 1) * 128),
    );

    await runInOrder(batches, async (batch) => {
      await this.storage.delete(batch);
    });
  }

  /**
   * Answers the job routes the web Worker calls: `start` (which calls `begin` once, for a new job),
   * `cancel` (which calls `stop` for a job that still runs), `final`, one output, and the state with
   * its long-poll.
   */
  async route(
    request: Request,
    begin: (body: StartBody, jobId: string) => void,
    stop: (jobId: string) => Promise<void>,
  ) {
    const url = new URL(request.url);
    const out = /^\/jobs\/[^/]+\/out\/(?<name>.+)$/u.exec(url.pathname)?.groups?.name;
    const jobId = /^\/jobs\/(?<id>[^/]+)/u.exec(url.pathname)?.groups?.id ?? "";

    if (request.method === "POST" && url.pathname.endsWith("/start")) {
      const body = recipeJobStart.parse(await request.json());

      return await this.start(body, () => {
        begin(body, jobId);
      });
    }

    if (request.method === "POST" && url.pathname.endsWith("/cancel")) {
      if (await this.stillRunning()) {
        await stop(jobId);
      }

      const state = await this.load();

      return state ? json(state) : json({ error: "no such job" }, 404);
    }

    if (request.method === "POST" && url.pathname.endsWith("/final")) {
      return await this.recordFinal(request);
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

  private async start(body: StartBody, begin: () => void) {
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
      idleSeconds: null,
      outputs: [],
      recipe: body.recipe,
      result: null,
      seconds: null,
      status: "queued",
      userId: body.userId,
    };

    await this.save(state);
    begin();

    return json(state);
  }

  private async recordFinal(request: Request) {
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

  private async readOutput(name: string) {
    const state = await this.load();
    const file = state?.outputs.find((o) => o.name === name);
    const count = file ? Math.ceil(file.bytes / CHUNK_BYTES) : 0;
    const first = file ? await this.storage.get(chunkKey(name, 0)) : undefined;

    if (!file || (count > 0 && first === undefined)) {
      return json({ error: `${name} is no longer kept` }, 404);
    }

    const { storage } = this;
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
}
