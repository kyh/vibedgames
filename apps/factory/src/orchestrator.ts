import { existsSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

import { path } from "./node-path.ts";
import { CATALOG } from "./agents.ts";
import type { Role, RoleName } from "./agents.ts";
import { commandFor, findRepoRoot } from "./config.ts";
import { runClaude } from "./claude.ts";
import { runCodex } from "./codex.ts";
import { runGate } from "./gate.ts";
import { commitPhase, diffSummary, headCommit, insideForeignRepo } from "./git.ts";
import { inspirationDir, prepareInspiration } from "./inspiration.ts";
import { nameGame, nameProblem } from "./game-name.ts";
import { notifyOperator } from "./notify.ts";
import { preflight, vgAuthenticated } from "./preflight.ts";
import { prepareSkills, skillsBrief, unreadSkills } from "./skills.ts";
import type { Reporter } from "./reporter.ts";
import type { RunResult, Runner } from "./runner.ts";
import { buildTask, roleForPhase, ROLES } from "./roles.ts";
import {
  acquireLock,
  appendJournal,
  approvalPending,
  approvalToken,
  blackboard,
  clearStop,
  consumeApproval,
  hasExistingProject,
  initWorkspace,
  passedReleasePoint,
  releaseLock,
  saveState,
  stopRequested,
  takeCheckpoint,
} from "./state.ts";
import type { AgentState, Blackboard, Phase } from "./state.ts";
import { repeatWhile } from "./repeat-while.ts";
import type { StudioSession } from "./studio.ts";
import { assignmentForTurn, readVerdict, verifyHandoff } from "./studio.ts";
import { appendSpan } from "./trace.ts";
import { claudeBin, codexBin, inSandbox } from "./env.ts";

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
  /** Optional operator brief written to .vgfactory/context.md for the subagents. */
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

const MAX_RETRIES = 5;

const advance = (state: AgentState) => {
  const transitions = {
    assets: "build",
    build: "playtest",
    concept: "spec",
    plan: "work",
    playtest: "ship",
    scaffold: "assets",
    ship: "plan",
    spec: "visual",
    visual: "scaffold",
    work: "playtest",
  } satisfies Record<Phase, Phase>;

  state.phase = transitions[state.phase];
};

const addSpend = (state: AgentState, { costUsd = 0, tokens = 0 }: RunResult) => {
  state.totalCostUsd += costUsd;
  state.totalTokens += tokens;
};

const recordShip = (state: AgentState) => {
  if (state.shipped) {
    state.iteration += 1;
  } else {
    state.shipped = true;
    state.deployUrl = `https://${state.slug}.vibedgames.com`;
  }
};

const minutesNowIn = (tz: string | undefined) => {
  const now = new Date();
  const utc = tz !== undefined && /^(?:utc|gmt|z)$/iu.test(tz.trim());

  return utc
    ? now.getUTCHours() * 60 + now.getUTCMinutes()
    : now.getHours() * 60 + now.getMinutes();
};

const RATE_LIMIT_RE =
  /(?:session|usage|rate)[ -]?limit|rate[ -]?limited|overloaded_error|\b429\b/iu;

const RATE_LIMIT_FALLBACK_MS = 15 * 60_000;
const RATE_LIMIT_SLACK_MS = 2 * 60_000;

const rateLimitDelayMs = (message: string) => {
  if (!RATE_LIMIT_RE.test(message)) {
    return null;
  }

  const m =
    /resets?\s+(?:at\s+)?(?<hour>\d{1,2})(?::(?<minute>\d{2}))?\s*(?<meridiem>am|pm)(?:\s*\((?<tz>[^)]+)\))?/iu.exec(
      message,
    );

  if (!m?.groups) {
    return RATE_LIMIT_FALLBACK_MS;
  }

  const { hour: rawHour, minute, meridiem, tz } = m.groups;
  let hour = Number(rawHour) % 12;

  if (meridiem?.toLowerCase() === "pm") {
    hour += 12;
  }

  const targetMin = hour * 60 + (minute !== undefined && minute !== "" ? Number(minute) : 0);
  const nowMin = minutesNowIn(tz);
  const delta = (targetMin - nowMin + 1440) % 1440;

  return delta * 60_000 + RATE_LIMIT_SLACK_MS;
};

