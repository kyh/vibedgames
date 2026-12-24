import { spawnSync } from "node:child_process";
import { claudeBin, codexBin } from "./env.ts";
import type { Reporter } from "./reporter.ts";
import type { Runner } from "./runner.ts";

const onPath = (bin: string) => {
  try {
    return spawnSync(bin, ["--version"], { stdio: "ignore", timeout: 15_000 }).error === undefined;
  } catch {
    return false;
  }
};

/**
 * Is the vg CLI present AND logged in (saved login or VG_TOKEN)? Probed at
 * each ship phase: an unauthenticated deploy would just burn a shipper turn on
 * a failing `vg deploy`, so the orchestrator skips shipping instead — the
 * operator can `vg login` mid-run and the next release point deploys.
 */
export const vgAuthenticated = () => {
  try {
    const res = spawnSync("vg", ["whoami"], { stdio: "ignore", timeout: 30_000 });

    return res.error === undefined && res.status === 0;
  } catch {
    return false;
  }
};

export const preflight = (runner: Runner, reporter: Reporter) => {
  if (runner === "claude" && !onPath(claudeBin())) {
    reporter.error(
      `\`${claudeBin()}\` not found — the factory drives headless Claude Code sessions. Install it (npm install -g @anthropic-ai/claude-code) and log in, or point CLAUDE_BIN at the binary.`,
    );

    return false;
  }

  if (runner === "codex" && !onPath(codexBin())) {
    reporter.error(
      `\`${codexBin()}\` not found — the factory drives headless Codex sessions. Install it (npm install -g @openai/codex) and run codex login, or point CODEX_BIN at the binary. To run on Claude Code instead, pass --model anthropic/claude-opus-5.6.`,
    );

    return false;
  }

  if (onPath("vg")) {
    return true;
  }

  reporter.error(
    "Install the vg CLI with npm install -g vibedgames or run pnpm dogfood in the repo.",
  );

  return false;
};
