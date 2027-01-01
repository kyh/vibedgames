import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

import { isCritic, ORCHESTRATOR, ROLES } from "../agents.ts";
import type { RoleName } from "../agents.ts";
import { runClaude } from "../claude.ts";
import { effortFor } from "../codex-effort.ts";
import type { Effort } from "../codex-effort.ts";
import { runCodex } from "../codex.ts";
import { commandFor } from "../config.ts";
import { designProblem, designThread } from "../design.ts";
import { claudeBin, codexBin } from "../env.ts";
import { nameGame, nameProblem } from "../game-name.ts";
import { runGate } from "../gate.ts";
import { headCommit, identityEnv } from "../git.ts";
import { hiddenBrowsers } from "../hidden-browsers.ts";
import { inspirationDir } from "../inspiration.ts";
import { toolsBrief } from "../local-tools.ts";
import { path } from "../node-path.ts";
import { notifyOperator } from "../notify.ts";
import { vgAuthenticated } from "../preflight.ts";
import { rateLimitDelayMs } from "../rate-limit.ts";
import { referencesProblem } from "../references.ts";
import type { Reporter } from "../reporter.ts";
import {
  addSpend,
  announceRun,
  openGame,
  prepareGame,
  recordShip,
  truncate,
} from "../run-setup.ts";
import type { AgentOptions } from "../run-setup.ts";
import type { RunResult } from "../runner.ts";
import { skillNames, skillsBrief, skillsCatalog, skillsFor, unreadSkills } from "../skills.ts";
import {
  approvalPending,
  approvalToken,
  consumeApproval,
  publishNowSince,
  saveState,
  stopRequested,
} from "../state.ts";
import { SKILLS_DIR } from "./commands.ts";
import { isWriter, publishGoal, threadPrompt, wakePrompt } from "./prompts.ts";
import {
  approvedBuild,
  markPublished,
  refuseBuild,
  releaseCandidate,
  releaseNote,
} from "./release.ts";
import { openReview } from "./review.ts";
import { writeShim } from "./shim.ts";
import { openStore } from "./store.ts";
import type { Message, Thread } from "./store.ts";
import { underReview } from "./verdict.ts";
import { projectView } from "./view.ts";
import {
  installPackages,
  land,
  openWorktree,
  prepareRepo,
  removeWorktree,
  repairWorktrees,
  resetWorktree,
  worktreesDir,
} from "./worktrees.ts";

/** How many threads work at once unless the user says otherwise. */
export const DEFAULT_THREADS = 4;

const TICK_MS = 250;
const MAX_FAILURES = 4;
const MAX_FIXES = 4;
const WARN_WAKE_FAILURES = 5;
const MAX_CONTINUED = 10;
const THREAD_RETRY_MS = [5000, 60_000, 10 * 60_000];
const MAX_WAKE_WAIT_MS = 15 * 60_000;
const LOGIN_RETRY_MS = 5 * 60_000;
const QUIET_WAIT_MS = 60_000;
const MAX_QUIET_WAIT_MS = 60 * 60_000;
const ANSWER_WINDOW = 50;
const ZERO = 0;

const wakeWaitMs = (failures: number) => Math.min(2 ** failures * 1000, MAX_WAKE_WAIT_MS);

/**
 * Runs a game with nobody at the keyboard: an orchestrator decides what it needs next and starts
 * threads that work at the same time, each a session in its own worktree. This owns what no agent
 * may decide: how many run, what lands, what may go live. Returns when stopped, true if it ran.
 */
