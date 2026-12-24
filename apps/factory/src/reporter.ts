import { commandFor } from "./config.ts";
import { log } from "./log.ts";

import type { AgentState } from "./state.ts";

/** A single observable thing a subagent did, decoded from stream-json. */
export type Activity =
  | { kind: "init"; model?: string; tools?: number }
  | { kind: "text"; text: string }
  | { kind: "tool"; name: string; detail?: string };

/** Display-ready facts about the turn that is starting. */
export interface TurnInfo {
  emoji: string;
  role: string;
  phase: string;
  /** 1-based display cycle. */
  cycle: number;
  /** 1-based display iteration, or null before the first ship. */
  iteration: number | null;
}

export interface TurnResult {
  ok: boolean;
  costUsd?: number;
  numTurns?: number;
  error?: string;
}

/** Static facts about this run, shown once (console) or persistently (TUI). */
export interface RunSetup {
  slug: string;
  /** False while `slug` is provisional. */
  named: boolean;
  idea: string;
  model: string;
  /** Which coding-agent CLI runs the subagents ("claude" | "codex"). */
  runner: string;
  workspace: string;
  /** Vibedgames monorepo root in dev mode; null running installed. */
  repoRoot: string | null;
  existingProject: boolean;
  hasContext: boolean;
  contextDir: string | null;
  guarded: boolean;
  noShip: boolean;
  autoDeploy: boolean;
  maxCycles: number;
}

/** Final tallies for a run that just stopped. */
export interface RunSummary {
  slug: string;
  workspace: string;
  cycles: number;
  iterations: number;
  deployUrl: string | null;
  totalCostUsd: number;
  totalTokens: number;
}

/**
 * Where the orchestrator narrates a run. Two implementations: plain streamed
 * logs (non-TTY / --no-tui) and the live TUI dashboard (see tui/).
 */
export interface Reporter {
  start: (setup: RunSetup) => void;
  turnStart: (turn: TurnInfo) => void;
  activity: (activity: Activity) => void;
  turnEnd: (result: TurnResult) => void;
  info: (msg: string) => void;
  warn: (msg: string) => void;
  error: (msg: string) => void;
  /** Refresh the header/status view. The console reporter has none. */
  stateChanged?: (state: AgentState, approvalPending: boolean) => void;
  /** The agent flagged a good stopping point; auto-continues after waitMs. */
  checkpointStarted: (message: string, waitMs: number) => void;
  /** The checkpoint resolved (operator responded, or the countdown ran out). */
  checkpointEnded: () => void;
  /** The loop finished (stopped, budget spent, or failed to start). */
  runEnded: (summary: RunSummary) => void;
}

/** What a game has used so far: dollars from Claude Code, tokens from Codex. */
export const spendNote = ({
  totalCostUsd,
  totalTokens,
}: Pick<AgentState, "totalCostUsd" | "totalTokens">) => {
  const dollars = `~$${totalCostUsd.toFixed(2)}`;

  if (totalTokens === 0) {
    return dollars;
  }

  const tokens = `${(totalTokens / 1_000_000).toFixed(2)}M tokens`;

  return totalCostUsd === 0 ? tokens : `${dollars} + ${tokens}`;
};

const costNote = (c?: number) => (c === undefined ? "" : ` ($${c.toFixed(2)})`);

const addressOf = (setup: RunSetup) =>
  setup.named ? `${setup.slug}.vibedgames.com` : "the name the creative director picks";

const deployNote = (setup: RunSetup) => {
  if (setup.noShip) {
    return `Deploy:    disabled (--skip-ship)`;
  }

  if (setup.autoDeploy) {
    return `Deploy:    AUTOMATIC → ${addressOf(setup)}`;
  }

  return `Deploy:    on approval only — \`${commandFor("approve", setup.slug, setup.workspace)}\` → ${addressOf(setup)}`;
};

