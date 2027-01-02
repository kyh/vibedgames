import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

import { consola } from "consola";
import { create as tarCreate } from "tar";
import { z } from "zod";

import { RECIPES, RENDER_THREEJS_VIEWS } from "@repo/contract/asset/recipe-schema";
import { loadChromium, renderFactory } from "@repo/recipes/render-threejs";

import { createClient } from "../../lib/api.ts";
import { uploadFile } from "../../lib/media-upload.ts";
import { finish, followJob } from "../../lib/recipe-job.ts";
import { chooseWhere, parseWhere } from "../../lib/where.ts";

const USAGE = `Usage: vg asset render-threejs --factory <file> --export <name> --out-dir <dir> [options]

Render a generated three.js factory from fixed cameras for review. Writes <view>.png,
contact.json (mesh/material/geometry counts, sockets, pivots, bounds, page errors) and
parts.json (the manifest check-part-coverage reads).

Runs on this machine when the project has vite, three and playwright with its Chromium;
otherwise packs the factory, the local modules it imports and the public/ files it loads,
and renders on Vibedgames' servers (billed from $0.01).

  --project <dir>       Project the factory lives in (default: .)
  --factory <file>      Factory module, relative to --project
  --export <name>       Factory export, e.g. createChestModel
  --out-dir <dir>       Where the renders go
  --views <list>        ${RENDER_THREEJS_VIEWS.join(",")}, or az<degrees> (default: three-quarter,front,side)
  --size <px>           Square image size (default: 768)
  --elevation <deg>     Camera pitch for every view: match the reference's before comparing silhouettes
  --map-stripped        Neutral matte on every material; writes <view>-stripped.png and contact-stripped.json
  --transparent         Transparent backdrop (turntable evidence)
  --export-meshes       Also write meshes.json (world-space vertices and indices per mesh)
  --keep-harness        Leave the temporary page in <project>/.i2t-render (local runs only)
  --where <where>       auto (default), local or cloud`;

/** Its flags; `surface-parity.test.ts` holds them to the fields `asset_render_threejs` takes. */
export const OPTIONS = {
  elevation: { type: "string" },
  export: { type: "string" },
  "export-meshes": { default: false, type: "boolean" },
  factory: { type: "string" },
  help: { default: false, short: "h", type: "boolean" },
  "keep-harness": { default: false, type: "boolean" },
  "map-stripped": { default: false, type: "boolean" },
  "out-dir": { type: "string" },
  project: { default: ".", type: "string" },
  size: { default: "768", type: "string" },
  transparent: { default: false, type: "boolean" },
  views: { default: "three-quarter,front,side", type: "string" },
  where: { default: "auto", type: "string" },
} as const;

const params = RECIPES["render-threejs"].input.omit({ project_url: true, wait_seconds: true });

type Params = z.output<typeof params>;

const contactSummary = z.object({
  geometryCount: z.number(),
  materialCount: z.number(),
  meshCount: z.number(),
  pivots: z.array(z.string()),
  sockets: z.array(z.string()),
});

const LOCAL_IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["'](?<spec>\.{1,2}\/[^"']+)["']/gu;

