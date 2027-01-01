// oxlint-disable-next-line typescript/triple-slash-reference -- types the .py text imports for every program that compiles this file, the CLI and media among them
/// <reference path="./python.d.ts" />
import type { ChildProcess } from "node:child_process";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import type { Readable } from "node:stream";

import { SCENE_STEP_SECONDS } from "@repo/contract/asset/recipe-schema";
import { z } from "zod";

import type { JsonValue, RecipeFiles } from "../recipe.ts";
import { RecipeError } from "../recipe.ts";
import MATERIALS from "./materials.py";
import PRELUDE from "./prelude.py";
import PARTS from "./parts.py";
import SCENE from "./scene.py";
import SCENE_HOST from "./scene_host.py";

const reply = z.union([
  z.object({ ok: z.literal(true), result: z.json() }),
  z.object({ error: z.string(), ok: z.literal(false), recipe_error: z.boolean() }),
]);

type Reply = z.infer<typeof reply>;

const TAIL_LINES = 20;

interface Pending {
  settle: (answer: Reply | Error) => void;
}

interface Running {
  child: ChildProcess;
  pending: Pending | null;
  tail: string[];
}

const keepTail = (tail: string[], stream: Readable | null) => {
  if (!stream) {
    return;
  }

  createInterface({ input: stream }).on("line", (line) => {
    tail.push(line);
    tail.splice(0, Math.max(0, tail.length - TAIL_LINES));
  });
};

/**
 * One long-lived Blender that answers scene requests (`scene_host.py`), so a scene stays open
 * between jobs instead of a new Blender loading its snapshot each time. It restarts by itself
 * after a crash or a request that ran past its time, with an empty scene: the caller reopens one.
 */
export class SceneHost {
  private running: Running | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly blender: string;
  private readonly dir: string;

  constructor(blender: string, dir: string) {
    this.blender = blender;
    this.dir = dir;
  }

  /** True while a Blender is up; after it stops, the next request starts a new one with no scene open. */
  get alive() {
    return this.running !== null;
  }

  /** Opens a snapshot, or an empty scene for `null`. */
  async open(file: string | null) {
    await this.request({ op: "open", path: file }, SCENE_STEP_SECONDS);
  }

  /** Runs one scene recipe on the open scene; past `capSeconds` Blender is stopped and the job fails. */
  async run(
    recipe: string,
    params: Readonly<Record<string, JsonValue>>,
    files: RecipeFiles,
    out: string,
    capSeconds: number,
  ) {
    mkdirSync(out, { recursive: true });
    const paths: Record<string, string | string[]> = {};

    for (const [field, value] of Object.entries(files)) {
      if (value !== undefined) {
        paths[field] = value;
      }
    }

    return await this.request({ files: paths, op: "run", out, params, recipe }, capSeconds);
  }

  /** Writes the open scene, every external file packed in, as one compressed .blend. */
  async save(file: string, capSeconds: number) {
    await this.request({ op: "save", path: file }, capSeconds);
  }

  /** Stops Blender; a later request starts a new one. */
  close() {
    const { running } = this;
    this.running = null;
    running?.child.kill("SIGKILL");
    running?.pending?.settle(new RecipeError("Blender was stopped."));
  }

  private async request(body: Record<string, JsonValue>, seconds: number) {
    const next = this.queue.then(async () => await this.send(body, seconds));
    this.queue = next.catch(() => null);

    return await next;
  }

  private async send(body: Record<string, JsonValue>, seconds: number) {
    const running = this.running ?? (await this.start());
    const answer = await this.exchange(running, `${JSON.stringify(body)}\n`, seconds);

    if (answer.ok) {
      return answer.result;
    }

    throw answer.recipe_error ? new RecipeError(answer.error) : new Error(answer.error);
  }

  private async start() {
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(path.join(this.dir, "prelude.py"), PRELUDE);
    writeFileSync(path.join(this.dir, "materials.py"), MATERIALS);
    writeFileSync(path.join(this.dir, "parts.py"), PARTS);
    writeFileSync(path.join(this.dir, "scene.py"), SCENE);
    writeFileSync(path.join(this.dir, "scene_host.py"), SCENE_HOST);

    const child = spawn(
      this.blender,
      [
        "--background",
        "--factory-startup",
        "--disable-autoexec",
        "--python-exit-code",
        "1",
        "--python-expr",
        `import sys; sys.path.insert(0, ${JSON.stringify(this.dir)})`,
        "--python",
        path.join(this.dir, "scene_host.py"),
      ],
      { cwd: this.dir, stdio: ["pipe", "pipe", "pipe", "pipe"] },
    );

    const running: Running = { child, pending: null, tail: [] };
    keepTail(running.tail, child.stdout);
    keepTail(running.tail, child.stderr);

    const replies = child.stdio.at(3);

    if (!replies || !("on" in replies)) {
      child.kill("SIGKILL");
      throw new Error("Blender's reply channel did not open.");
    }

    // SAFETY: stdio[3] was opened as "pipe", which node gives as a readable stream.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- ChildProcess types extra stdio entries as Readable | Writable
    createInterface({ input: replies as Readable }).on("line", (line) => {
      const parsed = reply.safeParse(JSON.parse(line));
      running.pending?.settle(parsed.success ? parsed.data : new Error(`Bad reply: ${line}`));
    });

    child.on("exit", (code, signal) => {
      if (this.running === running) {
        this.running = null;
      }

      const why = signal ?? `code ${code ?? "?"}`;
      running.pending?.settle(
        new Error(`Blender stopped (${why}):\n${running.tail.join("\n")}`.trim()),
      );
    });

    child.on("error", (error) => {
      running.pending?.settle(error);
    });

    this.running = running;
    const ready = await this.exchange(running, null, SCENE_STEP_SECONDS);

    if (!ready.ok) {
      throw new Error(ready.error);
    }

    return running;
  }

  private async exchange(running: Running, line: string | null, seconds: number) {
    // oxlint-disable-next-line promise/avoid-new -- a reply arrives on a stream callback, bounded by a timer
    const answer = await new Promise<Reply | Error>((resolve) => {
      const timer = setTimeout(() => {
        running.pending = null;
        this.close();
        resolve(new RecipeError(`The job passed its ${seconds} s cap and was stopped.`));
      }, seconds * 1000);

      running.pending = {
        settle: (value) => {
          clearTimeout(timer);
          running.pending = null;
          resolve(value);
        },
      };

      if (line !== null) {
        running.child.stdin?.write(line);
      }
    });

    if (answer instanceof Error) {
      throw answer;
    }

    return answer;
  }
}
