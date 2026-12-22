import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { codexHomeOverride, inheritedEnv, searchPath } from "./env.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..", "..");

const CLI_ENTRY = path.join(REPO_ROOT, "apps", "cli", "dist", "index.js");

const SHIM = path.join(import.meta.dirname, "vg-shim.ts");

/** Builds the CLI once if `dist/` is missing, since `vg asset`, `vg new` and the rest run for real. */
export const ensureCli = () => {
  if (!existsSync(CLI_ENTRY)) {
    execFileSync("pnpm", ["-F", "vibedgames", "build"], { cwd: REPO_ROOT, stdio: "inherit" });
  }
};

const which = (command: string) => execFileSync("which", [command], { encoding: "utf-8" }).trim();

const writeExecutable = (file: string, body: string) => {
  writeFileSync(file, body);
  chmodSync(file, 0o755);
};

/**
 * A fresh project directory for one run, plus a `bin/` that puts the `vg`
 * shim ahead of the real one: `vg`, `vibedgames` and `npx vibedgames …` all
 * reach it, every other `npx` call goes to the real npx. Codex gets a
 * `CODEX_HOME` of its own holding only a link to your login, so your skills,
 * plugins and config stay out of the run, as for a new user. An empty
 * `ZDOTDIR` keeps a login shell (`zsh -lc`, as Codex runs commands) from
 * re-reading your rc files and putting the real `vg` back ahead of the shim,
 * and `apiUrl` (the mock) catches any `vg` that still slips past it. The shim's
 * `vg` reads an empty config directory, so your saved login stays out too.
 */
export const createWorkspace = (label: string, apiUrl: string) => {
  const root = mkdtempSync(path.join(tmpdir(), `vg-eval-${label}-`));
  const project = path.join(root, "project");
  const bin = path.join(root, "bin");
  const log = path.join(project, ".vg-eval", "vg-calls.jsonl");

  const codexHome = path.join(root, "codex-home");
  const zdotdir = path.join(root, "zdotdir");
  const vgConfig = path.join(root, "vg-config");

  const codexAuth = path.join(codexHomeOverride() ?? path.join(homedir(), ".codex"), "auth.json");

  mkdirSync(path.dirname(log), { recursive: true });
  mkdirSync(bin);
  mkdirSync(codexHome);
  mkdirSync(zdotdir);
  mkdirSync(vgConfig);

  if (existsSync(codexAuth)) {
    symlinkSync(codexAuth, path.join(codexHome, "auth.json"));
  }

  writeFileSync(log, "");

  const shim = `#!/bin/sh\nexec "${process.execPath}" "${SHIM}" "$@"\n`;
  writeExecutable(path.join(bin, "vg"), shim);
  writeExecutable(path.join(bin, "vibedgames"), shim);

  writeExecutable(
    path.join(bin, "npx"),
    [
      "#!/bin/sh",
      'for arg in "$@"; do',
      '  case "$arg" in',
      "    -*) ;;",
      `    vibedgames|vibedgames@*) found=1; break ;;`,
      "    *) break ;;",
      "  esac",
      "done",
      'if [ -n "$found" ]; then',
      '  while [ "$#" -gt 0 ]; do case "$1" in vibedgames|vibedgames@*) shift; break ;; *) shift ;; esac; done',
      `  exec "${path.join(bin, "vg")}" "$@"`,
      "fi",
      `exec "${which("npx")}" "$@"`,
      "",
    ].join("\n"),
  );

  const env = {
    ...inheritedEnv(),
    CODEX_HOME: codexHome,
    PATH: `${bin}:${searchPath()}`,
    VG_EVAL_CLI: CLI_ENTRY,
    VG_EVAL_CONFIG: vgConfig,
    VG_EVAL_LOG: log,
    VG_SKILLS_SOURCE: path.join(REPO_ROOT, "skills"),
    VG_API_URL: apiUrl,
    VG_TOKEN: "",
    ZDOTDIR: zdotdir,
  };

  return {
    env,
    project,
    root,
    installSkills: () => {
      const result = spawnSync(
        path.join(bin, "vg"),
        ["init", "--skills", "--agent", "claude-code,codex"],
        {
          cwd: project,
          encoding: "utf-8",
          env,
        },
      );

      if (result.status !== 0) {
        throw new Error(`vg init --skills failed: ${result.stderr}`);
      }

      writeFileSync(log, "");
    },
    vgCalls: () =>
      readFileSync(log, "utf-8")
        .split("\n")
        .filter((line) => line !== "")
        .map((line) => {
          const parsed: unknown = JSON.parse(line);

          return Array.isArray(parsed) ? parsed.map(String) : [];
        }),
  };
};

export type Workspace = ReturnType<typeof createWorkspace>;
