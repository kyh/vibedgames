import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { path } from "../node-path.ts";

import { runApp } from "tui";

import { defaultWorkspaceLabel, resolveWorkspace } from "../config.ts";
import type { RoleName } from "../agents.ts";
import { provisionalSlug } from "../game-name.ts";
import { bestEffort } from "../best-effort.ts";
import { runAgent } from "../loop.ts";
import { isOrchestrated, runOrchestrator } from "../orchestrator/run.ts";
import { openStore } from "../orchestrator/store.ts";
import { projectView } from "../orchestrator/view.ts";
import type { AgentOptions, RunControls } from "../run-setup.ts";
import type { Runner } from "../runner.ts";
import {
  approvalPending,
  blackboard,
  hasExistingProject,
  readDirective,
  requestApproval,
  setDirective,
} from "../state.ts";
import { wishlistLinkProblem } from "../steam-wishlist.ts";
import { createApp } from "./app.ts";
import type { AppController, SetupForm } from "./controller.ts";
import { readBacklog } from "./backlog.ts";
import { TuiSink } from "./sink.ts";
import { TuiStore } from "./store.ts";

/** Everything the CLI hands the interactive app. slug/idea/dir are optional —
 * missing pieces are collected on the setup screen. */
export interface TuiLaunch {
  slug?: string;
  idea: string;
  /** A Steam wishlist link to start from in place of an idea. */
  wishlist: string | null;
  dir?: string;
  runner: Runner;
  model: string;
  codexRoles: RoleName[];
  codexModel: string;
  /** How many threads work at once when an orchestrator runs the game. */
  maxThreads: number;
  maxTurns: number;
  orchestrated: boolean;
  idleTimeoutMs: number;
  maxSessionMs: number;
  maxCycles: number;
  checkpointWaitMs: number;
  interval: number;
  noShip: boolean;
  autoDeploy: boolean;
  skipPermissions: boolean;
  context?: string;
  contextDir?: string;
}

interface RunConfig {
  slug: string;
  named: boolean;
  idea: string;
  wishlist: string | null;
  dropWishlist: boolean;
  workspace: string;
}

const expandPath = (raw: string) => {
  const p = raw.trim();

  if (p === "~") {
    return homedir();
  }

  if (p.startsWith("~/")) {
    return path.resolve(homedir(), p.slice(2));
  }

  return path.resolve(process.cwd(), p);
};

/**
 * The interactive app. Runs the tui dashboard, collects a game
 * config on the setup screen when the CLI didn't provide one, and starts /
 * stops / resumes the agent loop from the keyboard. Resolves only via
 * process.exit (quit key or force-quit).
 */
