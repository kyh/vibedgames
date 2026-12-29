import { DurableObject } from "cloudflare:workers";
import type { RecipeName } from "@repo/contract/asset/recipe-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import { z } from "zod";

import type { StartBody } from "./job-book.ts";
import { JobBook, KEEP_OUTPUTS_MS } from "./job-book.ts";
import type { SceneBilling } from "./scene-container.ts";
import { sceneReply } from "./scene-container.ts";
import { JobFailureError } from "./job-failure.ts";
import { readOutput } from "./recipe-container.ts";

/**
 * One call to a Blender session, kept as a job like any recipe's so `job_status` follows it the
 * same way; the session's warm container (`SceneContainer`) runs it.
 */
export class SceneJob extends DurableObject<Env> {
  private readonly book = new JobBook(this.ctx.storage);

  override async fetch(request: Request) {
    return await this.book.route(request, (body, jobId) => {
      this.ctx.waitUntil(this.runJob(jobId, body));
    });
  }

  override async alarm() {
    await this.book.dropOutputs();
  }

  private async runJob(jobId: string, body: StartBody) {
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
      await this.ctx.storage.setAlarm(Date.now() + KEEP_OUTPUTS_MS);
      await session.settle(answer.billing).catch(() => null);
    } catch (error) {
      if (billed !== null) {
        await session.unbill(billed).catch(() => null);
      }

      await this.book.fail(error instanceof Error ? error.message : String(error));
    } finally {
      await session.forget(jobId).catch(() => null);
    }
  }
}
