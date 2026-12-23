import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { z } from "zod";

import { invokedFrom } from "./env.ts";

const PLUGIN_DIR = path.resolve(import.meta.dirname, "..");
const SKILLS_DIR = path.resolve(PLUGIN_DIR, "../../skills");
const PLUGIN_FILES = ["plugin.json", "mcp.json", "assets"];
const startDir = invokedFrom();

const manifest = z
  .object({ name: z.string(), version: z.string() })
  .parse(JSON.parse(readFileSync(path.join(PLUGIN_DIR, "plugin.json"), "utf-8")));

const out = path.resolve(startDir, process.argv[2] ?? `${manifest.name}-${manifest.version}.zip`);

const bundle = mkdtempSync(path.join(tmpdir(), "vg-openai-plugin-"));

try {
  for (const file of PLUGIN_FILES) {
    cpSync(path.join(PLUGIN_DIR, file), path.join(bundle, file), { recursive: true });
  }

  const skills = readdirSync(SKILLS_DIR, { withFileTypes: true }).filter((entry) =>
    entry.isDirectory(),
  );

  for (const skill of skills) {
    cpSync(path.join(SKILLS_DIR, skill.name), path.join(bundle, "skills", skill.name), {
      errorOnExist: true,
      force: false,
      recursive: true,
    });
  }

  rmSync(out, { force: true });
  const zip = spawnSync("zip", ["-qr", "-X", out, "."], { cwd: bundle, stdio: "inherit" });

  if (zip.status !== 0) {
    throw new Error(`zip exited with ${zip.status ?? zip.signal ?? "an error"}`);
  }

  console.log(
    `✓ ${path.relative(startDir, out)} — ${skills.length} skills, version ${manifest.version}`,
  );
} finally {
  rmSync(bundle, { force: true, recursive: true });
}