export const runOrchestrator = async (opts: AgentOptions, reporter: Reporter) => {
  const game = openGame(opts, reporter);

  if (game === null) {
    return false;
  }

  const { bb, close, repoRoot, state } = game;
  let store = openStore(bb.dir);
  let effort: Effort | undefined;
  let isolated = false;
  let stopping = false;
  let paused = false;
  let blocked = false;
  let stopAtRelease = false;
  let waking = false;
  let wakeFailures = 0;
  let lastTried = 0;
  let naming = false;
  let quietWakes = 0;
  let saidLastWord = false;
  let restUntil = 0;
  let limitedUntil = 0;
  let publishAfter = 0;
  let shown = "";
  let landing: Promise<unknown> = Promise.resolve();
  const running = new Map<number, AbortController>();
  const retryAt = new Map<number, number>();
  const continued = new Map<number, number>();
  const given = new Map<number, readonly Message[]>();
  const wakeAbort = new AbortController();
  const media = new AbortController();
  const finished = Promise.withResolvers<null>();

  const gracefulStop = () => {
    if (!stopping) {
      stopping = true;
      paused = false;
      media.abort();
      reporter.warn("Stop requested — waiting for the agents to finish their turns.");
    }
  };

  const forceQuit: () => void = () => {
    reporter.warn("Force quitting.");
    wakeAbort.abort();

    for (const controller of running.values()) {
      controller.abort();
    }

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
    forceQuit,
    gracefulStop,
    pause: () => {
      paused = !stopping;
    },
    resume: () => {
      paused = false;
    },
    stopAtRelease: () => {
      stopAtRelease = true;
    },
  });

  const save = () => {
    saveState(bb, state);
    reporter.stateChanged?.(state, approvalPending(bb, state.lastApproval));
  };

  const notice = (body: string, thread = ZERO) => {
    store.addMessage({ author: "system", body, thread });
  };

  const currentBuild = () =>
    isolated ? (headCommit(bb.root) ?? "") : `r${store.meta("revision") || "0"}`;

  const build = () => ({ current: currentBuild(), isolated, root: bb.root });

  const worktreeOf = (id: number) => path.join(worktreesDir(store.meta("key")), `t${id}`);

  const branchOf = (id: number) => `zero/${store.meta("key")}/t${id}`;

  const isReady = () => !opts.noShip && state.named && releaseCandidate(store, build()) !== null;

  const show = () => {
    const version = `${store.version()}/${waking}`;

    if (version !== shown) {
      shown = version;
      reporter.projectChanged?.(
        projectView(store, {
          limit: opts.maxThreads,
          ready: isReady(),
          thinking: waking,
        }),
      );
    }
  };

  const standDown = (failure: string) => {
    const delay = rateLimitDelayMs(failure);

    if (delay === null) {
      return false;
    }

    limitedUntil = Date.now() + delay;
    reporter.warn(`Rate-limited — nothing new starts for ${Math.round(delay / 60_000)}m.`);
    notifyOperator(
      `Vibedgames Zero: rate-limited (${state.slug})`,
      `Pausing ~${Math.round(delay / 60_000)}m until the limit resets, then resuming.`,
    );

    return true;
  };

  const chooseEffort = () => {
    if (opts.runner !== "codex" && opts.codexRoles.length === 0) {
      return;
    }

    const model = opts.runner === "codex" ? state.model : opts.codexModel;

    effort = effortFor(codexBin(), model, opts.effort) ?? undefined;

    if (effort === undefined) {
      reporter.warn(`Codex doesn't say how hard ${model} can think, so it uses its own default.`);
    } else if (effort !== opts.effort) {
      reporter.warn(
        `Your Codex has no ${opts.effort} thinking for ${model}. Agents use ${effort}.`,
      );
    }
  };

  const session = async (
    who: {
      folder: string;
      id: number;
      resume: string;
      role: RoleName | null;
      signal: AbortSignal;
      skills: readonly string[];
    },
    prompt: string,
    systemPrompt: string,
  ) => {
    const useCodex =
      opts.runner === "codex" || (who.role !== null && opts.codexRoles.includes(who.role));

    let acted = false;
    const toolInputs: string[] = [];

    const exec = useCodex ? runCodex : runClaude;
    const started = new Date().toISOString();

    const ended = await exec({
      addDirs: [bb.root, bb.dir, repoRoot, state.contextDir, inspirationDir(state)].filter(
        (dir): dir is string => Boolean(dir),
      ),
      bin: useCodex ? codexBin() : claudeBin(),
      cwd: who.folder,
      effort: who.id === ZERO && effort === "ultra" ? "max" : effort,
      env: {
        ...identityEnv(),
        ...hiddenBrowsers(bb.dir),
        ZERO_HOME: bb.root,
        ZERO_THREAD: String(who.id),
      },
      idleTimeoutMs: opts.idleTimeoutMs,
      maxSessionMs: opts.maxSessionMs,
      maxTurns: opts.maxTurns,
      model: useCodex && opts.runner !== "codex" ? opts.codexModel : state.model,
      onActivity: (activity) => {
        acted ||= activity.kind !== "init";
        reporter.activity(who.id, activity);
      },
      onSession: (id) => {
        if (who.id !== ZERO) {
          store.updateThread(who.id, { session: id });
        }
      },
      onToolInput: (input) => {
        toolInputs.push(input);
      },
      prompt,
      resumeSessionId: who.resume,
      signal: who.signal,
      skipPermissions: opts.skipPermissions,
      subagents: who.id !== ZERO,
      systemPrompt,
    });

    const result = {
      ...ended,
      tokens:
        ended.tokens === undefined || ended.sessionId === undefined
          ? ended.tokens
          : store.addSessionTokens(ended.sessionId, ended.tokens),
    };

    addSpend(state, result);
    store.addTurn({
      cost: result.costUsd ?? 0,
      detail: truncate(result.ok ? result.result : (result.error ?? ""), 200),
      ok: result.ok,
      role: who.role ?? "orchestrator",
      started,
      thread: who.id,
      tokens: result.tokens ?? 0,
    });
    save();

    const unread = result.ok ? unreadSkills(who.skills, toolInputs) : [];

    if (unread.length > 0) {
      reporter.warn(`t${who.id} (${who.role}) did not open its skills: ${unread.join(", ")}`);
    }

    return { acted, result };
  };

  const report = (thread: Thread, body: string, note: string) => {
    store.addMessage({
      author: "thread",
      body: `${body.trim() || "(no report)"}${note === "" ? "" : `\n\n[Zero: ${note}]`}`,
      thread: thread.id,
    });
  };

  const spendApproval = () => {
    state.lastApproval = approvalToken(bb) ?? state.lastApproval;
    consumeApproval(bb);
    save();
  };

  const giveUp = (thread: Thread, why: string) => {
    store.markRead(given.get(thread.id) ?? store.unreadInThread(thread.id));
    store.updateThread(thread.id, { failures: 0, fixes: 0, state: "failed" });
    report(thread, "I could not finish.", `t${thread.id} failed and stopped. ${why}`);

    if (thread.role === "shipper") {
      refuseBuild(store, thread.build);
      spendApproval();
      notice(`Publishing failed: ${truncate(why, 400)}`);
    }
  };

  const sendBack = (thread: Thread, why: string) => {
    if (thread.fixes + 1 >= MAX_FIXES) {
      giveUp(thread, `Zero sent its work back ${MAX_FIXES} times. The last reason: ${why}`);

      return;
    }

    notice(why, thread.id);
    store.updateThread(thread.id, { failures: 0, fixes: thread.fixes + 1, state: "queued" });
  };

  const handoffProblem = async (thread: Thread) => {
    if (isCritic(thread.role)) {
      return store.verdicts().some((verdict) => verdict.thread === thread.id)
        ? null
        : "You ended without scoring the build. Finish judging it if you haven't, and record the score with `.vgzero/bin/vgz verdict`.";
    }

    if (thread.role === "visual") {
      return referencesProblem(bb);
    }

    if (thread.role !== "designer" || state.phase !== "concept") {
      return null;
    }

    const problem = designProblem(bb, skillNames(path.resolve(bb.root, skillsDir)));

    if (problem !== null || state.named) {
      return problem;
    }

    return await nameProblem(bb, state, async (ms) => {
      await sleep(ms);

      return !stopping;
    });
  };

  const revise = () => {
    store.setMeta("revision", String(Number(store.meta("revision") || "0") + 1));
  };

  const bringIn: (thread: Thread) => Promise<{ note: string } | { problem: string }> = async (
    thread,
  ) => {
    if (!isolated) {
      if (!isWriter(thread.role)) {
        return { note: "" };
      }

      const gate = await runGate(bb.root);

      revise();

      return gate.ok
        ? { note: gate.detail }
        : { problem: `The game doesn't verify after your turn. Fix it.\n\n${gate.detail}` };
    }

    if (isCritic(thread.role)) {
      resetWorktree(thread.folder, thread.build);

      return { note: "" };
    }

    const landed = await land({
      branch: branchOf(thread.id),
      folder: thread.folder,
      root: bb.root,
      title: thread.title,
    });

    switch (landed.kind) {
      case "nothing": {
        return { note: isWriter(thread.role) ? "it changed nothing in the game" : "" };
      }

      case "landed": {
        const installed = await installPackages(bb.root);

        return {
          note: `landed in the game as ${landed.commit.slice(0, 7)}, ${landed.detail}${installed === null ? "" : `. In the game folder, ${installed}`}`,
        };
      }

      case "conflict": {
        return {
          problem: `Your work conflicts with what landed while you worked, in ${landed.files}. Run \`git merge ${currentBuild()}\`, keep what both sides meant, check that typecheck and build pass, and commit. Then report again.`,
        };
      }

      case "broken": {
        return {
          problem: `Your work merged with the game doesn't verify, so it has not landed. Fix it and report again.\n\n${landed.detail}`,
        };
      }

      default: {
        throw new Error(`unhandled landing: ${JSON.stringify(landed)}`);
      }
    }
  };

  const landInTurn = async (thread: Thread) => {
    const previous = landing;

    const mine = (async () => {
      await previous;

      return await bringIn(thread);
    })();

    landing = mine.catch(() => null);

    return await mine;
  };

  const finishThread = async (thread: Thread, result: RunResult) => {
    const problem = await handoffProblem(thread);

    if (problem !== null) {
      sendBack(thread, problem);

      return;
    }

    store.updateThread(thread.id, { state: "landing" });
    show();

    const landed = await landInTurn(thread);

    const outcome =
      "problem" in landed && thread.role === "shipper"
        ? { note: "published, but what it changed did not land in the game" }
        : landed;

    if ("problem" in outcome) {
      sendBack(thread, outcome.problem);

      return;
    }

    continued.delete(thread.id);
    store.updateThread(thread.id, {
      failures: 0,
      fixes: 0,
      state: thread.role === "shipper" ? "resolved" : "idle",
    });
    report(thread, result.result, outcome.note);

    if (thread.role === "engineer") {
      store.setMeta("founded", "1");
    }

    if (thread.role === "designer" && state.phase === "concept") {
      state.phase = "production";
      naming = !state.named;
    }

    if (thread.role === "shipper") {
      recordShip(state);
      markPublished(store, thread.build);
      spendApproval();
      notice(`Published. The game is live at ${state.deployUrl}.`);
      stopping ||= stopAtRelease;
    }

    save();
  };

  const failThread = (thread: Thread, result: RunResult, acted: boolean) => {
    const error = truncate(result.error ?? "it ended without a result", 600);

    if (standDown(error)) {
      store.updateThread(thread.id, { failures: Math.max(1, thread.failures), state: "queued" });

      return;
    }

    const rounds = continued.get(thread.id) ?? 0;

    if (result.outOfTurns === true && acted && rounds < MAX_CONTINUED) {
      continued.set(thread.id, rounds + 1);
      store.updateThread(thread.id, { failures: Math.max(1, thread.failures), state: "queued" });

      return;
    }

    const failures = thread.failures + 1;

    reporter.warn(`t${thread.id} (${thread.role}) failed: ${error}`);

    if (failures >= MAX_FAILURES) {
      giveUp(thread, `Its last error: ${error}`);

      return;
    }

    retryAt.set(thread.id, Date.now() + (THREAD_RETRY_MS[failures - 1] ?? 0));
    store.updateThread(thread.id, {
      failures,
      session: acted ? thread.session : "",
      state: "queued",
    });
  };

  const openFolder = async (thread: Thread, base: string) => {
    if (!isolated) {
      return { folder: bb.root, problem: null };
    }

    const folder = worktreeOf(thread.id);

    const problem = openWorktree({
      branch: branchOf(thread.id),
      build: base,
      folder,
      root: bb.root,
    });

    if (problem !== null) {
      throw new Error(problem);
    }

    if (isCritic(thread.role)) {
      resetWorktree(folder, base);
    }

    return { folder, problem: await installPackages(folder) };
  };

  const runThread = async (queued: Thread, controller: AbortController) => {
    const pinned = queued.role === "shipper" || (isolated && isCritic(queued.role));
    const base = pinned ? queued.build : currentBuild();
    const { folder, problem } = await openFolder(queued, base);

    store.updateThread(queued.id, {
      build: base,
      folder,
      started: new Date().toISOString(),
      state: "working",
    });

    if (problem !== null) {
      reporter.warn(`t${queued.id}: ${truncate(problem, 300)}`);
    }

    const thread = store.thread(queued.id) ?? queued;
    const messages = store.unreadInThread(thread.id);

    given.set(thread.id, messages);

    const { acted, result } = await session(
      {
        folder,
        id: thread.id,
        resume: thread.session,
        role: thread.role,
        signal: controller.signal,
        skills: thread.session === "" ? skillsFor(thread.role, thread.goal) : [],
      },
      threadPrompt({ bb, messages, skillsDir, state, thread }),
      `${ROLES[thread.role].system}\n\n${skillsBrief(thread.role, skillsDir, bb.root)}\n\n${toolsBrief(vgAuthenticated())}`,
    );

    const resumable = result.sessionId ?? thread.session;

    state.cycle += 1;
    store.updateThread(thread.id, {
      cost: thread.cost + (result.costUsd ?? 0),
      session: resumable,
      tokens: thread.tokens + (result.tokens ?? 0),
      turns: thread.turns + 1,
    });

    const latest = store.thread(thread.id) ?? thread;

    if (controller.signal.aborted) {
      store.markRead(messages);
      store.updateThread(thread.id, { failures: 1, state: "idle", stop: 0 });
      report(latest, "I was stopped before I finished.", "");

      if (thread.role === "shipper") {
        refuseBuild(store, thread.build);
        spendApproval();
      }

      return;
    }

    if (result.ok) {
      store.markRead(messages);
      await finishThread(latest, result);
    } else {
      failThread(latest, result, acted);
    }
  };

  const startThread = (thread: Thread) => {
    const controller = new AbortController();

    running.set(thread.id, controller);

    const run = async () => {
      try {
        await runThread(thread, controller);
      } catch (error) {
        giveUp(thread, error instanceof Error ? error.message : String(error));
      } finally {
        running.delete(thread.id);
        given.delete(thread.id);
      }
    };

    void run();
  };

  const mayStart = (thread: Thread) => {
    if ((retryAt.get(thread.id) ?? 0) > Date.now()) {
      return false;
    }

    const founded = store.meta("founded") !== "" || store.verdicts().length > 0;

    const mustBeAlone = (role: RoleName) =>
      isolated ? role === "engineer" && !founded : isWriter(role) || isCritic(role);

    return (
      !mustBeAlone(thread.role) ||
      !store.threads().some(({ id, role }) => running.has(id) && mustBeAlone(role))
    );
  };

  const outOfCycles = () => opts.maxCycles > 0 && state.cycle + running.size >= opts.maxCycles;

  const startThreads = () => {
    const queued = store.threads().filter((thread) => thread.state === "queued");
    const { current } = build();

    const ordered = [
      ...queued.filter(({ role }) => role === "shipper"),
      ...queued.filter(({ role }) => isCritic(role)),
      ...queued.filter(({ role }) => role !== "shipper" && !isCritic(role)),
    ];

    for (const thread of ordered) {
      const outdated = !isolated && thread.build !== current;

      if (thread.role === "shipper" && (opts.noShip || outdated)) {
        store.updateThread(thread.id, { state: "resolved" });
      } else if (
        running.size < opts.maxThreads &&
        !running.has(thread.id) &&
        !outOfCycles() &&
        mayStart(thread)
      ) {
        startThread(thread);
      }
    }
  };

  const settleThreads = () => {
    for (const thread of store.threads()) {
      const controller = running.get(thread.id);
      const settled = controller === undefined;

      if (thread.stop > 0 && !settled) {
        controller.abort();
      } else if (thread.stop > 0) {
        store.markRead(store.unreadInThread(thread.id).filter(({ id }) => id < thread.stop));
        store.updateThread(thread.id, { state: "idle" }, ["queued"]);
        store.updateThread(thread.id, { stop: 0 });
      } else if (
        thread.role !== "shipper" &&
        settled &&
        ["idle", "failed", "resolved"].includes(thread.state) &&
        store.unreadInThread(thread.id).length > 0
      ) {
        store.updateThread(thread.id, { state: "queued" });
      } else if (settled && thread.state === "resolved" && thread.folder !== "") {
        if (isolated && thread.folder !== bb.root) {
          removeWorktree(bb.root, thread.folder, branchOf(thread.id));
        }

        store.updateThread(thread.id, { folder: "" });
      }
    }
  };

  const news = () => {
    const events = store.unreadForZero();
    const threads = store.threads();

    if (saidLastWord || !underReview(threads)) {
      return events;
    }

    const critics = new Set(threads.flatMap(({ id, role }) => (isCritic(role) ? [id] : [])));

    return events.filter(({ thread }) => !critics.has(thread));
  };

  const wake = async () => {
    const events = news();
    const quiet = events.length === 0;
    const before = store.threads().length;

    lastTried = events.at(-1)?.id ?? lastTried;

    const { result } = await session(
      {
        folder: bb.root,
        id: ZERO,
        resume: "",
        role: null,
        signal: wakeAbort.signal,
        skills: [],
      },
      wakePrompt({
        bb,
        events,
        last: saidLastWord,
        limit: opts.maxThreads,
        release: releaseNote(state, releaseCandidate(store, build()), opts.noShip),
        state,
        store,
        turnsLeft: opts.maxCycles > 0 ? Math.max(0, opts.maxCycles - state.cycle) : null,
      }),
      `${ORCHESTRATOR}\n\n${skillsCatalog(skillsDir, bb.root)}`,
    );

    if (!result.ok) {
      const error = truncate(result.error ?? "it ended without a result", 400);

      if (standDown(error)) {
        return;
      }

      wakeFailures += 1;
      reporter.warn(`Zero's turn failed: ${error}`);
      restUntil = Date.now() + wakeWaitMs(wakeFailures);

      if (wakeFailures === WARN_WAKE_FAILURES) {
        reporter.error("Zero keeps failing to start. It goes on trying, up to 15 minutes apart.");
        notifyOperator(`Vibedgames Zero: stuck (${state.slug})`, truncate(error, 180));
      }

      return;
    }

    wakeFailures = 0;
    store.markRead(events);

    const asked = events.some(({ author }) => author === "user");
    const lastEvent = events.at(-1)?.id ?? 0;

    const answered = store
      .messages(ZERO, ANSWER_WINDOW)
      .some(({ author, id }) => author === "zero" && id > lastEvent);

    if (asked && !answered && result.result.trim() !== "") {
      store.addMessage({ author: "zero", body: result.result.trim(), thread: ZERO });
    }

    const busy =
      store.threads().length > before ||
      store.threads().some((thread) => thread.state === "queued");

    quietWakes = quiet && !busy ? quietWakes + 1 : 0;
    restUntil = busy
      ? 0
      : Date.now() + Math.min(QUIET_WAIT_MS * 4 ** Math.max(0, quietWakes - 1), MAX_QUIET_WAIT_MS);
  };

  const startWake = () => {
    waking = true;

    const run = async () => {
      try {
        await wake();
      } catch (error) {
        reporter.error(error instanceof Error ? error.message : String(error));
        blocked = true;
        stopping = true;
        saidLastWord = true;
      } finally {
        waking = false;
      }
    };

    void run();
  };

  const maybeWake = () => {
    const events = news();

    const written = events.some(
      ({ author, id }) => author === "user" && (wakeFailures === 0 || id > lastTried),
    );

    const active = running.size > 0 || store.threads().some((thread) => thread.state === "queued");

    const due =
      written ||
      (Date.now() >= restUntil && (events.length > 0 || !active)) ||
      (events.length > 0 && wakeFailures === 0);

    if (!waking && due && !outOfCycles()) {
      startWake();
    }
  };

  const publish = () => {
    if (Date.now() < publishAfter) {
      return;
    }

    if (
      store
        .threads()
        .some(
          (thread) =>
            thread.role === "shipper" && ["queued", "working", "landing"].includes(thread.state),
        )
    ) {
      return;
    }

    const approved = approvalPending(bb, state.lastApproval);

    if (opts.noShip) {
      if (approved) {
        spendApproval();
        notice("Nothing was published: publishing is turned off for this run (--skip-ship).");
      }

      return;
    }

    if (!state.named) {
      return;
    }

    const candidate = releaseCandidate(store, build());

    if (!approved && !opts.autoDeploy) {
      if (candidate !== null && store.meta("announced") !== candidate) {
        const approve = commandFor("approve", state.slug, bb.root);

        store.setMeta("announced", candidate);
        notice(
          `A build passed its review and is ready to publish. Approve it with A in the dashboard or \`${approve}\`. Work goes on either way.`,
        );
        notifyOperator(
          "Vibedgames Zero: approval needed",
          `${state.slug}: build ready to publish — run \`${approve}\``,
        );
        stopping ||= stopAtRelease;
      }

      return;
    }

    const target = approved ? approvedBuild(store, build(), publishNowSince(bb)) : candidate;

    if (target === null) {
      return;
    }

    if (!vgAuthenticated()) {
      publishAfter = Date.now() + LOGIN_RETRY_MS;
      reporter.warn("`vg` is not logged in, so the build waits. Run `vg login` to publish it.");

      return;
    }

    store.addThread({
      build: target,
      goal: publishGoal(state.slug),
      role: "shipper",
      title: "Publish",
    });
  };

  const review = () => {
    const nothing = openReview(store, currentBuild());

    if (nothing !== null) {
      notice(nothing);
    }
  };

  const giveName = () => {
    if (!naming || running.size > 0 || waking) {
      return;
    }

    const folders = store
      .threads()
      .map(({ folder }) => folder)
      .filter((folder) => folder !== "" && folder !== bb.root);

    store.close();
    nameGame(bb, state);
    store = openStore(bb.dir);
    repairWorktrees(bb.root, folders);
    naming = false;
    notice(`The game is named ${state.slug}. It is in ${bb.root}`);
    save();
    opts.onNamed?.(state.slug, bb.root);
  };

  const tick = () => {
    if (stopRequested(bb)) {
      gracefulStop();
    }

    settleThreads();
    giveName();

    const held = paused || naming || Date.now() < limitedUntil;

    if (!held && !stopping) {
      publish();
      review();
      startThreads();
      maybeWake();
    }

    show();

    if (running.size > 0 || waking || !(stopping || outOfCycles())) {
      return;
    }

    if (!held && !saidLastWord && wakeFailures === 0 && store.unreadForZero().length > 0) {
      saidLastWord = true;
      startWake();
    } else if (stopping) {
      finished.resolve(null);
    } else {
      reporter.info(`Reached --max-cycles=${opts.maxCycles}. Stopping.`);
      stopping = true;
    }
  };

  const opening =
    state.wishlist === null ? state.idea : `Start from my wishlist: ${state.wishlist}`;

  if (opening !== "" && store.messages(ZERO, 1).length === 0) {
    store.addMessage({ author: "user", body: opening, thread: ZERO });
  }

  announceRun(bb, opts, state, repoRoot, reporter);
  save();
  show();

  const { ok, skillsDir } = await prepareGame({
    bb,
    media,
    onNothingToBuild: opts.onNothingToBuild,
    repoRoot,
    reporter,
    state,
  });

  if (ok) {
    if (store.meta("key") === "") {
      store.setMeta("key", randomUUID().slice(0, 8));
    }

    isolated = prepareRepo(bb.root);
    writeShim(bb.dir);
    store.setMeta(SKILLS_DIR, skillsDir);
    chooseEffort();
    naming = !state.named && state.phase !== "concept" && existsSync(bb.slug);

    if (state.phase === "concept" && store.threads().length === 0) {
      store.markRead(store.unreadForZero());
      store.addThread(designThread(state));
    }

    for (const thread of store.threads()) {
      store.updateThread(thread.id, { failures: Math.max(1, thread.failures), state: "queued" }, [
        "working",
        "landing",
      ]);
    }

    if (!isolated) {
      reporter.warn(
        "The game is inside an existing git repository, so Zero makes no branches or commits there, and only one thread changes the game at a time.",
      );
    }

    const timer = setInterval(tick, TICK_MS);

    tick();
    await finished.promise;
    clearInterval(timer);
  } else {
    blocked = true;
  }

  process.off("SIGINT", onSignal);
  process.off("SIGTERM", onSignal);
  show();
  store.close();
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