const truncate = (s: string, n = 240) => {
  const flat = (s ?? "").replaceAll(/\s+/gu, " ").trim();

  return flat.length > n ? `${flat.slice(0, n)}…` : flat;
};

const costNote = (c?: number) => (c === undefined ? "" : ` ($${c.toFixed(2)})`);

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
  state.existingProject &&= hasExistingProject(opts.workspace);
  state.built ||= state.shipped;

  if (opts.context !== undefined) {
    writeFileSync(bb.context, `${opts.context.trim()}\n`);
    state.contextDir = opts.contextDir ?? null;
  }

  saveState(bb, state);
};

const announceRun = (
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

const hasSeed = (bb: Blackboard, state: AgentState) =>
  state.idea !== "" ||
  state.existingProject ||
  existsSync(bb.context) ||
  state.inspiration !== null;

const noteUnreadSkills = (
  bb: Blackboard,
  turn: { finished: boolean; resuming: string | undefined; role: RoleName; toolInputs: string[] },
  reporter: Reporter,
) => {
  const { finished, resuming, role, toolInputs } = turn;
  const unread = finished && resuming === undefined ? unreadSkills(role, toolInputs) : [];

  if (unread.length > 0) {
    const note = `${role} did not open its skills: ${unread.join(", ")}`;

    reporter.warn(note);
    appendJournal(bb, note);
  }

  return unread;
};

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

const qualityGate = async (
  bb: Blackboard,
  state: AgentState,
  role: RoleName,
  phase: Phase,
  startedAt: number,
  reporter: Reporter,
  pause: (ms: number) => Promise<boolean>,
) => {
  const failure = verifyHandoff(bb, role, startedAt);

  if (failure !== null) {
    return failure;
  }

  if (phase === "concept" && !state.named) {
    const problem = await nameProblem(bb, state, pause);

    if (problem !== null) {
      return problem;
    }
  }

  if (role === "creative") {
    reporter.info(`Reference board: ${bb.dir}/preview.html`);
  }

  const gated =
    phase === "scaffold" || phase === "build" || (phase === "work" && role === "engineer");

  if (!gated) {
    return null;
  }

  const gate = await runGate(bb.root);

  if (gate.ok) {
    if (!gate.skipped) {
      reporter.info(`Quality gate passed (${gate.detail}).`);
    }

    return null;
  }

  reporter.warn("Quality gate FAILED — retrying the phase.");

  return `quality gate failed — the session claimed success but the workspace doesn't verify. ${gate.detail}`;
};

interface TurnOutcome {
  phase: Phase;
  role: Role;
  res: RunResult;
  retry: StudioSession | undefined;
  failure: string | null;
}

/**
 * The agent's durable phase loop. Narrates through `reporter` and returns when
 * stopped (Ctrl-C, STOP sentinel, cycle budget) — true if it ran, false if it
 * couldn't start (lock held). Owns no terminal state: the caller decides what
 * start/stop look like on screen.
 */
export const runAgent = async (opts: AgentOptions, reporter: Reporter) => {
  const repoRoot = findRepoRoot();
  const bb = blackboard(opts.workspace);
  const now = new Date().toISOString();

  const isFresh = !existsSync(bb.state);
  const existingProject = isFresh && hasExistingProject(opts.workspace);

  const seed = seedState(opts, existingProject, now);
  const owner = acquireLock(bb);

  if (owner !== null) {
    const who = owner > 0 ? `pid ${owner}` : "another process";
    reporter.error(
      `An agent is already running for "${opts.slug}" (${who}). Stop it first with \`${commandFor("stop", opts.slug, bb.root)}\`, or wait for it to finish.`,
    );

    return false;
  }

  const onExit = () => {
    releaseLock(bb);
  };

  process.on("exit", onExit);

  clearStop(bb);

  const state = initWorkspace(bb, seed);
  reconcileState(bb, opts, state, reporter);

  if (
    !preflight(opts.runner, reporter) ||
    (opts.runner === "claude" && opts.codexRoles.length > 0 && !preflight("codex", reporter))
  ) {
    process.off("exit", onExit);
    releaseLock(bb);

    return false;
  }

  if (insideForeignRepo(opts.workspace)) {
    reporter.warn(
      "Workspace is inside an existing git repository — the factory will NOT create a nested repo or auto-commit phases; history belongs to the enclosing repo (commit/branch it yourself).",
    );
  }

  let blocked = false;
  let stopping = false;
  let paused = false;
  let checkpointSkip = false;
  let stopAtReleaseFlag = false;
  let retry: StudioSession | undefined;
  let skillsDir: string | null = null;
  let approvalNudgedHead: string | null | undefined;
  const abort = new AbortController();
  const mediaPull = new AbortController();

  const gracefulStop = () => {
    if (stopping) {
      return;
    }

    stopping = true;
    paused = false;
    mediaPull.abort();
    reporter.warn("Stop requested — finishing the current step.");
  };

  const forceQuit: () => void = () => {
    reporter.warn("Force quitting.");
    abort.abort();
    opts.beforeForceExit?.();
    process.exit(130);
  };

  const onSignal = () => {
    if (stopping) {
      forceQuit();
    } else {
      gracefulStop();
    }
  };

  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
  opts.registerControls?.({
    continueNow: () => {
      checkpointSkip = true;
    },
    forceQuit,
    gracefulStop,
    pause: () => {
      if (paused || stopping) {
        return;
      }

      paused = true;
      reporter.warn("Paused — the current step finishes, then the loop holds.");
    },
    resume: () => {
      if (!paused) {
        return;
      }

      paused = false;
      reporter.info("Resumed.");
    },
    stopAtRelease: () => {
      if (stopAtReleaseFlag) {
        return;
      }

      stopAtReleaseFlag = true;
      reporter.info("Will stop at the next release point (a ship, or a ship-ready build).");
    },
  });

  announceRun(bb, opts, state, repoRoot, reporter);
  reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));

  const refuseToStart = (problem: string) => {
    reporter.error(problem);
    opts.onNothingToBuild?.(problem);
    blocked = true;
    stopping = true;
  };

  const prepare = async () => {
    const { signal } = mediaPull;

    const stopWatch = setInterval(() => {
      if (stopRequested(bb)) {
        mediaPull.abort();
      }
    }, 250);

    try {
      const problem = await prepareInspiration({ bb, reporter, state }, { signal });

      reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));

      if (problem !== null && state.phase !== "concept") {
        reporter.warn(problem);
      } else if (problem !== null) {
        refuseToStart(problem);
      } else if (!signal.aborted && !hasSeed(bb, state)) {
        refuseToStart("Nothing to build from. Describe the game, or paste a Steam wishlist link.");
      }

      if (!stopping && !signal.aborted) {
        skillsDir = await findSkills(bb.root, repoRoot, reporter);
      }
    } finally {
      clearInterval(stopWatch);
    }
  };

  await prepare();

  const sleepUnlessStopping = async (ms: number) => {
    const step = 250;

    await repeatWhile(async (round) => {
      const waited = round * step;

      if (waited >= ms || stopping || stopRequested(bb)) {
        return false;
      }

      await sleep(Math.min(step, ms - waited));

      return true;
    });
  };

  const pause = async (ms: number) => {
    await sleepUnlessStopping(ms);

    return !stopping && !stopRequested(bb);
  };

  const maybeCheckpoint = async () => {
    const note = takeCheckpoint(bb);

    if (note === null || note === "" || stopping) {
      return;
    }

    appendJournal(bb, `checkpoint: ${truncate(note)}`);
    notifyOperator(`factory: checkpoint (${state.slug})`, truncate(note, 180));

    if (opts.checkpointWaitMs <= 0) {
      return;
    }

    checkpointSkip = false;
    reporter.checkpointStarted(note, opts.checkpointWaitMs);

    let waited = 0;

    await repeatWhile(async () => {
      if (waited >= opts.checkpointWaitMs || stopping || stopRequested(bb) || checkpointSkip) {
        return false;
      }

      await sleep(250);

      if (!paused) {
        waited += 250;
      }

      return true;
    });

    reporter.checkpointEnded();
  };

  const shipGate = async () => {
    if (state.phase !== "ship") {
      return "run";
    }

    if (opts.noShip) {
      reporter.info("--skip-ship set; skipping the ship phase.");
      advance(state);
      saveState(bb, state);
      reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));

      return "skip";
    }

    if (!state.built) {
      reporter.warn("Reached ship with no successful build recorded — not deploying yet.");
      appendJournal(bb, "ship: skipped — no successful build recorded.");
      advance(state);
      saveState(bb, state);
      reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));

      return "skip";
    }

    const verdict = readVerdict(bb);

    if (verdict?.release !== true && !approvalPending(bb, state.lastApproval)) {
      const reason = truncate(verdict?.reason ?? "it left no verdict", 300);

      reporter.warn(
        `The playtest did not clear this build for release: ${reason} The team works on it first. To publish it anyway, run \`${commandFor("approve", state.slug, bb.root)}\`.`,
      );
      appendJournal(bb, `ship: held — the playtest did not clear the build: ${reason}`);
      advance(state);
      saveState(bb, state);
      reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));

      return "skip";
    }

    if (!vgAuthenticated()) {
      reporter.warn(
        "`vg` is not logged in — skipping the deploy. Run `vg login` (or set VG_TOKEN) and the next release will ship.",
      );
      appendJournal(bb, "ship: skipped — vg CLI not authenticated (run `vg login`).");
      advance(state);
      saveState(bb, state);
      reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));

      return "skip";
    }

    if (!opts.autoDeploy && !approvalPending(bb, state.lastApproval)) {
      reporter.warn(
        `Build ready but NOT deployed — approval required. Run \`${commandFor("approve", state.slug, bb.root)}\` (or press A in the dashboard) to publish it.`,
      );
      appendJournal(bb, "ship: build ready, awaiting human approval (not deployed).");
      const buildHead = headCommit(bb.root);

      if (buildHead !== approvalNudgedHead) {
        approvalNudgedHead = buildHead;
        notifyOperator(
          "factory: approval needed",
          `${state.slug}: build ready to deploy — run \`${commandFor("approve", state.slug, bb.root)}\``,
        );
      }

      advance(state);
      saveState(bb, state);
      reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));

      if (stopAtReleaseFlag) {
        reporter.info("Release point reached (build ready) — stopping as requested.");

        return "stop";
      }

      await maybeCheckpoint();

      return "skip";
    }

    return "run";
  };

  const beforeTurn = async () => {
    await repeatWhile(async () => {
      if (!paused || stopping || stopRequested(bb)) {
        return false;
      }

      await sleep(250);

      return true;
    });

    if (stopRequested(bb)) {
      reporter.warn("STOP sentinel found in .vgfactory/ — halting.");

      return "stop";
    }

    if (
      state.phase !== "ship" &&
      passedReleasePoint(state) &&
      !opts.autoDeploy &&
      !opts.noShip &&
      approvalPending(bb, state.lastApproval) &&
      vgAuthenticated()
    ) {
      reporter.info("Approval received — shipping the current build before continuing.");
      state.phase = "ship";
      state.phaseFailures = 0;
      saveState(bb, state);
      reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));
    }

    const approvedShipPending =
      state.phase === "ship" &&
      !opts.autoDeploy &&
      !opts.noShip &&
      approvalPending(bb, state.lastApproval);

    if (opts.maxCycles > 0 && state.cycle >= opts.maxCycles && !approvedShipPending) {
      reporter.info(`Reached --max-cycles=${opts.maxCycles}. Stopping.`);

      return "stop";
    }

    return await shipGate();
  };

  const runTurn: () => Promise<TurnOutcome> = async () => {
    const { phase } = state;
    const role = ROLES[roleForPhase(phase, bb)];
    const task = buildTask(phase, state, bb);

    reporter.turnStart({
      cycle: state.cycle + 1,
      emoji: role.emoji,
      iteration: state.shipped ? state.iteration + 1 : null,
      phase,
      role: role.name,
    });

    const turnStartedAt = Date.now();
    const useCodex = opts.runner === "codex" || opts.codexRoles.includes(role.name);
    const exec = useCodex ? runCodex : runClaude;

    const assignment = assignmentForTurn(
      phase,
      role.name,
      turnStartedAt,
      useCodex ? undefined : retry,
    );

    const resuming = assignment.sessionId;

    const prompt =
      resuming !== undefined && resuming !== ""
        ? `Your previous session on this assignment was interrupted before it reported success. First check what you already completed (git status/diff, the files and journal entries you touched), then finish ONLY the remaining work — do not redo what's done.\n\nThe assignment again, for reference:\n\n${task}`
        : task;

    const toolInputs: string[] = [];

    const res = await exec({
      addDirs: [repoRoot, path.dirname(CATALOG), state.contextDir, inspirationDir(state)].filter(
        (d): d is string => Boolean(d),
      ),
      bin: useCodex ? codexBin() : claudeBin(),
      cwd: bb.root,
      idleTimeoutMs: opts.idleTimeoutMs,
      maxSessionMs: opts.maxSessionMs,
      maxTurns: opts.maxTurns,
      model: useCodex && opts.runner !== "codex" ? opts.codexModel : state.model,
      onActivity: (activity) => {
        reporter.activity(activity);
      },
      onToolInput: (input) => {
        toolInputs.push(input);
      },
      prompt,
      resumeSessionId: resuming,
      signal: abort.signal,
      skipPermissions: opts.skipPermissions,
      systemPrompt: `${role.system}\n\n${skillsBrief(role.name, skillsDir)}`,
    });

    state.cycle += 1;
    addSpend(state, res);

    const finished = res.ok && skillsDir !== null;

    const unread = noteUnreadSkills(
      bb,
      { finished, resuming, role: role.name, toolInputs },
      reporter,
    );

    saveState(bb, state);
    reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));

    const failure = res.ok
      ? await qualityGate(bb, state, role.name, phase, assignment.startedAt, reporter, pause)
      : (res.error ?? "") || "Runner exited without confirming completion";

    appendSpan(bb, {
      costUsd: res.costUsd,
      cycle: state.cycle,
      detail: truncate(failure ?? res.result, 200),
      durationMs: Date.now() - turnStartedAt,
      iteration: state.iteration,
      model: state.model,
      numTurns: res.numTurns,
      ok: failure === null,
      phase,
      role: role.name,
      ts: new Date().toISOString(),
      turn: state.cycle,
      unreadSkills: unread,
    });

    return {
      failure,
      phase,
      res,
      retry:
        !useCodex && resuming === undefined && res.sessionId !== undefined && res.sessionId !== ""
          ? { ...assignment, sessionId: res.sessionId }
          : undefined,
      role,
    };
  };

  const handleFailure = async (outcome: TurnOutcome, failure: string) => {
    const { phase, res, role } = outcome;
    const stallMs = rateLimitDelayMs(failure);

    if (stallMs !== null && !stopping) {
      const stallNote = `provider rate limit — pausing ${Math.round(stallMs / 60_000)}m before retrying (${truncate(failure, 200)})`;
      appendJournal(bb, `${role.name} (${phase}) hit a ${stallNote}`);
      reporter.warn(`Rate-limited — pausing ${Math.round(stallMs / 60_000)}m.`);
      reporter.turnEnd({
        costUsd: res.costUsd,
        error: truncate(failure, 400),
        numTurns: res.numTurns,
        ok: false,
      });
      notifyOperator(
        `factory: rate-limited (${state.slug})`,
        `Pausing ~${Math.round(stallMs / 60_000)}m until the limit resets, then resuming.`,
      );
      await sleepUnlessStopping(stallMs);

      return;
    }

    state.phaseFailures += 1;
    saveState(bb, state);
    appendJournal(bb, `${role.name} (${phase}) FAILED: ${truncate(failure, 600)}`);
    const leftover = diffSummary(bb.root);

    if (leftover) {
      appendJournal(
        bb,
        `${role.name} (${phase}) left uncommitted changes: ${truncate(leftover, 500)}`,
      );
    }

    ({ retry } = outcome);
    reporter.turnEnd({
      costUsd: res.costUsd,
      error: truncate(failure, 400),
      numTurns: res.numTurns,
      ok: false,
    });

    if (state.phaseFailures >= MAX_RETRIES) {
      if (phase === "concept" || phase === "spec" || phase === "visual" || phase === "playtest") {
        reporter.error(
          `Stopping at ${phase} after ${MAX_RETRIES} failures. Check the journal and resume to retry.`,
        );
        state.phaseFailures = 0;
        blocked = true;
        stopping = true;

        return;
      }

      reporter.warn(
        `${MAX_RETRIES} consecutive failures on "${phase}" — skipping ahead to avoid a stuck loop.`,
      );
      retry = undefined;
      notifyOperator(
        `factory: phase skipped (${state.slug})`,
        `"${phase}" failed ${MAX_RETRIES}× and was skipped — worth a look: ${truncate(failure, 140)}`,
      );

      if (phase === "ship") {
        state.lastApproval = approvalToken(bb) ?? state.lastApproval;
        consumeApproval(bb);
      }

      state.phaseFailures = 0;
      advance(state);
      saveState(bb, state);
      reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));
    } else {
      const backoff = Math.min(2 ** state.phaseFailures, 60);
      reporter.info(
        `Retrying "${phase}" in ${backoff}s (attempt ${state.phaseFailures + 1}/${MAX_RETRIES}).`,
      );
      await sleepUnlessStopping(backoff * 1000);
    }
  };

  const finishTurn = async (outcome: TurnOutcome) => {
    const { phase, res, role } = outcome;
    state.phaseFailures = 0;
    retry = undefined;
    appendJournal(
      bb,
      `${role.name} (${phase}) done${costNote(res.costUsd)}: ${truncate(res.result)}`,
    );
    reporter.turnEnd({ costUsd: res.costUsd, numTurns: res.numTurns, ok: true });

    if (phase === "scaffold" || phase === "build" || phase === "playtest") {
      state.built = true;
    }

    if (phase === "ship") {
      recordShip(state);
      state.lastApproval = approvalToken(bb) ?? state.lastApproval;
      consumeApproval(bb);
    }

    advance(state);
    saveState(bb, state);
    reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));

    if (phase === "concept" && !state.named) {
      nameGame(bb, state);
      reporter.info(`The game is named ${state.slug}. It is in ${bb.root}`);
      reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));
      opts.onNamed?.(state.slug, bb.root);
    }

    commitPhase(bb.root, `factory: ${role.name} ${phase} (cycle ${state.cycle})`);

    if (phase === "playtest") {
      state.lastPlaytestHead = headCommit(bb.root);
      saveState(bb, state);
    }

    if (phase === "ship" && stopAtReleaseFlag) {
      reporter.info("Release point reached (shipped) — stopping as requested.");

      return true;
    }

    await maybeCheckpoint();

    if (opts.interval > 0 && !stopping) {
      await sleepUnlessStopping(opts.interval);
    }

    return false;
  };

  await repeatWhile(async () => {
    if (stopping) {
      return false;
    }

    const decision = await beforeTurn();

    if (decision === "stop") {
      return false;
    }

    if (decision === "skip") {
      return true;
    }

    const outcome = await runTurn();
    const { failure } = outcome;

    if (failure !== null && failure !== "") {
      await handleFailure(outcome, failure);

      return true;
    }

    return !(await finishTurn(outcome));
  });

  process.off("SIGINT", onSignal);
  process.off("SIGTERM", onSignal);
  process.off("exit", onExit);

  saveState(bb, state);
  releaseLock(bb);
  reporter.runEnded({
    cycles: state.cycle,
    deployUrl: state.deployUrl,
    iterations: state.iteration,
    slug: state.slug,
    totalCostUsd: state.totalCostUsd,
    totalTokens: state.totalTokens,
    workspace: bb.root,
  });

  return !blocked;
};
