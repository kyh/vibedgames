import { Container } from "@cloudflare/containers";
import type { RecipeName } from "@repo/contract/asset/recipe-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import {
  CLOUD_DECIDE_URL,
  MAX_RECIPE_OUTPUT_BYTES,
  RECIPES,
} from "@repo/contract/asset/recipe-schema";
import { recipeJobOutput } from "@repo/contract/asset/recipe-job-wire";
import { z } from "zod";

import type { StartBody } from "./job-book.ts";
import { JobBook, KEEP_OUTPUTS_MS } from "./job-book.ts";
import { JobFailureError } from "./job-failure.ts";
import { byField, errorText, stageFile, withinCap } from "./stage.ts";

const runAnswer = z.object({
  outputs: z.array(recipeJobOutput),
  result: z.json(),
  seconds: z.number(),
});

/** Checks one output against the cap a recipe returns, and reads it out of the container. */
export const readOutput = async (
  file: z.infer<typeof recipeJobOutput>,
  fetchOut: (name: string) => Promise<Response>,
) => {
  if (file.bytes > MAX_RECIPE_OUTPUT_BYTES) {
    throw new JobFailureError(
      `${file.name} is ${file.bytes} bytes, over the ${MAX_RECIPE_OUTPUT_BYTES} a recipe returns; ask for less (a lower crf, size or frame count).`,
    );
  }

  const res = await fetchOut(file.name);

  if (!res.ok) {
    throw new JobFailureError(`${file.name}: ${await errorText(res)}`);
  }

  return new Uint8Array(await res.arrayBuffer());
};

/** One recipe job: its state, and the container it runs in, alive only for this job. */
export class RecipeJob extends Container {
  override defaultPort = 8080;
  override enableInternet = false;
  override sleepAfter = "15m";
  private readonly book = new JobBook(this.ctx.storage);

  override async fetch(request: Request) {
    return await this.book.route(request, (body) => {
      this.ctx.waitUntil(this.runJob(body));
    });
  }

  private async runJob(body: StartBody) {
    try {
      if (body.decide !== undefined) {
        await this.setOutboundByHost(new URL(CLOUD_DECIDE_URL).hostname, "decide", body.decide);
      }

      // SAFETY: JobBook.route starts a job only for a recipe name.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- the start body carries the name as a string on the wire
      const recipe = body.recipe as RecipeName;
      await this.startAndWaitForPorts();
      await this.book.update({ status: "running" });

      const staged = await runInOrder(body.files, async (file, index) => ({
        field: file.field,
        name: await stageFile(
          file,
          index,
          async (name, stream) =>
            await this.containerFetch(`http://container/in/${encodeURIComponent(name)}`, {
              body: stream,
              method: "PUT",
            }),
        ),
      }));

      await withinCap(RECIPES[recipe].capSeconds, async () => {
        await this.execute(recipe, byField(staged), body.params);
      });
    } catch (error) {
      await this.book.fail(error instanceof Error ? error.message : String(error));
      await this.destroy();
    }
  }

  private async execute(
    recipe: RecipeName,
    files: Record<string, string | string[]>,
    params: StartBody["params"],
  ) {
    const res = await this.containerFetch("http://container/run", {
      body: JSON.stringify({ files, params, recipe }),
      headers: { "content-type": "application/json" },
      method: "POST",
    });

    if (!res.ok) {
      throw new JobFailureError(await errorText(res));
    }

    const answer = runAnswer.parse(await res.json());

    if (!(await this.book.stillRunning())) {
      return;
    }

    await runInOrder(answer.outputs, async (file) => {
      const bytes = await readOutput(
        file,
        async (name) =>
          await this.containerFetch(`http://container/out/${encodeURIComponent(name)}`),
      );

      await this.book.keep(file.name, bytes);
    });

    if (!(await this.book.stillRunning())) {
      await this.book.dropOutputs();

      return;
    }

    await this.book.update({
      endedAt: Date.now(),
      outputs: answer.outputs,
      result: answer.result,
      seconds: answer.seconds,
      status: "done",
    });
    await this.destroy();
    await this.schedule(new Date(Date.now() + KEEP_OUTPUTS_MS), "dropOutputs");
  }

  async dropOutputs() {
    await this.book.dropOutputs();
  }

  override async onStop() {
    const state = await this.book.load();

    if (state && (state.status === "queued" || state.status === "running")) {
      await this.book.fail("The container stopped before the job finished.");
    }
  }
}