const banner = (setup: RunSetup) => {
  log.box(
    [
      `🎮 Vibedgames factory — autonomous game agent`,
      ``,
      `Game:      ${setup.slug}${setup.named ? "" : " (the creative director names it)"}`,
      `Idea:      ${setup.idea || "(from the project, context or Steam wishlist)"}`,
      `Model:     ${setup.model} (via ${setup.runner})`,
      `Game dir:  ${setup.workspace}`,
      setup.existingProject ? `Source:    building on existing files in the game dir` : null,
      setup.hasContext
        ? `Context:   provided${setup.contextDir !== null && setup.contextDir !== "" ? ` (+ reference dir: ${setup.contextDir})` : ""}`
        : null,
      setup.repoRoot !== null && setup.repoRoot !== "" ? `Repo:      ${setup.repoRoot}` : null,
      `Mode:      ${setup.guarded ? "guarded (will block on approvals!)" : "unattended (tools auto-approved)"}`,
      deployNote(setup),
      setup.maxCycles > 0
        ? `Stops at:  ${setup.maxCycles} cycles`
        : `Runs:      until you stop it (Ctrl-C or \`${commandFor("stop", setup.slug, setup.workspace)}\`)`,
    ]
      .filter(Boolean)
      .join("\n"),
  );
};

const checkpointBanner = (message: string, waitMs: number) => {
  log.box(
    [
      `⏸ CHECKPOINT — the agent thinks this is a good stopping point:`,
      ``,
      message,
      ``,
      `Auto-continuing in ${Math.round(waitMs / 1000)}s (Ctrl-C stops instead).`,
    ].join("\n"),
  );
};

const summaryBanner = (summary: RunSummary) => {
  log.box(
    [
      `Agent stopped for "${summary.slug}".`,
      `Cycles run: ${summary.cycles} · iterations: ${summary.iterations}`,
      summary.deployUrl !== null && summary.deployUrl !== ""
        ? `Live: ${summary.deployUrl}`
        : "Not yet shipped.",
      `Approx spend: ${spendNote(summary)}`,
      `Resume anytime: ${commandFor("start", summary.slug, summary.workspace)}`,
    ].join("\n"),
  );
};

/** Plain streamed logs — the original output, kept for non-TTY runs and --no-tui. */
export const createConsoleReporter: () => Reporter = () => {
  let current: TurnInfo | null = null;

  const turnStart = (turn: TurnInfo) => {
    current = turn;
    log.log("");
    log.start(
      `${turn.emoji} ${turn.role} — phase "${turn.phase}" · cycle ${turn.cycle}${
        turn.iteration === null ? "" : ` · iteration ${turn.iteration}`
      }`,
    );
  };

  const activity = (event: Activity) => {
    const tag = `  ${current?.role ?? "agent"} ·`;

    switch (event.kind) {
      case "init": {
        log.log(`${tag} session started (${event.model ?? "model"}, ${event.tools ?? 0} tools)`);

        return;
      }

      case "text": {
        for (const ln of event.text.split("\n")) {
          log.log(`${tag} ${ln}`);
        }

        return;
      }

      case "tool": {
        log.log(
          `${tag} ⚙ ${event.name}${event.detail !== undefined && event.detail !== "" ? `  (${event.detail})` : ""}`,
        );
        break;
      }

      default: {
        break;
      }
    }
  };

  const turnEnd = (result: TurnResult) => {
    const role = current?.role ?? "agent";
    current = null;

    if (result.ok) {
      log.success(`${role} done${costNote(result.costUsd)} · ${result.numTurns ?? "?"} turns`);
    } else {
      log.error(`${role} failed: ${result.error ?? "unknown error"}`);
    }
  };

  return {
    activity,
    checkpointEnded: () => {
      log.info("Continuing.");
    },
    checkpointStarted: checkpointBanner,
    error: (msg) => {
      log.error(msg);
    },
    info: (msg) => {
      log.info(msg);
    },
    runEnded: summaryBanner,
    start: banner,
    turnEnd,
    turnStart,
    warn: (msg) => {
      log.warn(msg);
    },
  };
};
