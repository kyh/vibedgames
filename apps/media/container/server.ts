import { createReadStream, createWriteStream, mkdirSync, rmSync, lstatSync } from "node:fs";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { pipeline } from "node:stream/promises";

import { isRecipeName, MAX_RECIPE_INPUT_BYTES, RECIPES } from "@repo/contract/asset/recipe-schema";
import { findTools, paramsSchema, RecipeError, runRecipe, WarmScene } from "@repo/recipes";
import type { JsonValue, RecipeFiles } from "@repo/recipes";
import { z } from "zod";

const ROOT = process.env.RECIPE_ROOT ?? "/work";
const INPUTS = path.join(ROOT, "in");
const OUTPUTS = path.join(ROOT, "out");
const PORT = Number(process.env.PORT ?? 8080);
const SAFE = /^(?!\.{1,2}$)[\w.-]+$/u;

const runBody = z.object({
  files: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
  params: z.record(z.string(), z.json()),
  recipe: z.string(),
});

const sceneRun = z.object({
  files: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
  params: z.record(z.string(), z.json()),
  recipe: z.string(),
});

const SCENE_JOB = /^\/scene\/jobs\/(?<job>[\w-]{1,80})(?:\/(?<rest>run|commit|in\/.+|out\/.+))?$/u;

let busy = false;
let warm: WarmScene | null = null;

const sceneOf = () => {
  if (!warm) {
    const { blender } = findTools();

    if (blender === undefined) {
      throw new RecipeError("This container has no Blender.");
    }

    warm = new WarmScene(blender, path.join(ROOT, "scene"));
  }

  return warm;
};

type Reply = Readonly<Record<string, JsonValue>>;

const send = (res: ServerResponse, status: number, body: Reply) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

const readJson = async (req: IncomingMessage) => {
  const chunks: Buffer[] = [];

  for await (const chunk of req) {
    chunks.push(Buffer.from(z.instanceof(Uint8Array).parse(chunk)));
  }

  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf-8"));

  return parsed;
};

const safePath = (dir: string, name: string) => {
  if (!SAFE.test(name)) {
    throw new RecipeError(`${name} is not a plain relative file name.`);
  }

  return path.join(dir, name);
};

const localFiles = (files: z.infer<typeof runBody>["files"]) => {
  const local: RecipeFiles = {};

  for (const [key, value] of Object.entries(files)) {
    local[key] = Array.isArray(value)
      ? value.map((name) => safePath(INPUTS, name))
      : safePath(INPUTS, value);
  }

  return local;
};

const putInput = async (req: IncomingMessage, res: ServerResponse, name: string, dir = INPUTS) => {
  const target = safePath(dir, name);
  mkdirSync(path.dirname(target), { recursive: true });
  let size = 0;

  req.on("data", (chunk: Buffer) => {
    size += chunk.length;

    if (size > MAX_RECIPE_INPUT_BYTES) {
      req.destroy(new RecipeError(`${name} is over ${MAX_RECIPE_INPUT_BYTES} bytes.`));
    }
  });

  await pipeline(req, createWriteStream(target));
  send(res, 200, { bytes: size, name });
};

const run = async (req: IncomingMessage, res: ServerResponse) => {
  if (busy) {
    send(res, 409, { error: "A job is already running in this container." });

    return;
  }

  busy = true;

  try {
    const body = runBody.parse(await readJson(req));

    if (!isRecipeName(body.recipe)) {
      throw new RecipeError(`${body.recipe} is not a recipe.`);
    }

    rmSync(OUTPUTS, { force: true, recursive: true });
    const started = performance.now();

    const outcome = await runRecipe(body.recipe, {
      files: localFiles(body.files),
      out: OUTPUTS,
      params: body.params,
    });

    send(res, 200, {
      outputs: outcome.outputs.map(({ bytes, contentType, name }) => ({
        bytes,
        contentType,
        name,
      })),
      result: outcome.result,
      seconds: (performance.now() - started) / 1000,
    });
  } catch (error) {
    send(res, error instanceof RecipeError ? 422 : 500, {
      error: error instanceof Error ? error.message : String(error),
    });
  } finally {
    busy = false;
  }
};