export const runTui = (launch: TuiLaunch) => {
  const store = new TuiStore();
  const sink = new TuiSink(store);

  let app: ReturnType<typeof runApp> | null = null;
  let controls: RunControls | null = null;
  let cfg: RunConfig | null = null;
  let unstarted: { dir: string; slug: string } | null = null;
  let loopActive = false;
  let closed = false;
  let poller: ReturnType<typeof setInterval> | null = null;
  let ticker: ReturnType<typeof setInterval> | null = null;

  const teardown = () => {
    if (closed) {
      return;
    }

    closed = true;

    if (poller) {
      clearInterval(poller);
    }

    if (ticker) {
      clearInterval(ticker);
    }

    bestEffort(() => {
      app?.stop();
    });
  };

  const pollBacklog = () => {
    if (!cfg) {
      return;
    }

    store.set({ backlog: readBacklog(blackboard(cfg.workspace).backlog) });
  };

  const startRun = (config: RunConfig) => {
    if (loopActive) {
      return;
    }

    loopActive = true;
    cfg = config;
    store.set({
      checkpoint: null,
      directive: readDirective(blackboard(config.workspace)),
      paused: false,
      screen: "dashboard",
      setupError: null,
      stopping: false,
    });
    pollBacklog();

    let setupError: string | null = null;

    const opts: AgentOptions = {
      autoDeploy: launch.autoDeploy,
      beforeForceExit: teardown,
      checkpointWaitMs: launch.checkpointWaitMs,
      codexModel: launch.codexModel,
      codexRoles: launch.codexRoles,
      context: launch.context,
      contextDir: launch.contextDir,
      dropWishlist: config.dropWishlist,
      idea: config.idea,
      idleTimeoutMs: launch.idleTimeoutMs,
      interval: launch.interval,
      maxCycles: launch.maxCycles,
      maxSessionMs: launch.maxSessionMs,
      maxThreads: launch.maxThreads,
      maxTurns: launch.maxTurns,
      model: launch.model,
      named: config.named,
      noShip: launch.noShip,
      onNamed: (slug, workspace) => {
        cfg = { ...config, named: true, slug, workspace };
        const { setup } = store.getSnapshot();

        store.set({ setup: setup === null ? null : { ...setup, named: true, slug, workspace } });
      },
      onNothingToBuild: (problem) => {
        setupError = problem;
      },
      orchestrated: launch.orchestrated,
      registerControls: (c) => {
        controls = c;
      },
      runner: launch.runner,
      skipPermissions: launch.skipPermissions,
      slug: config.slug,
      wishlist: config.wishlist,
      workspace: config.workspace,
    };

    const run = async () => {
      const start =
        opts.orchestrated || isOrchestrated(opts.workspace) ? runOrchestrator : runAgent;

      const ok = await start(opts, sink);
      loopActive = false;
      controls = null;

      if (!ok) {
        store.set({ running: false, stopping: false, turn: null });
      }

      if (setupError !== null) {
        store.set({ screen: "setup", setupError });
      }
    };

    void run();
  };

  const controller: AppController = {
    approve: () => {
      if (!cfg) {
        return;
      }

      const bb = blackboard(cfg.workspace);
      requestApproval(bb);
      store.push("info", "Approved. The current build is published at the next release point.");
      store.set({
        approvalPending: approvalPending(bb, store.getSnapshot().state?.lastApproval ?? null),
      });
    },
    continueNow: () => {
      controls?.continueNow();
    },
    defaultDirLabel: () => defaultWorkspaceLabel(),
    expandPath,
    quit: () => {
      if (!loopActive) {
        teardown();
        process.exit(0);
      }

      if (!store.getSnapshot().stopping) {
        controller.stop();

        return;
      }

      teardown();

      if (controls) {
        controls.forceQuit();
      } else {
        process.exit(130);
      }
    },
    redirect: (text: string) => {
      if (!cfg) {
        return;
      }

      const bb = blackboard(cfg.workspace);
      setDirective(bb, text);
      const directive = readDirective(bb);
      store.set({ directive });
      store.push(
        "marker",
        directive !== null && directive !== ""
          ? `⟶ directive: ${directive}`
          : "⟶ directive cleared",
      );

      if (store.getSnapshot().checkpoint) {
        controls?.continueNow();
      }
    },
    resume: () => {
      if (loopActive || !cfg) {
        return;
      }

      startRun(cfg);
    },
    say: (text, thread) => {
      if (!cfg) {
        return;
      }

      const opened = openStore(blackboard(cfg.workspace).dir);

      try {
        opened.addMessage({ author: "user", body: text, thread });
        store.set({
          project: projectView(opened, {
            limit: launch.maxThreads,
            ready: store.getSnapshot().project?.ready ?? false,
            thinking: false,
          }),
        });
      } finally {
        opened.close();
      }

      controller.resume();
    },
    stop: () => {
      if (!loopActive) {
        return;
      }

      store.set({ paused: false, stopping: true });
      controls?.gracefulStop();
    },
    stopAtRelease: () => {
      if (!loopActive) {
        return;
      }

      controls?.stopAtRelease();
    },
    submitSetup: (form: SetupForm) => {
      if (loopActive) {
        return;
      }

      const { seed } = form;
      const idea = seed.from === "description" ? seed.text.trim() : "";
      const wishlist = seed.from === "wishlist" ? seed.link.trim() : null;
      const linkProblem = wishlist === null ? null : wishlistLinkProblem(wishlist);

      if (linkProblem !== null) {
        store.set({ setupError: linkProblem });

        return;
      }

      const dir = form.dir.trim() ? expandPath(form.dir) : "";
      const retried = unstarted?.dir === dir ? unstarted.slug : undefined;
      const slug = launch.slug ?? retried ?? provisionalSlug(dir);
      const workspace = resolveWorkspace(slug, dir);
      const seeded = idea !== "" || wishlist !== null || (launch.context ?? "") !== "";

      if (!seeded && !existsSync(blackboard(workspace).state) && !hasExistingProject(workspace)) {
        store.set({
          setupError:
            "Describe the game, switch to a Steam wishlist, or point FOLDER at an existing project.",
        });

        return;
      }

      unstarted = { dir, slug };
      startRun({
        dropWishlist: retried !== undefined && wishlist === null,
        idea,
        named: launch.slug !== undefined,
        slug,
        wishlist,
        workspace,
      });
    },
    togglePause: () => {
      if (!loopActive) {
        return;
      }

      const paused = !store.getSnapshot().paused;
      store.set({ paused });

      if (paused) {
        controls?.pause();
      } else {
        controls?.resume();
      }
    },
  };

  const onSignal = () => {
    if (loopActive) {
      return;
    }

    teardown();
    process.exit(130);
  };

  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);

  const prefill: SetupForm = {
    dir: launch.dir ?? "",
    seed:
      launch.wishlist === null
        ? { from: "description", text: launch.idea }
        : { from: "wishlist", link: launch.wishlist },
  };

  const running = runApp(createApp({ controller, prefill, store }));
  app = running;
  store.subscribe(() => {
    running.redraw();
  });
  ticker = setInterval(() => {
    running.redraw();
  }, 250);
  poller = setInterval(pollBacklog, 2000);

  if (
    (launch.slug !== undefined && launch.slug !== "") ||
    (launch.dir !== undefined && launch.dir !== "")
  ) {
    controller.submitSetup(prefill);
  }
};
