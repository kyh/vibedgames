import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { z } from "zod";

const ROOT = path.resolve(import.meta.dirname, "..");
const PLUGINS = path.join(ROOT, "plugins");
const MANIFEST_PLUGIN = "vibedgames";

const manifest = z
  .object({ version: z.string() })
  .parse(JSON.parse(readFileSync(path.join(PLUGINS, MANIFEST_PLUGIN, "plugin.json"), "utf-8")));

const out = path.resolve(process.argv[2] ?? `vibedgames-${manifest.version}.zip`);
const stage = mkdtempSync(path.join(tmpdir(), "vg-openai-plugin-"));
const bundle = path.join(stage, MANIFEST_PLUGIN);

try {
  cpSync(path.join(PLUGINS, MANIFEST_PLUGIN), bundle, { recursive: true });

  for (const plugin of readdirSync(PLUGINS, { withFileTypes: true })) {
    const skills = path.join(PLUGINS, plugin.name, "skills");

    if (!plugin.isDirectory() || plugin.name === MANIFEST_PLUGIN || !existsSync(skills)) {
      continue;
    }

    for (const skill of readdirSync(skills)) {
      cpSync(path.join(skills, skill), path.join(bundle, "skills", skill), {
        errorOnExist: true,
        force: false,
        recursive: true,
      });
    }
  }

  rmSync(out, { force: true });
  const zip = spawnSync("zip", ["-qr", "-X", out, "."], { cwd: bundle, stdio: "inherit" });

  if (zip.status !== 0) {
    throw new Error(`zip exited with ${zip.status ?? zip.signal ?? "an error"}`);
  }

  const count = readdirSync(path.join(bundle, "skills")).length;
  console.log(
    `✓ ${path.relative(process.cwd(), out)} — ${count} skills, version ${manifest.version}`,
  );
} finally {
  rmSync(stage, { force: true, recursive: true });
}
