#!/usr/bin/env node
import { closeSync, existsSync, openSync, readSync, statSync, writeFileSync } from "node:fs";
import { path } from "./node-path.ts";

import { defineCommand, runMain } from "./cli.ts";
import { log } from "./log.ts";

import type { RoleName } from "./agents.ts";

import {
  commandFor,
  DEFAULT_IDLE_MINUTES,
  DEFAULT_MAX_TURNS,
  DEFAULT_SESSION_MINUTES,
  defaultWorkspaceLabel,
  normalizeSlug,
  resolveWorkspace,
} from "./config.ts";
import { provisionalSlug } from "./game-name.ts";
import { CODEX_MODEL, DEFAULT_MODEL, MODEL_NAMES, parseModel } from "./model.ts";
import type { Model } from "./model.ts";
import { runAgent } from "./loop.ts";
import {
  rememberCommand,
  sayCommand,
  tellCommand,
  threadCommand,
  verdictCommand,
} from "./orchestrator/commands.ts";
import { DEFAULT_THREADS, isOrchestrated, runOrchestrator } from "./orchestrator/run.ts";
import { openStore } from "./orchestrator/store.ts";
import { createConsoleReporter, spendNote } from "./reporter.ts";
import { WISHLIST_EXAMPLE, wishlistLinkProblem } from "./steam-wishlist.ts";
import {
  approvalPending,
  blackboard,
  hasExistingProject,
  loadState,
  requestApproval,
} from "./state.ts";
import { runTui } from "./tui/main.ts";

const MAX_CONTEXT_BYTES = 20_000;

const readBounded = (file: string, maxBytes: number) => {
  const fd = openSync(file, "r");

  try {
    const buf = Buffer.alloc(maxBytes);
    const n = readSync(fd, buf, 0, maxBytes, 0);

    return buf.subarray(0, n).toString("utf-8");
  } finally {
    closeSync(fd);
  }
};

