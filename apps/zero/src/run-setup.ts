import { existsSync, writeFileSync } from "node:fs";

import type { RoleName } from "./agents.ts";
import { inSandbox } from "./env.ts";
import type { Reporter } from "./reporter.ts";
import type { RunResult, Runner } from "./runner.ts";
import { commandFor, findRepoRoot } from "./config.ts";
import { prepareInspiration } from "./inspiration.ts";
import { preflight } from "./preflight.ts";
import { prepareSkills } from "./skills.ts";
import {
  acquireLock,
  approvalPending,
  blackboard,
  clearStop,
  hasExistingProject,
  initWorkspace,
  releaseLock,
  saveState,
  stopRequested,
} from "./state.ts";
import type { AgentState, Blackboard } from "./state.ts";

/** Handles the caller (TUI keys, signal handlers) uses to steer a running loop. */
export interface RunControls {
  /** Finish the current step, then halt. Idempotent. */
  gracefulStop: () => void;
  /** Abort the in-flight subagent and exit the process (code 130). */
  forceQuit: () => void;
  /** Finish the current step, then hold until resume(). */
  pause: () => void;
  resume: () => void;
  /** Skip the current checkpoint countdown and continue immediately. */
  continueNow: () => void;
  /** Stop at the next release point (a ship, or a build ready to ship). */
  stopAtRelease: () => void;
}

export interface AgentOptions {
  slug: string;
  idea: string;
  workspace: string;
  /** Which coding-agent CLI runs the subagents. */
  runner: Runner;
  model: string;
  /**
   * Roles routed to the codex CLI even when the main runner is claude — e.g.
   * engineer turns with fully-specced build tasks are bulk work a cheaper
   * runner handles fine, while director/designer/qa judgment stays on claude.
   */
  codexRoles: RoleName[];
  /** Model for codex-routed roles (ignored when codexRoles is empty). */
  codexModel: string;
  maxTurns: number;
  /** Kill a subagent that emits no output for this long (ms; 0 disables). */
  idleTimeoutMs: number;
  /** Absolute ceiling on a single subagent session (ms; 0 disables). */
  maxSessionMs: number;
  /** How many threads the orchestrator runs at once. The fixed loop runs one agent at a time. */
  maxThreads: number;
  /** Whether the orchestrator runs the game, in place of the fixed loop. */
  orchestrated: boolean;
  /** 0 = run forever (until stopped). */
  maxCycles: number;
  /** ms to pause between subagent runs. */
  interval: number;
  /** Skip the ship phase (no prod deploys — useful while testing the loop). */
  noShip: boolean;
  /** Deploy automatically without per-release human approval. */
  autoDeploy: boolean;
  /** How long an agent checkpoint waits for the operator before continuing
   * (ms; 0 = consume checkpoints without waiting). */
  checkpointWaitMs: number;
  /** Pass --dangerously-skip-permissions so tools run unattended. */
  skipPermissions: boolean;
  /** Optional operator brief written to .vgzero/context.md for the subagents. */
  context?: string;
  /** Optional reference directory the subagents are granted read access to. */
  contextDir?: string;
  /** Whether the operator chose `slug`. If not, the creative director names a new game. */
  named: boolean;
  /** A Steam wishlist link, given in place of an idea. One game from it inspires this one. */
  wishlist: string | null;
  /** The operator switched away from the wishlist saved with the game, even with no idea given. */
  dropWishlist?: boolean;
  /** Called when there is nothing to build from, with what went wrong. */
  onNothingToBuild?: (problem: string) => void;
  /** Called when the game got its name, which can move its folder. */
  onNamed?: (slug: string, workspace: string) => void;
  /** Receives stop handles once the loop owns the workspace lock. */
  registerControls?: (controls: RunControls) => void;
  /** Runs right before a force-quit exits, e.g. to restore the terminal. */
  beforeForceExit?: () => void;
}

