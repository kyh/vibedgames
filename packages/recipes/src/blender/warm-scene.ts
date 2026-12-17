import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";

import type { RecipeName } from "@repo/contract/asset/recipe-schema";
import { RECIPES, SCENE_STEP_SECONDS } from "@repo/contract/asset/recipe-schema";
import { z } from "zod";

import type { JsonValue, RecipeContext, RecipeFiles } from "../recipe.ts";
import { collectOutputs, need, RecipeError } from "../recipe.ts";
import { SceneHost } from "./scene-host.ts";

/** The scene recipes that change the scene and save a new revision. */
export const SCENE_EDITS: ReadonlySet<string> = new Set([
  "blender-execute-code",
  "blender-import-asset",
]);

const PURE: ReadonlySet<string> = new Set(["blender-get-scene-info"]);

const JOB = /^[\w-]{1,80}$/u;

/** Runs one scene recipe in a Blender of its own, the way `runRecipe` does on a caller's machine. */
export const runSceneOnce = async (ctx: RecipeContext<unknown>, recipe: RecipeName) => {
  const host = new SceneHost(need(ctx.tools.blender, "Blender"), path.join(ctx.work, "host"));

  try {
    const scene = z.string().optional().parse(ctx.files.scene);
    await host.open(scene ?? null);

    const result = await host.run(
      recipe,
      // SAFETY: runRecipe checked ctx.params against paramsSchema(recipe), the JSON fields of this recipe's input.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- the context's params are typed per handler, and every scene handler shares this one
      ctx.params as Record<string, JsonValue>,
      ctx.files,
      ctx.out,
      RECIPES[recipe].capSeconds,
    );

    if (SCENE_EDITS.has(recipe)) {
      await host.save(path.join(ctx.out, "session.blend"), SCENE_STEP_SECONDS);
    }

    return { outputs: [], result };
  } finally {
    host.close();
  }
};

const localFiles = (dir: string, names: Readonly<Record<string, string | string[]>>) => {
  const local: RecipeFiles = {};
  const at = (name: string) => path.join(dir, "in", path.basename(name));

  for (const [field, value] of Object.entries(names)) {
    local[field] = Array.isArray(value) ? value.map(at) : at(value);
  }

  return local;
};

/**
 * The one scene a session's container keeps open in Blender between jobs. `current.blend` is the
 * revision the store last committed; Blender's open scene matches it unless a job changed it since.
 * A job that changes it (a look adds a camera, a failed edit leaves half its work) marks it, and the
 * next job reopens `current.blend` first, from local disk. Jobs run one at a time, in order.
 */
export class WarmScene {
  /** The revision `current.blend` holds, or null until the session's snapshot is loaded. */
  revision: number | null = null;

  private readonly host: SceneHost;
  private stale = true;
  private saved: string | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly root: string;

  constructor(blender: string, root: string) {
    this.root = root;
    this.host = new SceneHost(blender, path.join(root, "host"));
    mkdirSync(root, { recursive: true });
  }

  /** Where a session snapshot is written before `load` takes it. */
  get incoming() {
    return path.join(this.root, "incoming.blend");
  }

  private get current() {
    return path.join(this.root, "current.blend");
  }

  /** A job's own folder: its staged inputs under `in`, what it wrote under `out`. */
  jobDir(job: string) {
    if (!JOB.test(job)) {
      throw new RecipeError(`${job} is not a job id.`);
    }

    return path.join(this.root, "jobs", job);
  }

  /** Takes `incoming` (absent for an empty scene) as the session at `revision`. */
  async load(revision: number) {
    await this.serial(() => {
      if (existsSync(this.incoming)) {
        renameSync(this.incoming, this.current);
      } else {
        rmSync(this.current, { force: true });
      }

      this.revision = revision;
      this.stale = true;
      this.saved = null;
    });
  }

  /** Runs a scene recipe on the open scene; an edit also writes `out/session.blend` for the store. */
  async run(
    job: string,
    recipe: RecipeName,
    params: Readonly<Record<string, JsonValue>>,
    names: Readonly<Record<string, string | string[]>>,
    capSeconds: number,
  ) {
    return await this.serial(async () => {
      if (this.revision === null) {
        throw new RecipeError("No scene is loaded.");
      }

      const dir = this.jobDir(job);
      const out = path.join(dir, "out");
      const started = performance.now();

      if (this.stale || !this.host.alive) {
        await this.host.open(existsSync(this.current) ? this.current : null);
        this.stale = false;
      }

      this.stale = !PURE.has(recipe);
      this.saved = null;
      const files = localFiles(dir, names);
      const result = await this.host.run(recipe, params, files, out, capSeconds);

      if (SCENE_EDITS.has(recipe)) {
        await this.host.save(path.join(out, "session.blend"), SCENE_STEP_SECONDS);
        this.saved = job;
      }

      return {
        outputs: collectOutputs(out).map(({ bytes, contentType, name }) => ({
          bytes,
          contentType,
          name,
        })),
        result,
        seconds: (performance.now() - started) / 1000,
      };
    });
  }

  /** Makes a saved edit the session's revision; Blender's open scene already holds it. */
  async commit(job: string, revision: number) {
    await this.serial(() => {
      const snapshot = path.join(this.jobDir(job), "out", "session.blend");

      if (!existsSync(snapshot)) {
        throw new RecipeError(`${job} saved no snapshot.`);
      }

      renameSync(snapshot, this.current);
      this.revision = revision;
      this.stale = this.saved !== job;
      this.saved = null;
    });
  }

  /** Stops Blender; the next job starts a new one and reopens the session. */
  close() {
    this.host.close();
  }

  /** Drops a job's inputs and outputs. */
  forget(job: string) {
    rmSync(this.jobDir(job), { force: true, recursive: true });
  }

  private async serial<T>(work: () => T | Promise<T>) {
    const next = this.queue.then(work);
    this.queue = next.catch(() => null);

    return await next;
  }
}
