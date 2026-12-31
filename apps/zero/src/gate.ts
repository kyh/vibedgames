import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { path } from "./node-path.ts";

import { asJsonObject, isJsonString, parseJson } from "./json.ts";
import { bestEffort } from "./best-effort.ts";
import { inheritedEnv } from "./env.ts";

const STEP_TIMEOUT_MS = 5 * 60_000;
const OUTPUT_TAIL = 4000;

export interface GateResult {
  ok: boolean;
  /** True when the workspace has no scripts to run (nothing to enforce). */
  skipped: boolean;
  /** "typecheck ✓ build ✓" style note, or the failing step's output tail. */
  detail: string;
}

const readScriptNames: (workspace: string) => Set<string> = (workspace) => {
  let text: string;

  try {
    text = readFileSync(path.resolve(workspace, "package.json"), "utf-8");
  } catch {
    return new Set();
  }

  const pkg = asJsonObject(parseJson(text));
  const scripts = asJsonObject(pkg?.scripts);

  if (!scripts) {
    return new Set();
  }

  return new Set(Object.keys(scripts).filter((name) => isJsonString(scripts[name])));
};

interface TimeoutCell {
  handle?: ReturnType<typeof setTimeout>;
}

/** Runs a package manager command in `workspace` and answers with the end of its output. */
export const runPackageManager: (
  workspace: string,
  bin: string,
  args: string[],
) => Promise<{ ok: boolean; tail: string }> = async (workspace, bin, args) => {
  const { promise, resolve } = Promise.withResolvers<{ ok: boolean; tail: string }>();

  const child = spawn(bin, args, {
    cwd: workspace,
    env: { ...inheritedEnv(), CI: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let out = "";
  let done = false;
  const timeout: TimeoutCell = {};

  const finish = (ok: boolean) => {
    if (done) {
      return;
    }

    done = true;
    clearTimeout(timeout.handle);
    resolve({ ok, tail: out.slice(-OUTPUT_TAIL) });
  };

  timeout.handle = setTimeout(() => {
    bestEffort(() => {
      child.kill("SIGKILL");
    });
    out += `\n(timed out after ${STEP_TIMEOUT_MS / 60_000}m)`;
    finish(false);
  }, STEP_TIMEOUT_MS);
  timeout.handle.unref?.();
  child.stdout?.on("data", (d: Buffer) => {
    out = (out + d.toString()).slice(-OUTPUT_TAIL * 2);
  });
  child.stderr?.on("data", (d: Buffer) => {
    out = (out + d.toString()).slice(-OUTPUT_TAIL * 2);
  });
  child.on("error", () => {
    finish(false);
  });
  child.on("close", (code) => {
    finish(code === 0);
  });

  return await promise;
};

const runSteps: (
  workspace: string,
  steps: string[],
  passed: string[],
) => Promise<GateResult> = async (workspace, [step, ...rest], passed) => {
  if (step === undefined) {
    return { detail: passed.join(" · "), ok: true, skipped: false };
  }

  const res = await runPackageManager(workspace, "npm", ["run", step, "--silent"]);

  if (!res.ok) {
    return {
      detail: `\`npm run ${step}\` failed:\n${res.tail.trim() || "(no output)"}`,
      ok: false,
      skipped: false,
    };
  }

  return await runSteps(workspace, rest, [...passed, `${step} ✓`]);
};

/** Run the workspace's typecheck + build (whichever exist), in that order. */
export const runGate = async (workspace: string) => {
  if (!existsSync(path.resolve(workspace, "package.json"))) {
    return { detail: "no package.json yet", ok: true, skipped: true };
  }

  const scripts = readScriptNames(workspace);
  const steps = ["typecheck", "build"].filter((s) => scripts.has(s));

  if (steps.length === 0) {
    return { detail: "no typecheck/build scripts", ok: true, skipped: true };
  }

  return await runSteps(workspace, steps, []);
};
