import { existsSync, writeFileSync } from "node:fs";

import type { Effort } from "./codex-effort.ts";
import type { RoleName } from "./agents.ts";
import { inSandbox } from "./env.ts";
import type { Reporter } from "./reporter.ts";
import type { RunResult, Runner } from "./runner.ts";
import { commandFor, findRepoRoot } from "./config.ts";
import { prepareInspiration } from "./inspiration.ts";
import { conceptDraws } from "./orchestrator/draws.ts";
import { onPath, preflight, vgAuthenticated } from "./preflight.ts";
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

/** Handles the caller (TUI keys, signal handlers) uses to steer a running game. */
export interface RunControls {
  /** Let the agents finish their turns, then halt. Idempotent. */
  gracefulStop: () => void;
  /** Abort the agents and exit the process (code 130). */
  forceQuit: () => void;
  /** Start no more turns until resume(). */
  pause: () => void;
  resume: () => void;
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
  /** How hard agents on codex think, if the model and the user's plan have that level. */
  effort: Effort;
  maxTurns: number;
  /** Kill a subagent that emits no output for this long (ms; 0 disables). */
  idleTimeoutMs: number;
  /** Absolute ceiling on a single subagent session (ms; 0 disables). */
  maxSessionMs: number;
  /** How many agents work at once, besides the orchestrator. */
  maxThreads: number;
  /** 0 = run forever (until stopped). */
  maxCycles: number;
  /** Skip the ship phase (no prod deploys — useful while testing the loop). */
  noShip: boolean;
  /** Deploy automatically without per-release human approval. */
  autoDeploy: boolean;
  /** Pass --dangerously-skip-permissions so tools run unattended. */
  skipPermissions: boolean;
  /** Optional operator brief written to .vgzero/context.md for the subagents. */
  context?: string;
  /** Optional reference directory the subagents are granted read access to. */
  contextDir?: string;
  /** Whether the operator chose `slug`. If not, the designer names a new game. */
  named: boolean;
  /** A Steam wishlist link, given in place of an idea. One game from it inspires this one. */
  wishlist: string | null;
  /** The operator switched away from the wishlist saved with the game, even with no idea given. */
  dropWishlist?: boolean;
  /** Called when there is nothing to build from, with what went wrong. */
  onNothingToBuild?: (problem: string) => void;
  /** Called when the game got its name, which can move its folder. */
  onNamed?: (slug: string, workspace: string) => void;
  /** Receives stop handles once the run owns the workspace lock. */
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
  contextDir: opts.contextDir ?? null,
  createdAt: now,
  cycle: 0,
  deployUrl: null,
  draws: existingProject ? "" : conceptDraws(),
  existingProject,
  idea: opts.idea,
  inspiration: null,
  iteration: 0,
  lastApproval: null,
  model: opts.model,
  named: opts.named,
  phase: "concept",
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
  state.existingProject &&= hasExistingProject(opts.workspace);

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
export const addSpend = (
  state: AgentState,
  { costUsd = 0, tokens = 0 }: Pick<RunResult, "costUsd" | "tokens">,
) => {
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

const NO_VG =
  "Zero needs the vg CLI and could not install it. Run npm install -g vibedgames, or node scripts/dogfood.ts in the repo.";

const findSkills = async (workspace: string, repoRoot: string | null, reporter: Reporter) => {
  reporter.info("Getting the latest Vibedgames skills…");

  const { dir, problem } = await prepareSkills({ repoRoot, workspace });

  if (!onPath("vg")) {
    return { dir: "", refusal: NO_VG };
  }

  if (dir === null) {
    return {
      dir: "",
      refusal: `Zero needs the Vibedgames skills and could not install them: ${truncate(problem ?? "", 300)}`,
    };
  }

  if (problem !== null) {
    reporter.warn(
      `The Vibedgames skills are not up to date, so Zero uses the ones it has: ${truncate(problem, 300)}`,
    );
  }

  if (!vgAuthenticated()) {
    reporter.warn(
      "vg is signed out, so agents can't generate images, sound, music or 3D models with it. Run `vg login` to change that.",
    );
  }

  return { dir, refusal: null };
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

    return { ok: false, skillsDir: "" };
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

    if (signal.aborted) {
      return { ok: true, skillsDir: "" };
    }

    const { dir, refusal } = await findSkills(bb.root, repoRoot, reporter);

    return refusal === null ? { ok: true, skillsDir: dir } : refuse(refusal);
  } finally {
    clearInterval(stopWatch);
  }
};
