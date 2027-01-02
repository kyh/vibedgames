import { DurableObject } from "cloudflare:workers";
import type { RecipeName } from "@repo/contract/asset/recipe-schema";
import {
  MAX_RECIPE_OUTPUT_BYTES,
  SCENE_IDLE_SECONDS,
  sceneCallSeconds,
} from "@repo/contract/asset/recipe-schema";
import { recipeJobOutput } from "@repo/contract/asset/recipe-job-wire";
import { runInOrder } from "@repo/contract/run-in-order";
import { z } from "zod";

import { askContainer, startContainer, stopContainer } from "./container.ts";
import type { StartBody } from "./job-book.ts";
import { JobFailureError } from "./job-failure.ts";
import { fetchAsset } from "./polyhaven.ts";
import { checkOutputs } from "./scene-outputs.ts";
import { byField, CapError, errorText, peek, stageFile, withinCap } from "./stage.ts";

/** One call to a session: a scene recipe the session's SceneJob hands over. */
interface SceneCall {
  jobId: string;
  recipe: RecipeName;
  sessionId: string;
  userId: string;
  files: StartBody["files"];
  params: StartBody["params"];
}

const runAnswer = z.object({
  outputs: z.array(recipeJobOutput),
  result: z.record(z.string(), z.json()),
  seconds: z.number(),
});

const billing = z.object({ at: z.number(), before: z.number().nullable(), wake: z.boolean() });

/** What a successful call changed in the session's billing, so a job that fails afterward can undo it. */
export type SceneBilling = z.infer<typeof billing>;

const sceneAnswer = z.object({
  billing,
  idleSeconds: z.number(),
  outputs: z.array(recipeJobOutput),
  result: z.record(z.string(), z.json()),
  seconds: z.number(),
});

/** What `run` answers, as JSON text: the call's answer, or why it failed. */
export const sceneReply = z.discriminatedUnion("ok", [
  z.object({ answer: sceneAnswer, ok: z.literal(true) }),
  z.object({ error: z.string(), ok: z.literal(false) }),
]);

const loaded = z.object({ revision: z.number().nullable() });

const EDITS: ReadonlySet<RecipeName> = new Set(["blender-execute-code", "blender-import-asset"]);

/** Why a call has no outcome: its session restarted while it ran. */
export const INTERRUPTED =
  "The session restarted before this call finished. Resume the scene to see whether it saved a new revision, then run it again if it did not. It was not charged.";

const callKey = (jobId: string) => `call:${jobId}`;

/** Why a call has no outcome: its job was cancelled. */
const CANCELLED = "Cancelled.";

const SETTLE_WAIT_MS = 60_000;

const IDLE_MS = SCENE_IDLE_SECONDS * 1000;

/**
 * One Blender session's warm container: Blender keeps the scene open between calls, so a call
 * runs at once instead of booting a container and loading the snapshot. Calls run one at a time.
 * The snapshot store stays the truth: an edit commits a revision before it is answered, and a
 * container that slept, crashed or holds another revision reloads the current one first.
 */
export class SceneContainer extends DurableObject<Env> {
  private queue: Promise<unknown> = Promise.resolve();
  private readonly calls = new Map<string, Promise<string>>();
  private readonly waiting = new Set<string>();
  private current: {
    cancelled: boolean;
    jobId: string;
    saving: boolean;
    startedAt: number;
  } | null = null;
  private settled: Promise<unknown> = Promise.resolve();
  private gate: { at: number; open: () => void } | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const { container } = ctx;

