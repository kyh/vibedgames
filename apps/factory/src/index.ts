#!/usr/bin/env node
import { closeSync, existsSync, openSync, readSync, statSync, writeFileSync } from "node:fs";
import { path } from "./node-path.ts";

import { defineCommand, runMain } from "./cli.ts";
import { log } from "./log.ts";

import type { RoleName } from "./agents.ts";

import {
  availableSlug,
  DEFAULT_IDLE_MINUTES,
  DEFAULT_MAX_TURNS,
  DEFAULT_RUNNER,
  DEFAULT_SESSION_MINUTES,
  defaultModelFor,
  defaultWorkspaceLabel,
  deriveSlug,
  normalizeSlug,
  resolveWorkspace,
} from "./config.ts";
import { isRunner, RUNNERS } from "./runner.ts";
import { runAgent } from "./orchestrator.ts";
import { createConsoleReporter } from "./reporter.ts";
import {
  findSteamAccount,
  forgetSteamAccount,
  savedSteamAccount,
  saveSteamAccount,
} from "./steam-account.ts";
import { openBrowser, signInWithSteam } from "./steam-sign-in.ts";
import { countWishlist, PRIVATE_WISHLIST } from "./steam-wishlist.ts";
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

const steamChoice = (args: { flag: (name: "no-steam" | "steam") => boolean }) => {
  if (args.flag("no-steam")) {
    return false;
  }

  return args.flag("steam") ? true : undefined;
};

const steamFor = (useSteam: boolean | undefined) =>
  useSteam === false ? undefined : (savedSteamAccount() ?? undefined);

