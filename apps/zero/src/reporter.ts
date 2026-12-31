import { commandFor } from "./config.ts";
import { log } from "./log.ts";

import type { Message } from "./orchestrator/store.ts";
import { createNews } from "./orchestrator/view.ts";
import type { ProjectView } from "./orchestrator/view.ts";
import type { AgentState } from "./state.ts";

/** A single observable thing an agent did, decoded from stream-json. */
export type Activity =
  | { kind: "init"; model?: string; tools?: number }
  | { kind: "text"; text: string }
  | { kind: "tool"; name: string; detail?: string };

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
  /** What a thread's agent just did, or the orchestrator for 0. */
  activity: (thread: number, activity: Activity) => void;
  info: (msg: string) => void;
  warn: (msg: string) => void;
  error: (msg: string) => void;
  /** Refresh the header/status view. The console reporter has none. */
  stateChanged?: (state: AgentState, approvalPending: boolean) => void;
  /** A message, a thread or the orchestrator's own state changed. */
  projectChanged: (project: ProjectView) => void;
  /** The run finished (stopped, budget spent, or failed to start). */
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
      `🎮 Vibedgames Zero — autonomous game agent`,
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

const printActivity = (who: string, event: Activity) => {
  const tag = `  ${who} ·`;

  switch (event.kind) {
    case "init": {
      log.log(
        `${tag} session started (${event.model ?? "model"}${event.tools === undefined ? "" : `, ${event.tools} tools`})`,
      );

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

const SPEAKERS = {
  system: "Notice",
  thread: "Agent",
  user: "You",
  zero: "Zero",
} satisfies Record<Message["author"], string>;

const TURNS = {
  again: "goes again",
  done: "is done",
  failed: "failed",
  started: "starts",
} as const;

/** Plain streamed logs — the original output, kept for non-TTY runs and --no-tui. */
export const createConsoleReporter: () => Reporter = () => {
  const news = createNews(0);

  return {
    activity: (thread, event) => {
      printActivity(thread === 0 ? "zero" : `t${thread}`, event);
    },
    error: (msg) => {
      log.error(msg);
    },
    info: (msg) => {
      log.info(msg);
    },
    projectChanged: (project) => {
      for (const item of news(project)) {
        if (item.kind === "message") {
          log.log("");
          log.log(`${SPEAKERS[item.message.author]}: ${item.message.body}`);
        } else {
          const { id, role, title } = item.thread;

          log.start(`t${id} ${role} ${TURNS[item.kind]} — ${title}`);
        }
      }
    },
    runEnded: summaryBanner,
    start: banner,
    warn: (msg) => {
      log.warn(msg);
    },
  };
};