    if (container?.running === true) {
      void ctx.blockConcurrencyWhile(async () => {
        await container.setInactivityTimeout(IDLE_MS);
      });
    }
  }

  /**
   * Runs one scene call after any before it; answers `sceneReply` as JSON text. Asked again for the
   * same job, until `forget`, it answers the first run's outcome.
   */
  async run(call: SceneCall) {
    const next = this.calls.get(call.jobId) ?? this.enqueue(call);
    this.calls.set(call.jobId, next);

    return await next;
  }

  /**
   * Stops a call that waits its turn or runs, and answers the seconds it ran; null when it is too
   * late: it ended, or its edit is being saved. A script cannot be interrupted, so a running call
   * stops its container, and the next one reopens the scene as it was before.
   */
  async cancel(jobId: string) {
    if (this.waiting.delete(jobId)) {
      return 0;
    }

    const { current } = this;

    if (current?.jobId !== jobId || current.saving) {
      return null;
    }

    current.cancelled = true;
    await stopContainer(this.ctx);

    return (Date.now() - current.startedAt) / 1000;
  }

  private async enqueue(call: SceneCall) {
    this.waiting.add(call.jobId);

    const next = this.queue.then(async () => {
      if (!this.waiting.delete(call.jobId)) {
        return JSON.stringify({ error: CANCELLED, ok: false });
      }

      this.current = {
        cancelled: false,
        jobId: call.jobId,
        saving: false,
        startedAt: Date.now(),
      };

      try {
        if ((await this.ctx.storage.get(callKey(call.jobId))) !== undefined) {
          throw new JobFailureError(INTERRUPTED);
        }

        await this.ctx.storage.put(callKey(call.jobId), true);

        return JSON.stringify({ answer: await this.runNow(call), ok: true });
      } catch (error) {
        return JSON.stringify({
          error: error instanceof Error ? error.message : String(error),
          ok: false,
        });
      } finally {
        this.current = null;
      }
    });

    this.queue = next;

    return await next;
  }

  /** One output a call wrote, until `forget`. */
  async output(jobId: string, name: string) {
    return await askContainer(this.ctx, `/scene/jobs/${jobId}/out/${encodeURIComponent(name)}`);
  }

  /** Drops a call's outcome, and its files from the container. */
  async forget(jobId: string) {
    this.calls.delete(jobId);
    await this.ctx.storage.delete(callKey(jobId));

    if (this.ctx.container?.running === true) {
      await askContainer(this.ctx, `/scene/jobs/${jobId}`, { method: "DELETE" });
    }
  }

  /** Confirms a call's billing once its job is done; the next call waits for this before it bills. */
  settle(done: SceneBilling) {
    if (this.gate?.at === done.at) {
      this.gate.open();
      this.gate = null;
    }
  }

  /** Undoes a call's billing when its job failed after the call: its wake and warm time carry to the next call. */
  async unbill(done: SceneBilling) {
    if ((await this.ctx.storage.get("lastBilledAt")) === done.at) {
      await (done.before === null
        ? this.ctx.storage.delete("lastBilledAt")
        : this.ctx.storage.put("lastBilledAt", done.before));

      if (done.wake) {
        await this.ctx.storage.put("unbilledWake", true);
      }
    }

    this.settle(done);
  }

  /** Stops the container and forgets the session, for a deleted scene. */
  async end() {
    await stopContainer(this.ctx);
    await this.ctx.storage.deleteAll();
  }

  private async runNow(call: SceneCall) {
    await this.settled;
    const expected = z.number().optional().parse(call.params.revision);
    const head = await this.env.SCENES.getByName(call.userId).revision(call.sessionId, expected);
    const owner = await this.ctx.storage.get("owner");

    if (owner !== undefined && owner !== call.userId) {
      throw new JobFailureError("Unknown Blender session.");
    }

    await this.ctx.storage.put("owner", call.userId);
    const owed = (await this.ctx.storage.get("unbilledWake")) === true;
    const cold = owed || this.ctx.container?.running !== true;
    const started = Date.now();

    const last = z
      .number()
      .optional()
      .parse(await this.ctx.storage.get("lastBilledAt"));

    const gap = last === undefined ? 0 : (started - last) / 1000;
    const idleSeconds = cold ? SCENE_IDLE_SECONDS : Math.min(SCENE_IDLE_SECONDS, gap);

    try {
      const ran = await this.call(call, head);
      const at = Date.now();

      const answer: z.infer<typeof sceneAnswer> = {
        ...ran,
        billing: { at, before: last ?? null, wake: cold },
        idleSeconds,
        seconds: (at - started) / 1000,
      };

      await this.ctx.storage.put({ lastBilledAt: at, unbilledWake: false });
      this.holdBilling(at);

      return answer;
    } catch (error) {
      if (cold && this.ctx.container?.running === true) {
        await this.ctx.storage.put("unbilledWake", true);
      }

      throw error;
    }
  }

  private async call(call: SceneCall, head: number) {
    await startContainer(this.ctx, { idleMs: IDLE_MS, image: "blender" });
    await this.loadRevision(call.sessionId, head);
    const files = await this.stage(call);
    this.refuseCancelled();

    try {
      return await withinCap(sceneCallSeconds(call.recipe), async (beginCommit) => {
        const res = await askContainer(this.ctx, `/scene/jobs/${call.jobId}/run`, {
          body: JSON.stringify({ files, params: call.params, recipe: call.recipe }),
          headers: { "content-type": "application/json" },
          method: "POST",
        });

        if (!res.ok) {
          throw new JobFailureError(await errorText(res));
        }

        const ran = runAnswer.parse(await res.json());

        if (JSON.stringify(ran.result).length > 200_000) {
          throw new JobFailureError("Blender report too large. Request fewer objects.");
        }

        if (EDITS.has(call.recipe)) {
          const checkpoint = await this.commit(call, head, ran.outputs, beginCommit);

          return { outputs: [], result: { ...ran.result, ...checkpoint } };
        }

        checkOutputs(ran.outputs);

        return {
          outputs: ran.outputs,
          result: { ...ran.result, revision: head, session_id: call.sessionId },
        };
      });
    } catch (error) {
      if (error instanceof CapError) {
        await stopContainer(this.ctx);
      }

      throw error;
    }
  }

  private refuseCancelled() {
    if (this.current?.cancelled === true) {
      throw new JobFailureError(CANCELLED);
    }
  }

  private holdBilling(at: number) {
    this.gate?.open();

    // oxlint-disable-next-line promise/avoid-new -- settle() or unbill() opens it from another RPC, and a timer bounds it
    this.settled = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, SETTLE_WAIT_MS);

      this.gate = {
        at,
        open: () => {
          clearTimeout(timer);
          resolve();
        },
      };
    });
  }

  private async loadRevision(sessionId: string, head: number) {
    const answer = await askContainer(this.ctx, "/scene");
    const now = loaded.parse(await answer.json());

    if (now.revision === head) {
      return;
    }

    const store = this.env.SCENES.getByName(z.string().parse(await this.ctx.storage.get("owner")));
    const snapshot = await store.read(sessionId, head);

    const res = await askContainer(this.ctx, `/scene?revision=${head}`, {
      body: snapshot.body ?? new Uint8Array(),
      method: "PUT",
    });

    if (!res.ok) {
      throw new JobFailureError(await errorText(res));
    }
  }

  private async stage(call: SceneCall) {
    const put = async (name: string, body: ReadableStream<Uint8Array>) =>
      await askContainer(this.ctx, `/scene/jobs/${call.jobId}/in/${encodeURIComponent(name)}`, {
        body,
        method: "PUT",
      });

    const staged = await runInOrder(call.files, async (file, index) => ({
      field: file.field,
      name: await stageFile(this.env.GAMES_BUCKET, file, index, put),
    }));

    const { params } = call;

    if (call.recipe === "blender-import-asset" && params.source === "polyhaven") {
      const name = await fetchAsset(
        z.string().parse(params.id),
        z.string().parse(params.asset_type),
        async (part, source) => {
          const { stream } = await peek(source);
          const res = await put(part, stream);

          if (!res.ok) {
            throw new JobFailureError(await errorText(res));
          }

          return part;
        },
      );

      staged.push({ field: "model_url", name });
    }

    return byField(staged);
  }

  private async commit(
    call: SceneCall,
    head: number,
    outputs: z.infer<typeof runAnswer>["outputs"],
    beginCommit: () => number,
  ) {
    const snapshot = outputs.find((f) => f.name === "session.blend");

    if (outputs.length !== 1 || !snapshot) {
      throw new JobFailureError("Expected one private snapshot.");
    }

    if (snapshot.bytes > MAX_RECIPE_OUTPUT_BYTES) {
      throw new JobFailureError(
        `The scene takes ${Math.ceil(snapshot.bytes / 1024 ** 2)} MiB to save and may take ${MAX_RECIPE_OUTPUT_BYTES / 1024 ** 2}, so this edit was not kept. Delete the dense source models and images you no longer need, call bpy.ops.outliner.orphans_purge(do_recursive=True), then run it again.`,
      );
    }

    const data = await this.output(call.jobId, "session.blend");

    if (!data.ok || !data.body) {
      throw new JobFailureError("Snapshot unavailable.");
    }

    const { stream } = await peek(data.body);
    const store = this.env.SCENES.getByName(call.userId);
    this.refuseCancelled();

    if (this.current !== null) {
      this.current.saving = true;
    }

    const checkpoint = await store.commit(
      call.sessionId,
      head,
      { bytes: snapshot.bytes, stream },
      beginCommit(),
    );

    await askContainer(this.ctx, `/scene/jobs/${call.jobId}/commit`, {
      body: JSON.stringify({ revision: checkpoint.revision }),
      headers: { "content-type": "application/json" },
      method: "POST",
    }).catch(() => null);

    return checkpoint;
  }
}