const startCommand = defineCommand({
  args: {
    "auto-deploy": {
      description:
        "Deploy automatically without per-release approval. Default is OFF: nothing goes live until you approve (vg-factory approve <slug> or the A key).",
      type: "boolean",
    },
    "checkpoint-wait": {
      description:
        "Seconds an agent checkpoint waits for your feedback before auto-continuing (default 120; 0 = never wait).",
      type: "string",
    },
    "codex-model": {
      default: "",
      description: `Model for codex-routed roles (default ${defaultModelFor("codex")}).`,
      type: "string",
    },
    "codex-roles": {
      default: "",
      description:
        'Comma-separated roles to run on the codex CLI even when the main runner is claude (e.g. "engineer"). Routes bulk build work to a cheaper runner; judgment roles stay on claude.',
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
      description: `Per-specialist agentic turn ceiling (default ${DEFAULT_MAX_TURNS}).`,
      type: "string",
    },
    model: {
      default: "",
      description: `Model for the runner (default ${defaultModelFor("claude")} for claude, ${defaultModelFor("codex")} for codex; pass a cheaper tier for a budget run).`,
      type: "string",
    },
    "no-steam": {
      description:
        "Leave the connected Steam wishlist out of this game, now and when it resumes (vg-factory steam connects one).",
      type: "boolean",
    },
    "no-tui": {
      description:
        "Disable the interactive dashboard and stream plain logs instead (automatic when stdout isn't a TTY).",
      type: "boolean",
    },
    runner: {
      default: DEFAULT_RUNNER,
      description: `Which coding-agent CLI runs the subagents: ${RUNNERS.join(" | ")} (default ${DEFAULT_RUNNER}).`,
      type: "string",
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
        "Lowercase, hyphenated game slug — the deploy subdomain. Optional: derived from --dir's folder name or the --idea when omitted; with neither, the dashboard opens on the setup screen.",
      required: false,
      type: "positional",
    },
    steam: {
      description: "Use the connected Steam wishlist again in a game started with --no-steam.",
      type: "boolean",
    },
  },
  meta: {
    description:
      "Start (or resume) the autonomous agent for a game. In a terminal this opens the interactive dashboard — run it with no slug to configure a new game on the setup screen. Deploys are gated on approval unless --auto-deploy is set.",
    name: "start",
  },
  run: async (args) => {
    const { context, contextDir } = resolveContext(args.option("context"));

    const runner = args.option("runner");

    if (!isRunner(runner)) {
      log.error(`Unknown --runner "${runner}". Use ${RUNNERS.join(" or ")}.`);
      process.exit(1);
    }

    const codexRoles = parseCodexRoles(args.option("codex-roles"));

    const knobs = {
      autoDeploy: args.flag("auto-deploy"),
      checkpointWaitMs: toInt(args.option("checkpoint-wait"), 120) * 1000,
      codexModel: args.option("codex-model").trim() || defaultModelFor("codex"),
      codexRoles,
      context,
      contextDir,
      idea: args.option("idea").trim(),
      idleTimeoutMs: toInt(args.option("idle-timeout"), DEFAULT_IDLE_MINUTES) * 60_000,
      interval: toInt(args.option("interval"), 0),
      maxCycles: toInt(args.option("max-cycles"), 0),
      maxSessionMs: toInt(args.option("session-timeout"), DEFAULT_SESSION_MINUTES) * 60_000,
      maxTurns: toInt(args.option("max-turns"), DEFAULT_MAX_TURNS, 1),
      model: args.option("model").trim() || defaultModelFor(runner),
      noShip: args.flag("skip-ship"),
      runner,
      skipPermissions: !args.flag("guarded"),
      useSteam: steamChoice(args),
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

    const steam = steamFor(knobs.useSteam);

    let slug = deriveSlug({
      dir: args.option("dir"),
      idea: knobs.idea || undefined,
      slug: explicit,
    });

    if (slug === null || slug === "") {
      log.error(
        'Nothing identifies the game: pass a slug, --dir <folder>, or --idea "your one-line idea".',
      );
      process.exit(1);
    }

    if (!isGiven(explicit) && !isGiven(args.option("dir"))) {
      slug = availableSlug(slug);
    }

    const workspace = resolveWorkspace(slug, args.option("dir"));
    const bb = blackboard(workspace);
    const fresh = !existsSync(bb.state);

    const seeded = isGiven(knobs.idea) || isGiven(context) || steam !== undefined;

    if (fresh && !seeded && !hasExistingProject(workspace)) {
      const contextAttempted = Boolean(args.option("context").trim());
      log.error(
        contextAttempted
          ? "The --context you provided is empty (blank text or an empty file). Provide non-empty context, pass --idea, or point --dir at an existing project."
          : 'Nothing to build from. Pass --idea "your one-line idea", add --context, or point --dir at an existing project.',
      );
      process.exit(1);
    }

    const started = await runAgent({ ...knobs, slug, steam, workspace }, createConsoleReporter());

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

    log.box(
      [
        `Game:       ${state.slug}`,
        `Idea:       ${state.idea}`,
        `Phase:      ${state.phase}`,
        `Cycles:     ${state.cycle}`,
        `Iterations: ${state.iteration}`,
        `Shipped:    ${state.shipped ? "yes" : "no"}`,
        state.deployUrl !== null && state.deployUrl !== ""
          ? `Live:       ${state.deployUrl}`
          : `Live:       —`,
        `Approval:   ${approvalPending(bb, state.lastApproval) ? "pending — deploys the current build shortly" : "none (run `vg-factory approve <slug>` to publish)"}`,
        `Spend:      ~$${state.totalCostUsd.toFixed(2)}`,
        `Updated:    ${state.updatedAt}`,
        `Game dir:   ${bb.root}`,
      ].join("\n"),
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

const steamCommand = defineCommand({
  args: {
    disconnect: { description: "Forget the connected profile.", type: "boolean" },
    profile: {
      description:
        "Profile URL, SteamID or custom URL name, to connect without a browser. Optional: with none, Steam's sign-in page opens.",
      required: false,
      type: "positional",
    },
  },
  meta: {
    description:
      "Connect a Steam profile, so new games take its wishlist as references for ideas and looks. Run it again to check the connection.",
    name: "steam",
  },
  run: async (args) => {
    if (args.flag("disconnect")) {
      log.success(forgetSteamAccount() ? "Steam disconnected." : "No Steam profile was connected.");

      return;
    }

    const profile = args.positional("profile");
    const saved = isGiven(profile) ? null : savedSteamAccount();

    try {
      let account = saved;

      if (isGiven(profile)) {
        account = await findSteamAccount(profile);
      }

      account ??= await signInWithSteam((url) => {
        log.info(`Sign in with Steam in your browser: ${url}`);
        openBrowser(url);
      });

      saveSteamAccount(account);
      log.success(`Connected to Steam as ${account.name}.`);

      const games = await countWishlist(account);

      if (games === 0) {
        log.warn(PRIVATE_WISHLIST);
      } else {
        log.info(
          `${games} wishlist games. New games use the most wanted ones as references; --no-steam skips them.`,
        );
      }
    } catch (error) {
      log.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  },
});

await runMain({
  fallback: "start",
  meta: {
    description:
      "@vibedgames/factory — run a game studio with npx @vibedgames/factory start. Deploys require approval by default.",
    name: "vg-factory",
  },
  subCommands: {
    approve: approveCommand,
    start: startCommand,
    status: statusCommand,
    steam: steamCommand,
    stop: stopCommand,
  },
});