const getOutput = async (res: ServerResponse, name: string, dir = OUTPUTS) => {
  const file = safePath(dir, name);
  const info = lstatSync(file);

  if (!info.isFile() || info.nlink !== 1) {
    throw new RecipeError("Expected a regular output file.");
  }

  const { size } = info;
  res.writeHead(200, {
    "content-length": String(size),
    "content-type": "application/octet-stream",
  });
  await pipeline(createReadStream(file), res);
};

const sceneJob = async (req: IncomingMessage, res: ServerResponse, job: string, rest?: string) => {
  const scene = sceneOf();
  const dir = scene.jobDir(job);

  if (req.method === "PUT" && rest?.startsWith("in/") === true) {
    await putInput(req, res, decodeURIComponent(rest.slice(3)), path.join(dir, "in"));
  } else if (req.method === "GET" && rest?.startsWith("out/") === true) {
    await getOutput(res, decodeURIComponent(rest.slice(4)), path.join(dir, "out"));
  } else if (req.method === "POST" && rest === "run") {
    const body = sceneRun.parse(await readJson(req));

    if (!isRecipeName(body.recipe) || !body.recipe.startsWith("blender-")) {
      throw new RecipeError(`${body.recipe} is not a scene recipe.`);
    }

    const params = paramsSchema(body.recipe).safeParse(body.params);

    if (!params.success) {
      throw new RecipeError(
        params.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      );
    }

    const cap = RECIPES[body.recipe].capSeconds;
    const json = z.record(z.string(), z.json()).parse(params.data);
    send(res, 200, await scene.run(job, body.recipe, json, body.files, cap));
  } else if (req.method === "POST" && rest === "commit") {
    const { revision } = z.object({ revision: z.number().int() }).parse(await readJson(req));
    await scene.commit(job, revision);
    send(res, 200, { revision });
  } else if (req.method === "DELETE" && rest === undefined) {
    scene.forget(job);
    send(res, 200, { job });
  } else {
    send(res, 404, { error: "not found" });
  }
};

const handleScene = async (req: IncomingMessage, res: ServerResponse, url: URL) => {
  const job = SCENE_JOB.exec(url.pathname)?.groups;

  if (job?.job !== undefined) {
    await sceneJob(req, res, job.job, job.rest);
  } else if (req.method === "GET" && url.pathname === "/scene") {
    send(res, 200, { revision: warm?.revision ?? null });
  } else if (req.method === "PUT" && url.pathname === "/scene") {
    const revision = z.coerce.number().int().parse(url.searchParams.get("revision"));
    const scene = sceneOf();
    rmSync(scene.incoming, { force: true });
    await pipeline(req, createWriteStream(scene.incoming));

    if (lstatSync(scene.incoming).size === 0) {
      rmSync(scene.incoming);
    }

    await scene.load(revision);
    send(res, 200, { revision });
  } else {
    send(res, 404, { error: "not found" });
  }
};

const handle = async (req: IncomingMessage, res: ServerResponse) => {
  const url = new URL(req.url ?? "/", "http://container");
  const name = decodeURIComponent(url.pathname.replace(/^\/(?:in|out)\//u, ""));

  if (url.pathname === "/scene" || url.pathname.startsWith("/scene/")) {
    await handleScene(req, res, url);
  } else if (req.method === "GET" && url.pathname === "/health") {
    send(res, 200, { ok: true });
  } else if (req.method === "PUT" && url.pathname.startsWith("/in/")) {
    await putInput(req, res, name);
  } else if (req.method === "POST" && url.pathname === "/run") {
    await run(req, res);
  } else if (req.method === "GET" && url.pathname.startsWith("/out/")) {
    await getOutput(res, name);
  } else {
    send(res, 404, { error: "not found" });
  }
};

mkdirSync(INPUTS, { recursive: true });

const serve = async (req: IncomingMessage, res: ServerResponse) => {
  try {
    await handle(req, res);
  } catch (error) {
    if (!res.headersSent) {
      send(res, error instanceof RecipeError ? 400 : 500, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
};

createServer((req, res) => {
  void serve(req, res);
}).listen(PORT);