const resolveContext = (raw: string | undefined) => {
  const value = (raw ?? "").trim();

  if (!value) {
    return {};
  }

  const p = path.resolve(process.cwd(), value);

  let stat;

  try {
    stat = statSync(p);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return { context: value };
    }

    log.error(
      `Could not access --context path ${p}: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }

  if (stat.isDirectory()) {
    return {
      context: `Reference material is provided in this directory (you have read access): ${p}\nExplore it and take direction from / build upon what's there.`,
      contextDir: p,
    };
  }

  if (stat.isFile()) {
    try {
      return { context: readBounded(p, MAX_CONTEXT_BYTES) };
    } catch (error) {
      log.error(
        `Could not read --context file ${p}: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exit(1);
    }
  }

  return { context: value };
};

const ROLE_NAMES: readonly RoleName[] = [
  "director",
  "creative",
  "visual",
  "designer",
  "engineer",
  "artist",
  "qa",
  "shipper",
];

const parseCodexRoles = (raw: string) => {
  const names = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const roles: RoleName[] = [];

  for (const name of names) {
    const match = ROLE_NAMES.find((r) => r === name);

    if (!match) {
      log.error(`Unknown role in --codex-roles: "${name}". Use ${ROLE_NAMES.join(", ")}.`);
      process.exit(1);
    }

    roles.push(match);
  }

  return roles;
};

const requireSlug = (raw: string) => {
  const slug = normalizeSlug(raw);

  if (slug === null || slug === "") {
    log.error(
      `Invalid slug: ${raw}\n  Use lowercase letters, digits, and hyphens (e.g. "asteroid-belt").`,
    );
    process.exit(1);
  }

  return slug;
};

const isGiven = (value: string | undefined): value is string => value !== undefined && value !== "";

const toInt = (v: string | undefined, fallback: number, min = 0) => {
  if (v === undefined) {
    return fallback;
  }

  const t = v.trim();

  if (!/^\d+$/u.test(t)) {
    return fallback;
  }

  const n = Number(t);

  return Number.isSafeInteger(n) && n >= min ? n : fallback;
};

const modelFrom = (flag: string, raw: string, fallback: Model) => {
  const model = raw.trim() === "" ? fallback : parseModel(raw);

  if (model === null) {
    log.error(`${flag} "${raw}" is not a model Zero can run. Use ${MODEL_NAMES}.`);
    process.exit(1);
  }

  return model;
};

const wishlistFrom = (raw: string, idea: string) => {
  const link = raw.trim();

  if (link === "") {
    return null;
  }

  const problem =
    idea.trim() === "" ? wishlistLinkProblem(link) : "Pass --idea or --wishlist, not both.";

  if (problem !== null) {
    log.error(problem);
    process.exit(1);
  }

  return link;
};

const startCommand = defineCommand({
  args: {
    "auto-deploy": {
      description:
        "Deploy automatically without per-release approval. Default is OFF: nothing goes live until you approve (vgz approve <slug> or the A key).",
      type: "boolean",
    },
    "checkpoint-wait": {
      description:
        "Seconds an agent checkpoint waits for your feedback before auto-continuing (default 120; 0 = never wait).",
      type: "string",
    },
    "codex-model": {
      default: "",
      description: `Model for codex-routed roles, by its openai/ AI Gateway name (default openai/${CODEX_MODEL.name}).`,
      type: "string",
    },
    "codex-roles": {
      default: "",
      description:
        'Comma-separated roles to run on the codex CLI even when --model is an Anthropic one (e.g. "engineer"). Routes bulk build work to a cheaper runner; judgment roles stay on claude.',
      type: "string",
    },
    context: {
      description:
        "Extra context for the build: literal text, a path to a file (read inline), or a path to a directory (the agents get read access and build upon it).",
      type: "string",
    },
    dir: {
      description: `Project directory (default ${defaultWorkspaceLabel()}). The agent builds on any existing project there.`,
      type: "string",
    },
    guarded: {
      description:
        "Do NOT pass --dangerously-skip-permissions. Agents will block waiting for approval — breaks unattended autonomy. For debugging only.",
      type: "boolean",
    },
    idea: {
      default: "",
      description:
        'Seed idea, e.g. --idea "a neon roguelike where you fight with sound". Optional when --dir points at an existing project or you pass --context.',
      type: "string",
    },
    "idle-timeout": {
      description: `Kill a specialist that emits no output for this many minutes (default ${DEFAULT_IDLE_MINUTES}; 0 disables).`,
      type: "string",
    },
    interval: {
      description: "Milliseconds to pause between specialist runs (default 0).",
      type: "string",
    },
    "max-cycles": {
      description: "Stop after N specialist runs (default 0 = run forever).",
      type: "string",
    },
    "max-turns": {
      description: `Per-specialist agentic turn ceiling, on Claude Code only (default ${DEFAULT_MAX_TURNS}).`,
      type: "string",
    },
    model: {
      default: "",
      description: `Model for every agent: ${MODEL_NAMES}. Anthropic models run on Claude Code, OpenAI models on Codex. Default: openai/${DEFAULT_MODEL.name}.`,
      type: "string",
    },
    "no-tui": {
      description:
        "Disable the interactive dashboard and stream plain logs instead (automatic when stdout isn't a TTY).",
      type: "boolean",
    },
    orchestrator: {
      description:
        "Let an orchestrator run the studio: it starts agents that work at the same time, each on its own branch, and you talk to it. Remembered for the game. Without it, agents take fixed turns.",
      type: "boolean",
    },
    "session-timeout": {
      description: `Absolute cap on a single specialist session in minutes (default ${DEFAULT_SESSION_MINUTES}; 0 disables).`,
      type: "string",
    },
    "skip-ship": {
      description: "Skip the deploy phase entirely — never even prepare a release.",
      type: "boolean",
    },
    slug: {
      description:
        "Slug of a game to resume, or the name for a new one. Without it, the creative director names the game. In a terminal, no slug and no --dir opens the setup screen.",
      required: false,
      type: "positional",
    },
    threads: {
      description: `With --orchestrator, how many agents may work at once (default ${DEFAULT_THREADS}).`,
      type: "string",
    },
    wishlist: {
      description: `Start from a Steam wishlist link (${WISHLIST_EXAMPLE}) in place of --idea. One random game from it is the inspiration.`,
      type: "string",
    },
  },
  meta: {
    description:
      "Start (or resume) the autonomous agent for a game. In a terminal this opens the interactive dashboard — run it with no slug to configure a new game on the setup screen. Deploys are gated on approval unless --auto-deploy is set.",
    name: "start",
  },
  run: async (args) => {
    const { context, contextDir } = resolveContext(args.option("context"));

    const model = modelFrom("--model", args.option("model"), DEFAULT_MODEL);
    const codexModel = modelFrom("--codex-model", args.option("codex-model"), CODEX_MODEL);

    if (codexModel.runner !== "codex") {
      log.error("--codex-model takes an openai/ model.");
      process.exit(1);
    }

    if (model.runner === "codex" && isGiven(args.option("max-turns"))) {
      log.error(
        "Codex has no turn limit, so --max-turns needs an anthropic/ --model. Use --session-timeout to bound a session.",
      );
      process.exit(1);
    }

    const codexRoles = parseCodexRoles(args.option("codex-roles"));

    const knobs = {
      autoDeploy: args.flag("auto-deploy"),
      checkpointWaitMs: toInt(args.option("checkpoint-wait"), 120) * 1000,
      codexModel: codexModel.name,
      codexRoles,
      context,
      contextDir,
      idea: args.option("idea").trim(),
      idleTimeoutMs: toInt(args.option("idle-timeout"), DEFAULT_IDLE_MINUTES) * 60_000,
      interval: toInt(args.option("interval"), 0),
      maxCycles: toInt(args.option("max-cycles"), 0),
      maxSessionMs: toInt(args.option("session-timeout"), DEFAULT_SESSION_MINUTES) * 60_000,
      maxThreads: toInt(args.option("threads"), DEFAULT_THREADS, 1),
      maxTurns: toInt(args.option("max-turns"), DEFAULT_MAX_TURNS, 1),
      model: model.name,
      noShip: args.flag("skip-ship"),
      orchestrated: args.flag("orchestrator"),
      runner: model.runner,
      skipPermissions: !args.flag("guarded"),
      wishlist: wishlistFrom(args.option("wishlist"), args.option("idea")),
    };

    const interactive = !args.flag("no-tui") && process.stdout.isTTY && process.stdin.isTTY;
    const given = args.positional("slug");
    const explicit = isGiven(given) ? requireSlug(given) : undefined;

    if (interactive) {
      runTui({
        ...knobs,
        dir: args.option("dir"),
        slug: explicit,
      });

      return;
    }

    const slug = explicit ?? provisionalSlug(args.option("dir"));
    const workspace = resolveWorkspace(slug, args.option("dir"));
    const bb = blackboard(workspace);
    const fresh = !existsSync(bb.state);

    const seeded = isGiven(knobs.idea) || isGiven(context) || knobs.wishlist !== null;

    if (fresh && !seeded && !hasExistingProject(workspace)) {
      const contextAttempted = Boolean(args.option("context").trim());
      log.error(
        contextAttempted
          ? "The --context you provided is empty (blank text or an empty file). Provide non-empty context, pass --idea, or point --dir at an existing project."
          : 'Nothing to build from. Pass --idea "your one-line idea", pass --wishlist <link>, add --context, or point --dir at an existing project.',
      );
      process.exit(1);
    }

    const run = knobs.orchestrated || isOrchestrated(workspace) ? runOrchestrator : runAgent;

    const started = await run(
      { ...knobs, named: isGiven(explicit), slug, workspace },
      createConsoleReporter(),
    );

    if (!started) {
      process.exit(1);
    }
  },
});

const stopCommand = defineCommand({
  args: {
    dir: { description: "Game directory (if you set --dir on start).", type: "string" },
    slug: { description: "Game slug.", required: true, type: "positional" },
  },
  meta: {
    description: "Signal a running agent to stop after its current step (writes a STOP sentinel).",
    name: "stop",
  },
  run: (args) => {
    const slug = requireSlug(args.positional("slug"));
    const bb = blackboard(resolveWorkspace(slug, args.option("dir")));

    if (!existsSync(bb.dir)) {
      log.error(`No agent workspace found for "${slug}".`);
      process.exit(1);
    }

    writeFileSync(bb.stop, `stop requested ${new Date().toISOString()}\n`);
    log.success(
      `Stop signalled for "${slug}". It will halt after the current specialist finishes.`,
    );
  },
});

const threadLines = (dir: string) => {
  const store = openStore(dir);

  try {
    return store
      .threads()
      .filter(({ state }) => state !== "resolved")
      .map(({ id, role, state, title }) => `  t${id} ${state} · ${role} · ${title}`);
  } finally {
    store.close();
  }
};

const statusCommand = defineCommand({
  args: {
    dir: { description: "Game directory (if you set --dir on start).", type: "string" },
    json: { description: "Machine-readable output.", type: "boolean" },
    slug: { description: "Game slug.", required: true, type: "positional" },
  },
  meta: {
    description: "Show the current state of a game's agent.",
    name: "status",
  },
  run: (args) => {
    const slug = requireSlug(args.positional("slug"));
    const bb = blackboard(resolveWorkspace(slug, args.option("dir")));

    if (!existsSync(bb.state)) {
      log.error(`No agent state found for "${slug}".`);
      process.exit(1);
    }

    const state = loadState(bb);

    if (args.flag("json")) {
      log.log(JSON.stringify(state, null, 2));

      return;
    }

    const threads = isOrchestrated(bb.root) ? threadLines(bb.dir) : null;
    const approveHint = `none (run \`${commandFor("approve", state.slug, bb.root)}\` to publish)`;

    log.box(
      [
        `Game:       ${state.slug}`,
        `Idea:       ${state.idea || "—"}`,
        `Inspired by: ${state.inspiration?.name ?? "—"}`,
        threads === null ? `Phase:      ${state.phase}` : null,
        `Cycles:     ${state.cycle}`,
        `Iterations: ${state.iteration}`,
        `Shipped:    ${state.shipped ? "yes" : "no"}`,
        state.deployUrl !== null && state.deployUrl !== ""
          ? `Live:       ${state.deployUrl}`
          : `Live:       —`,
        `Approval:   ${approvalPending(bb, state.lastApproval) ? "pending — deploys the current build shortly" : approveHint}`,
        `Spend:      ${spendNote(state)}`,
        `Updated:    ${state.updatedAt}`,
        `Game dir:   ${bb.root}`,
        threads === null ? null : `Threads:    ${threads.length === 0 ? "—" : ""}`,
        ...(threads ?? []),
      ]
        .filter((line) => line !== null)
        .join("\n"),
    );
  },
});

const approveCommand = defineCommand({
  args: {
    dir: { description: "Game directory (if you set --dir on start).", type: "string" },
    slug: { description: "Game slug.", required: true, type: "positional" },
  },
  meta: {
    description:
      "Approve the current build for ONE deployment. A running agent publishes it once the in-flight step finishes (before a first build is ready, at the first release point); the next release needs fresh approval.",
    name: "approve",
  },
  run: (args) => {
    const slug = requireSlug(args.positional("slug"));
    const bb = blackboard(resolveWorkspace(slug, args.option("dir")));

    if (!existsSync(bb.dir)) {
      log.error(`No agent workspace found for "${slug}".`);
      process.exit(1);
    }

    requestApproval(bb);
    log.success(
      `Approved "${slug}" for one deployment. A running agent publishes the current build shortly (after the in-flight step finishes); the next release needs fresh approval.`,
    );
  },
});

await runMain({
  fallback: "start",
  meta: {
    description:
      "Vibedgames Zero — run a game studio with npx @vibedgames/zero start. Deploys require approval by default.",
    name: "vgz",
  },
  subCommands: {
    approve: approveCommand,
    remember: rememberCommand,
    say: sayCommand,
    start: startCommand,
    status: statusCommand,
    stop: stopCommand,
    tell: tellCommand,
    thread: threadCommand,
    verdict: verdictCommand,
  },
});
