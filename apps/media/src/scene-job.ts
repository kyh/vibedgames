import { DurableObject } from "cloudflare:workers";
import type { RecipeName } from "@repo/contract/asset/recipe-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { recipeJobStart } from "@repo/contract/asset/recipe-job-wire";
import { z } from "zod";

import { JobBook } from "./job-book.ts";
import type { SceneBilling } from "./scene-container.ts";
import { INTERRUPTED, sceneReply } from "./scene-container.ts";
import { JobFailureError } from "./job-failure.ts";
import { readOutput } from "./recipe-container.ts";

const sceneJobCall = z.object({ body: recipeJobStart, jobId: z.string() });

type SceneJobCall = z.infer<typeof sceneJobCall>;

/**
 * One call to a Blender session, kept as a job like any recipe's so `job_status` follows it the
 * same way; the session's warm container (`SceneContainer`) runs it. A heartbeat alarm runs until
 * the job ends: if this object stopped meanwhile, the alarm asks the session for the same call
 * again, which answers with that call's outcome and never runs it twice.
 */
export class SceneJob extends DurableObject<Env> {
  private readonly book = new JobBook(this.ctx.storage);
  private running = false;
  private stopping: Promise<number | null> = Promise.resolve(null);

  override async fetch(request: Request) {
    if (!this.running && (await this.book.stillRunning())) {
      await this.ctx.storage.setAlarm(Date.now());
    }

    return await this.book.route(
      request,
      (body, jobId) => {
        this.ctx.waitUntil(this.begin({ body, jobId }));
      },
      async () => {
        await this.stop();
      },
    );
  }

  private async stop() {
    const call = sceneJobCall.safeParse(await this.ctx.storage.get("call"));

    if (!call.success) {
      return;
    }

    const { body, jobId } = call.data;
    const session = this.env.BLENDER_SESSIONS.getByName(z.uuid().parse(body.params.session_id));
    this.stopping = session.cancel(jobId).catch(() => null);
    const seconds = await this.stopping;

    if (seconds !== null) {
      await this.book.cancel(seconds);
    }
  }

  override async alarm() {
    if (!(await this.book.tend()) || this.running) {
      return;
    }

    const call = sceneJobCall.safeParse(await this.ctx.storage.get("call"));

    if (call.success) {
      this.ctx.waitUntil(this.runJob(call.data));
    } else {
      await this.book.fail(INTERRUPTED);
    }
  }

  private async begin(call: SceneJobCall) {
    this.running = true;
    await this.ctx.storage.put("call", call);
    await this.book.beat();
    await this.runJob(call);
  }

  private async runJob({ body, jobId }: SceneJobCall) {
    this.running = true;
    const sessionId = z.uuid().parse(body.params.session_id);
    const session = this.env.BLENDER_SESSIONS.getByName(sessionId);
    let billed: SceneBilling | null = null;

    try {
      await this.book.update({ status: "running" });

      const text = await session.run({
        files: body.files,
        jobId,
        params: body.params,
        // SAFETY: JobBook.route starts a job only for a recipe name, and only scene recipes get a scene job id.
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- the start body carries the name as a string on the wire
        recipe: body.recipe as RecipeName,
        sessionId,
        userId: body.userId,
      });

      const reply = sceneReply.parse(JSON.parse(text));

      if (!reply.ok) {
        throw new JobFailureError(reply.error);
      }

      const { answer } = reply;
      billed = answer.billing;

      await runInOrder(answer.outputs, async (file) => {
        const bytes = await readOutput(file, async (name) => await session.output(jobId, name));
        await this.book.keep(file.name, bytes);
      });

      if (!(await this.book.stillRunning())) {
        await this.book.dropOutputs();
        await session.unbill(answer.billing).catch(() => null);

        return;
      }

      await this.book.update({
        endedAt: Date.now(),
        idleSeconds: answer.idleSeconds,
        outputs: answer.outputs,
        result: answer.result,
        seconds: answer.seconds,
        status: "done",
      });
      await session.settle(answer.billing).catch(() => null);

      if (body.recipe === "blender-export" && body.params.objects === undefined) {
        await this.env.SCENES.getByName(body.userId)
          .exported(sessionId, z.number().parse(answer.result.revision))
          .catch(() => null);
      }
    } catch (error) {
      if (billed !== null) {
        await session.unbill(billed).catch(() => null);
      }

      if ((await this.stopping) === null) {
        await this.book.fail(error instanceof Error ? error.message : String(error));
      }
    } finally {
      await session.forget(jobId).catch(() => null);
      this.running = false;
    }
  }
}
