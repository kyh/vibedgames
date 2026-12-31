import { setTimeout as sleep } from "node:timers/promises";

import { path } from "./node-path.ts";
import { CATALOG } from "./agents.ts";
import type { Role, RoleName } from "./agents.ts";
import { commandFor } from "./config.ts";
import { runClaude } from "./claude.ts";
import { runCodex } from "./codex.ts";
import { runGate } from "./gate.ts";
import { commitPhase, diffSummary, headCommit, insideForeignRepo } from "./git.ts";
import { inspirationDir } from "./inspiration.ts";
import { nameGame, nameProblem } from "./game-name.ts";
import { notifyOperator } from "./notify.ts";
import { vgAuthenticated } from "./preflight.ts";
import { skillsBrief, unreadSkills } from "./skills.ts";
import type { Reporter } from "./reporter.ts";
import type { RunResult } from "./runner.ts";
import { rateLimitDelayMs } from "./rate-limit.ts";
import { buildTask, roleForPhase, ROLES } from "./roles.ts";
import {
  appendJournal,
  approvalPending,
  approvalToken,
  consumeApproval,
  passedReleasePoint,
  saveState,
  stopRequested,
  takeCheckpoint,
} from "./state.ts";
import type { AgentState, Blackboard, Phase } from "./state.ts";
import { repeatWhile } from "./repeat-while.ts";
import type { StudioSession } from "./studio.ts";
import { assignmentForTurn, readVerdict, verifyHandoff } from "./studio.ts";
import { appendSpan } from "./trace.ts";
import { claudeBin, codexBin } from "./env.ts";
import { addSpend, announceRun, openGame, prepareGame, recordShip, truncate } from "./run-setup.ts";
import type { AgentOptions } from "./run-setup.ts";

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

const costNote = (c?: number) => (c === undefined ? "" : ` ($${c.toFixed(2)})`);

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
  const game = openGame(opts, reporter);

  if (game === null) {
    return false;
  }

  const { bb, close, repoRoot, state } = game;

  if (insideForeignRepo(opts.workspace)) {
    reporter.warn(
      "Workspace is inside an existing git repository — Zero will NOT create a nested repo or auto-commit phases; history belongs to the enclosing repo (commit/branch it yourself).",
    );
  }

  let blocked = false;
  let stopping = false;
  let paused = false;
  let checkpointSkip = false;
  let stopAtReleaseFlag = false;
  let retry: StudioSession | undefined;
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

  const prepared = await prepareGame({
    bb,
    media: mediaPull,
    onNothingToBuild: opts.onNothingToBuild,
    repoRoot,
    reporter,
    state,
  });

  const { skillsDir } = prepared;

  if (!prepared.ok) {
    blocked = true;
    stopping = true;
  }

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
    notifyOperator(`Vibedgames Zero: checkpoint (${state.slug})`, truncate(note, 180));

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
          "Vibedgames Zero: approval needed",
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
      reporter.warn("STOP sentinel found in .vgzero/ — halting.");

      return "stop";
    }

    if (
      state.phase !== "ship" &&
      passedReleasePoint(state) &&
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
      state.phase === "ship" && !opts.noShip && approvalPending(bb, state.lastApproval);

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
        `Vibedgames Zero: rate-limited (${state.slug})`,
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
        `Vibedgames Zero: phase skipped (${state.slug})`,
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

    commitPhase(bb.root, `zero: ${role.name} ${phase} (cycle ${state.cycle})`);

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

  saveState(bb, state);
  close();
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