/** `s` on one line, cut to `n` characters. */
export const truncate = (s: string, n = 240) => {
  const flat = (s ?? "").replaceAll(/\s+/gu, " ").trim();

  return flat.length > n ? `${flat.slice(0, n)}…` : flat;
};

const seedState: (opts: AgentOptions, existingProject: boolean, now: string) => AgentState = (
  opts,
  existingProject,
  now,
) => ({
  built: false,
  contextDir: opts.contextDir ?? null,
  createdAt: now,
  cycle: 0,
  deployUrl: null,
  existingProject,
  idea: opts.idea,
  inspiration: null,
  iteration: 0,
  lastApproval: null,
  lastPlaytestHead: null,
  mode: opts.orchestrated ? "orchestrator" : "loop",
  model: opts.model,
  named: opts.named,
  phase: "concept",
  phaseFailures: 0,
  runner: opts.runner,
  shipped: false,
  slug: opts.slug,
  totalCostUsd: 0,
  totalTokens: 0,
  updatedAt: now,
  wishlist: opts.wishlist,
});

const reconcileSeed = (opts: AgentOptions, state: AgentState, reporter: Reporter) => {
  if (opts.wishlist !== null && state.phase !== "concept") {
    reporter.warn("This game already has its concept, so the wishlist is not used.");

    return;
  }

  if (opts.wishlist !== null && opts.wishlist !== state.wishlist) {
    state.idea = "";
    state.wishlist = opts.wishlist;
    state.inspiration = null;
  }

  if (opts.idea !== "") {
    state.idea = opts.idea;
  }

  if ((opts.idea !== "" || opts.dropWishlist === true) && state.phase === "concept") {
    state.wishlist = null;
    state.inspiration = null;
  }
};

const reconcileState = (
  bb: Blackboard,
  opts: AgentOptions,
  state: AgentState,
  reporter: Reporter,
) => {
  if (opts.named && state.slug !== opts.slug) {
    reporter.warn(
      `Workspace already belongs to "${state.slug}"; ignoring the "${opts.slug}" slug for this run.`,
    );
  }

  reconcileSeed(opts, state, reporter);
  state.model = opts.model;
  state.runner = opts.runner;
  state.mode = opts.orchestrated ? "orchestrator" : state.mode;
  state.existingProject &&= hasExistingProject(opts.workspace);
  state.built ||= state.shipped;

  if (opts.context !== undefined) {
    writeFileSync(bb.context, `${opts.context.trim()}\n`);
    state.contextDir = opts.contextDir ?? null;
  }

  saveState(bb, state);
};

export const announceRun = (
  bb: Blackboard,
  opts: AgentOptions,
  state: AgentState,
  repoRoot: string | null,
  reporter: Reporter,
) => {
  reporter.start({
    autoDeploy: opts.autoDeploy,
    contextDir: state.contextDir,
    existingProject: state.existingProject,
    guarded: !opts.skipPermissions,
    hasContext: existsSync(bb.context),
    idea: state.idea,
    maxCycles: opts.maxCycles,
    model: state.model,
    named: state.named,
    noShip: opts.noShip,
    orchestrated: state.mode === "orchestrator",
    repoRoot,
    runner: opts.runner,
    slug: state.slug,
    workspace: opts.workspace,
  });

  if (!opts.skipPermissions) {
    return;
  }

  let deployNote = "Deploys are gated on approval — nothing goes live without you.";

  if (opts.noShip) {
    deployNote = "Deploys are disabled.";
  } else if (opts.autoDeploy) {
    deployNote = "Deploys to production run AUTOMATICALLY.";
  }

  reporter.warn(
    `Running with --dangerously-skip-permissions: agents run shell/file tools and \`vg generate\` (which costs money) WITHOUT asking. ${deployNote}`,
  );

  if (process.getuid?.() === 0 && !inSandbox()) {
    reporter.info("Detected root: setting IS_SANDBOX=1 for agents so skip-permissions is allowed.");
  }
};

