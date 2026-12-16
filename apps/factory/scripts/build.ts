import { copyFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { z } from "zod";

import { PLATFORMS } from "./platforms.ts";

const packageRoot = path.resolve(import.meta.dirname, "..");
const outDir = path.join(packageRoot, "dist", "npm", "factory");

const ownManifest = z.object({
  dependencies: z.record(z.string(), z.string()),
  name: z.literal("@vibedgames/factory"),
  version: z.string(),
});

const installedManifest = z.looseObject({ version: z.string() });

const readJson = async <T>(file: string, schema: z.ZodType<T>) =>
  schema.parse(JSON.parse(await readFile(file, "utf-8")));

const manifest = await readJson(path.join(packageRoot, "package.json"), ownManifest);

const dependencies = Object.fromEntries(
  await Promise.all(
    Object.keys(manifest.dependencies).map(async (name) => {
      const installed = await readJson(
        path.join(packageRoot, "node_modules", name, "package.json"),
        installedManifest,
      );

      const entry: [string, string] = [name, `^${installed.version}`];

      return entry;
    }),
  ),
);

await rm(outDir, { force: true, recursive: true });

await mkdir(path.join(outDir, "bin"), { recursive: true });

await copyFile(
  path.join(packageRoot, "dist", "launcher.js"),
  path.join(outDir, "bin", "vg-factory.js"),
);

await copyFile(
  path.join(packageRoot, "dist", "index.js"),
  path.join(outDir, "bin", "vg-factory-node.js"),
);

const optionalDependencies = Object.fromEntries(
  Object.keys(PLATFORMS).map((platform) => [`@vibedgames/factory-${platform}`, manifest.version]),
);

await cp(path.resolve(packageRoot, "../../games/README.md"), path.join(outDir, "samples.md"));

await cp(path.join(packageRoot, "agents"), path.join(outDir, "agents"), { recursive: true });

await writeFile(
  path.join(outDir, "package.json"),
  `${JSON.stringify(
    {
      bin: { "vg-factory": "bin/vg-factory.js" },
      dependencies,
      description: "Vibedgames factory — an autonomous agent that builds and runs browser games",
      engines: { node: ">=20.11" },
      files: ["bin", "agents", "samples.md"],
      name: manifest.name,
      optionalDependencies,
      publishConfig: { access: "public" },
      repository: {
        directory: "apps/factory",
        type: "git",
        url: "git+https://github.com/kyh/vibedgames.git",
      },
      type: "module",
      version: manifest.version,
    },
    null,
    2,
  )}\n`,
);

console.log(`Staged ${manifest.name}@${manifest.version} in ${outDir}`);
