import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

import { consola } from "consola";
import { z } from "zod";

import { normalizeFactory } from "@repo/asset-tools";

import { ASSETS_DIR } from "../../lib/package-root.ts";
import { pythonScript } from "./python.ts";

const ROOT = "rebuild-object";

/** Where the vendored img2threejs pipeline and its step manifest live. */
export const REBUILD_OBJECT_DIR = path.join(ASSETS_DIR, ROOT);

const manifestSchema = z.object({
  commit: z.string(),
  steps: z.array(z.object({ description: z.string(), name: z.string(), script: z.string() })),
  version: z.string(),
});

const HELP = new Set(["--help", "-h"]);

const STAGES = new Map([
  ["forge", "Pipeline"],
  ["materials", "Materials"],
  ["stage1_intake", "1. Intake"],
  ["stage2_spec", "2. Spec"],
  ["stage3_build", "3. Build"],
  ["stage4_review", "4. Review"],
  ["stage5_rig", "5. Rig"],
]);

const GENERATE_STEP = "generate-threejs-factory";

const KEEP_PROFILE = "--keep-action-profile";

const outFileSchema = z.string().optional();

const generatedFile = (args: string[]) => {
  const { out } = parseArgs({
    allowPositionals: true,
    args,
    options: { out: { type: "string" } },
    strict: false,
  }).values;

  return outFileSchema.parse(out)?.replace(/^~(?=\/|$)/u, homedir());
};

/** The vendored steps, parsed from `steps.json`. */
export const loadManifest = () =>
  manifestSchema.parse(
    JSON.parse(readFileSync(path.join(REBUILD_OBJECT_DIR, "steps.json"), "utf-8")),
  );

const usage = (manifest: z.infer<typeof manifestSchema>) => {
  const sections = Map.groupBy(manifest.steps, (step) => step.script.split("/").at(-2) ?? "forge");

  return [
    "Usage: vg asset rebuild-object <step> [args]",
    "",
    "Rebuild an object from a reference image as a procedural Three.js factory.",
    "Start with `next <spec.json>`: it names the current pass and the exact next step.",
    "Each step takes `--help`. Runs on the Python inside vg, or on uv's when uv is installed.",
    "",
    ...[...sections].flatMap(([stage, steps]) => [
      `${STAGES.get(stage) ?? stage}:`,
      ...steps.map((step) => `  ${step.name.padEnd(30)}${step.description}`),
      "",
    ]),
    `${GENERATE_STEP} strips the spec it copied into the factory, which players would`,
    `otherwise download. ${KEEP_PROFILE} keeps the colliders and fracture groups.`,
    "",
    `img2threejs ${manifest.version} (${manifest.commit}), Apache-2.0.`,
  ].join("\n");
};

export const run = async (argv: readonly string[]) => {
  const manifest = loadManifest();
  const [name = "", ...rest] = argv;

  if (name === "" || HELP.has(name)) {
    console.log(usage(manifest));
    process.exit(0);
  }

  const step = manifest.steps.find((entry) => entry.name === name);

  if (step === undefined) {
    consola.error(`Unknown rebuild-object step: ${name}\n\n${usage(manifest)}`);
    process.exit(2);
  }

  const script = pythonScript(path.join(ROOT, step.script));

  if (name !== GENERATE_STEP) {
    await script(rest);

    return;
  }

  const args = rest.filter((arg) => arg !== KEEP_PROFILE);
  await script(args);

  if (process.exitCode !== 0 || args.some((arg) => HELP.has(arg))) {
    return;
  }

  const out = generatedFile(args);

  if (out !== undefined) {
    writeFileSync(out, normalizeFactory(readFileSync(out, "utf-8"), rest.includes(KEEP_PROFILE)));
  }
};