/** Adds what a session used to the game's totals. */
export const addSpend = (state: AgentState, { costUsd = 0, tokens = 0 }: RunResult) => {
  state.totalCostUsd += costUsd;
  state.totalTokens += tokens;
};

/** Records that the game went live, for the first time or again. */
export const recordShip = (state: AgentState) => {
  if (state.shipped) {
    state.iteration += 1;
  } else {
    state.shipped = true;
    state.deployUrl = `https://${state.slug}.vibedgames.com`;
  }
};

const hasSeed = (bb: Blackboard, state: AgentState) =>
  state.idea !== "" ||
  state.existingProject ||
  existsSync(bb.context) ||
  state.inspiration !== null;

const findSkills = async (workspace: string, repoRoot: string | null, reporter: Reporter) => {
  reporter.info("Getting the latest Vibedgames skills…");

  const { dir, problem } = await prepareSkills({ repoRoot, workspace });

  if (problem !== null) {
    reporter.warn(
      `Could not update the Vibedgames skills: ${truncate(problem, 300)} ${dir === null ? "Agents will read them online instead." : "Using the ones already installed."}`,
    );
  }

  return dir;
};

/**
 * Takes a game's lock and loads or creates its state. Null when it can't run: another process has
 * it, or a command line tool it needs is missing. `close` gives the lock back.
 */
export const openGame = (opts: AgentOptions, reporter: Reporter) => {
  const bb = blackboard(opts.workspace);
  const isFresh = !existsSync(bb.state);
  const existingProject = isFresh && hasExistingProject(opts.workspace);
  const owner = acquireLock(bb);

  if (owner !== null) {
    const who = owner > 0 ? `pid ${owner}` : "another process";

    reporter.error(
      `An agent is already running for "${opts.slug}" (${who}). Stop it first with \`${commandFor("stop", opts.slug, bb.root)}\`, or wait for it to finish.`,
    );

    return null;
  }

  const onExit = () => {
    releaseLock(bb);
  };

  const close = () => {
    process.off("exit", onExit);
    releaseLock(bb);
  };

  process.on("exit", onExit);
  clearStop(bb);

  const state = initWorkspace(bb, seedState(opts, existingProject, new Date().toISOString()));

  reconcileState(bb, opts, state, reporter);

  const ready =
    preflight(opts.runner, reporter) &&
    (opts.runner !== "claude" || opts.codexRoles.length === 0 || preflight("codex", reporter));

  if (!ready) {
    close();

    return null;
  }

  return { bb, close, repoRoot: findRepoRoot(), state };
};

/**
 * Gets what the agents need before the first one runs: the wishlist game's media and the skills.
 * `ok` is false when there is nothing to build from. Aborting `media`, or a stop, cuts it short.
 */
export const prepareGame = async ({
  bb,
  media,
  onNothingToBuild,
  repoRoot,
  reporter,
  state,
}: {
  bb: Blackboard;
  media: AbortController;
  onNothingToBuild: AgentOptions["onNothingToBuild"];
  repoRoot: string | null;
  reporter: Reporter;
  state: AgentState;
}) => {
  const { signal } = media;

  const refuse = (problem: string) => {
    reporter.error(problem);
    onNothingToBuild?.(problem);

    return { ok: false, skillsDir: null };
  };

  const stopWatch = setInterval(() => {
    if (stopRequested(bb)) {
      media.abort();
    }
  }, 250);

  try {
    const problem = await prepareInspiration({ bb, reporter, state }, { signal });

    reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));

    if (problem !== null && state.phase !== "concept") {
      reporter.warn(problem);
    } else if (problem !== null) {
      return refuse(problem);
    } else if (!signal.aborted && !hasSeed(bb, state)) {
      return refuse("Nothing to build from. Describe the game, or paste a Steam wishlist link.");
    }

    return {
      ok: true,
      skillsDir: signal.aborted ? null : await findSkills(bb.root, repoRoot, reporter),
    };
  } finally {
    clearInterval(stopWatch);
  }
};
