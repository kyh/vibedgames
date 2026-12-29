import type { RecipeImage } from "@repo/contract/asset/recipe-schema";
import { RECIPE_IMAGES } from "@repo/contract/asset/recipe-schema";

import { JobFailureError } from "./job-failure.ts";

const PORT = 8080;

const READY_MS = 60_000;

const PROBE_MS = 1000;

const RETRY_MS = 200;

const EXIT_SEEN_MS = 1000;

const STOPPED = "The container stopped before the job finished.";

interface Launch {
  image: RecipeImage;
  /** How long the container outlives its Durable Object's last activity, in milliseconds. */
  idleMs: number;
  /** Runs before each start: outbound intercepts end with the container they were set on. */
  prepare?: (container: Container) => Promise<void>;
}

const containerOf = (ctx: DurableObjectState) => {
  if (!ctx.container) {
    throw new Error("This Durable Object has no container in cloudflare.config.ts.");
  }

  return ctx.container;
};

/** Waits for a running container to stop, and answers why: null for a clean exit. */
export const untilStopped = async (ctx: DurableObjectState) => {
  try {
    await containerOf(ctx).monitor();

    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};

/** Kills the container, if one runs. */
export const stopContainer = async (ctx: DurableObjectState) => {
  if (ctx.container?.running === true) {
    await ctx.container.destroy();
  }
};

/** Starts the container unless it runs, and waits until its server answers. It has no internet. */
export const startContainer = async (
  ctx: DurableObjectState,
  { idleMs, image, prepare }: Launch,
) => {
  const container = containerOf(ctx);
  const deadline = Date.now() + READY_MS;

  const attempt: () => Promise<void> = async () => {
    try {
      if (!container.running) {
        await prepare?.(container);
        container.start({
          enableInternet: false,
          image: container.images[image],
          instance: RECIPE_IMAGES[image].instance,
        });
      }

      await container.setInactivityTimeout(idleMs);

      const answer = await container
        .getTcpPort(PORT)
        .fetch("http://container/", { signal: AbortSignal.timeout(PROBE_MS) });

      await answer.body?.cancel();
    } catch (error) {
      if (Date.now() > deadline) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new JobFailureError(`The container did not start: ${reason}`);
      }

      await scheduler.wait(RETRY_MS);
      await attempt();
    }
  };

  await attempt();
};

/** Sends one request to the server in a running container. */
export const askContainer = async (ctx: DurableObjectState, path: string, init?: RequestInit) => {
  const container = containerOf(ctx);

  if (!container.running) {
    throw new JobFailureError(STOPPED);
  }

  try {
    return await container.getTcpPort(PORT).fetch(`http://container${path}`, init);
  } catch (error) {
    await Promise.race([untilStopped(ctx), scheduler.wait(EXIT_SEEN_MS)]);

    throw container.running ? error : new JobFailureError(STOPPED);
  }
};
