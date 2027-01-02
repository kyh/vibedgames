import { DurableObject } from "cloudflare:workers";
import type { RecipeImage, RecipeName } from "@repo/contract/asset/recipe-schema";
import { runInOrder } from "@repo/contract/run-in-order";
import {
  CLOUD_DECIDE_URL,
  MAX_RECIPE_OUTPUT_BYTES,
  RECIPES,
} from "@repo/contract/asset/recipe-schema";
import { recipeJobOutput } from "@repo/contract/asset/recipe-job-wire";
import { z } from "zod";

import { askContainer, startContainer, stopContainer, untilStopped } from "./container.ts";
import type { StartBody } from "./job-book.ts";
import { JobBook } from "./job-book.ts";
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

const IDLE_MS = 60_000;

const STOPPED = "The container stopped before the job finished.";

const recipeContainer = (image: RecipeImage) =>
  class extends DurableObject<Env> {
    private readonly book = new JobBook(this.ctx.storage);
    private startedAt: number | null = null;

    constructor(ctx: DurableObjectState, env: Env) {
      super(ctx, env);
      void ctx.blockConcurrencyWhile(async () => {
        await this.book.fail(STOPPED);
        await stopContainer(ctx);
      });
    }

    override async fetch(request: Request) {
      return await this.book.route(
        request,
        (body) => {
          this.ctx.waitUntil(this.runJob(body));
        },
        async () => {
          await this.book.cancel(
            this.startedAt === null ? 0 : (Date.now() - this.startedAt) / 1000,
          );
          await stopContainer(this.ctx);
        },
      );
    }

    override async alarm() {
      await this.book.tend();
    }

    private async watch() {
      await untilStopped(this.ctx);
      await this.book.fail(STOPPED);
    }

    private async runJob(body: StartBody) {
      try {
        await this.book.beat();
        // SAFETY: JobBook.route starts a job only for a recipe name.
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- the start body carries the name as a string on the wire
        const recipe = body.recipe as RecipeName;
        const { decide } = body;

        await startContainer(this.ctx, {
          idleMs: IDLE_MS,
          image,
          prepare: async (container) => {
            if (decide !== undefined) {
              await container.interceptOutboundHttp(
                new URL(CLOUD_DECIDE_URL).hostname,
                this.ctx.exports.DecideProxy({ props: decide }),
              );
            }
          },
        });
        this.ctx.waitUntil(this.watch());
        this.startedAt = Date.now();
        await this.book.update({ status: "running" });

        const staged = await runInOrder(body.files, async (file, index) => ({
          field: file.field,
          name: await stageFile(
            this.env.GAMES_BUCKET,
            file,
            index,
            async (name, stream) =>
              await askContainer(this.ctx, `/in/${encodeURIComponent(name)}`, {
                body: stream,
                method: "PUT",
              }),
          ),
        }));

        if (!(await this.book.stillRunning())) {
          await stopContainer(this.ctx);

          return;
        }

        await withinCap(RECIPES[recipe].capSeconds, async () => {
          await this.execute(recipe, byField(staged), body.params);
        });
      } catch (error) {
        await this.book.fail(error instanceof Error ? error.message : String(error));
        await stopContainer(this.ctx);
      }
    }

    private async execute(
      recipe: RecipeName,
      files: Record<string, string | string[]>,
      params: StartBody["params"],
    ) {
      const res = await askContainer(this.ctx, "/run", {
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
          async (name) => await askContainer(this.ctx, `/out/${encodeURIComponent(name)}`),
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
      await stopContainer(this.ctx);
      await this.book.tend();
    }
  };

/** One recipe job on the tools image: its state, and the container it runs in, alive only for this job. */
export const ToolsContainer = recipeContainer("tools");

/** The same on the Blender image. */
export const BlenderContainer = recipeContainer("blender");

/** The same on the browser image, whose playtests ask for decisions through DecideProxy. */
export const BrowserContainer = recipeContainer("browser");