const PUBLIC_URL =
  /["'`](?<url>\/[^"'`\s?#]+\.(?:png|jpe?g|webp|avif|ktx2|hdr|exr|glb|gltf|bin|json))["'`]/giu;

const EXTENSIONS = ["", ".ts", ".tsx", ".js", ".mjs", ".jsx", "/index.ts", "/index.js"];

const die = (message: string): never => {
  consola.error(message);
  process.exit(1);
};

const isFile = (file: string) => existsSync(file) && statSync(file).isFile();

const inside = (project: string, file: string) => {
  const rel = path.relative(project, file);

  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
};

const resolveImport = (from: string, spec: string) => {
  const base = path.resolve(path.dirname(from), spec);

  const candidates = [
    ...EXTENSIONS.map((ext) => base + ext),
    ...(base.endsWith(".js") ? [`${base.slice(0, -3)}.ts`, `${base.slice(0, -3)}.tsx`] : []),
  ];

  return candidates.find(isFile);
};

/** The factory, every local module it reaches and the `public/` files they name, relative to `project`. */
export const projectFiles = (project: string, factory: string) => {
  const files = new Set<string>();
  const pending = [path.resolve(project, factory)];

  while (pending.length > 0) {
    const file = pending.pop() ?? "";

    if (!files.has(file)) {
      files.add(file);
      const text = readFileSync(file, "utf-8");

      for (const match of text.matchAll(LOCAL_IMPORT)) {
        const spec = match.groups?.spec ?? "";
        const from = path.relative(project, file);

        const target =
          resolveImport(file, spec) ?? die(`${from} imports ${spec}, which is not a file.`);

        if (inside(project, target)) {
          pending.push(target);
        } else {
          die(`${from} imports ${spec}, outside --project.`);
        }
      }
    }
  }

  const publicDir = path.join(project, "public");

  const assets = [...files].flatMap((file) =>
    [...readFileSync(file, "utf-8").matchAll(PUBLIC_URL)].flatMap((match) => {
      const asset = path.join(publicDir, match.groups?.url ?? "");

      return isFile(asset) && inside(publicDir, asset) ? [asset] : [];
    }),
  );

  return [...new Set([...files, ...assets])].map((file) =>
    path.relative(project, file).split(path.sep).join("/"),
  );
};

const canResolve = (project: string, name: string) => {
  try {
    createRequire(path.join(project, "package.json")).resolve(name);

    return true;
  } catch {
    return false;
  }
};

const renderableHere = async (project: string) => {
  if (!canResolve(project, "vite") || !canResolve(project, "three")) {
    return false;
  }

  try {
    const chromium = await loadChromium(project);

    return existsSync(chromium.executablePath());
  } catch {
    return false;
  }
};

type ContactSummary = z.output<typeof contactSummary>;

const report = (c: ContactSummary | undefined, problems: readonly string[]) => {
  if (c !== undefined) {
    consola.log(
      `  meshes=${c.meshCount} materials=${c.materialCount} geometries=${c.geometryCount} pivots=${c.pivots.length} sockets=${c.sockets.length}`,
    );
  }

  if (problems.length > 0) {
    consola.log(["  PROBLEMS:", ...problems.slice(0, 5).map((p) => `    ${p}`)].join("\n"));
    process.exit(1);
  }
};

const renderLocally = async (
  project: string,
  input: Params,
  outDir: string,
  keepHarness: boolean,
) => {
  const rendered = await renderFactory({
    elevation: input.elevation,
    exportMeshes: input.export_meshes,
    exportName: input.export_name,
    factory: input.factory,
    keepHarness,
    mapStripped: input.map_stripped,
    modules: project,
    outDir,
    project,
    size: input.size,
    transparent: input.transparent,
    views: input.views,
  });

  consola.success(`rendered ${rendered.views.join(", ")} on this machine -> ${outDir}`);
  report(contactSummary.safeParse(rendered.contact).data, rendered.problems);
};

const cloudResult = z.object({
  contact: contactSummary.optional().catch(undefined),
  problems: z.array(z.string()).default([]),
  views: z.array(z.string()).default([]),
});

const submitPacked = async (project: string, input: Params) => {
  const files = projectFiles(project, input.factory);
  const dir = mkdtempSync(path.join(tmpdir(), "vg-render-threejs-"));
  const tarball = path.join(dir, "project.tar");

  try {
    await tarCreate({ cwd: project, file: tarball, follow: true, portable: true }, files);

    const client = createClient();

    const url = await uploadFile(client, {
      contentType: "application/x-tar",
      filename: "project.tar",
      path: tarball,
    });

    const job = await followJob(
      client,
      await client.asset.renderThreejs({ ...input, project_url: url, wait_seconds: 20 }),
    );

    return job;
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
};

const renderInCloud = async (project: string, input: Params, outDir: string) => {
  const job = await submitPacked(project, input);

  if (job.status === "failed") {
    die(`render-threejs failed: ${job.error ?? "no reason given"}`);
  }

  await finish(job, outDir);

  const result = cloudResult.safeParse(job.result);

  consola.success(
    `rendered ${result.data?.views.join(", ") ?? ""} on Vibedgames ($${job.cost_usd ?? 0}) -> ${outDir}`,
  );
  report(result.data?.contact, result.data?.problems ?? []);
};

export const run = async (argv: readonly string[]) => {
  const { values } = parseArgs({ args: [...argv], options: OPTIONS, strict: true });

  if (values.help) {
    console.log(USAGE);
    process.exit(0);
  }

  const project = path.resolve(values.project);
  const factory = values.factory ?? die(`--factory is required.\n\n${USAGE}`);
  const outDir = path.resolve(values["out-dir"] ?? die("--out-dir is required."));

  if (!isFile(path.resolve(project, factory))) {
    die(`factory not found: ${path.resolve(project, factory)}`);
  }

  const parsed = params.safeParse({
    elevation: values.elevation === undefined ? undefined : Number(values.elevation),
    export_meshes: values["export-meshes"],
    export_name: values.export ?? die("--export is required."),
    factory: path.relative(project, path.resolve(project, factory)).split(path.sep).join("/"),
    map_stripped: values["map-stripped"],
    size: Number(values.size),
    transparent: values.transparent,
    views: values.views
      .split(",")
      .map((view) => view.trim())
      .filter(Boolean),
  });

  if (!parsed.success) {
    die(parsed.error.issues.map((i) => `--${i.path.join(".")}: ${i.message}`).join("\n"));
  }

  const input = parsed.data ?? die("unreachable");
  const where = parseWhere(values.where, die);
  const canRunHere = where !== "cloud" && (await renderableHere(project));

  const chosen = chooseWhere(
    where,
    canRunHere,
    "vite, three and playwright (with `npx playwright install chromium`) in the project",
    die,
  );

  await (chosen === "local"
    ? renderLocally(project, input, outDir, values["keep-harness"])
    : renderInCloud(project, input, outDir));
};
