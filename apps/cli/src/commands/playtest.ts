import { defineCommand } from "citty";
import { consola } from "consola";

import type { JsonValue } from "../lib/types.ts";
import type { Controls } from "../lib/playtest/controls.ts";
import type { RunOptions, Session } from "../lib/playtest/run.ts";
import { authErrorCode, createClient } from "../lib/api.ts";
import { getBaseUrl, getToken, notLoggedIn } from "../lib/config.ts";
import { outputArgs, writeStructured } from "../lib/output.ts";
import { GameBrowser } from "../lib/playtest/browser.ts";
import {
  DEFAULT_PRESET,
  PRESETS,
  PRESET_NAMES,
  parseControls,
  readControlsArg,
} from "../lib/playtest/controls.ts";
import { BrokenGameError } from "../lib/playtest/broken-game-error.ts";
import { HarnessError } from "../lib/playtest/errors.ts";
import { buildReport, runInPage, verdict } from "../lib/playtest/run.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";
import { parseWhere, takeFlag, whereArg } from "../lib/where.ts";
import { ensureAgentBrowser, projectSessionId, resolveGameUrl } from "./playtest-browser.ts";
import { agentBrowserSession, hostedDecideUrl } from "../env.ts";

const HARNESS_FAILURE = 2;

const DEFAULT_TICK_MS = 150;

const runArgs = {
  build: {
    description:
      "With `--where cloud`: the built game's folder (with index.html) to play; dist/ by default.",
    type: "string",
  },
  controls: {
    description: `Control scheme: a preset (${PRESET_NAMES.join(", ")}) or a JSON file. Default: the game's window.__GAME_PLAYTEST__ if it publishes one, else ${DEFAULT_PRESET}.`,
    type: "string",
  },
  expectProgress: {
    description: "Assert the objective advances (score rises) during the run.",
    type: "boolean",
  },
  game: {
    description:
      "Deployed game to playtest, by slug, opened with ?test=1 (mutually exclusive with --url). With no slug, the one in vibedgames.json.",
    type: "string",
  },
  goal: {
    description:
      "What the playtester is trying to do — what wins, what kills, which way is progress. Overrides the scheme's goal.",
    type: "string",
  },
  headed: { description: "Show the browser.", type: "boolean" },
  keepOpen: { description: "Leave the page open afterwards.", type: "boolean" },
  minDisplacement: {
    description:
      "Per-decision movement that proves input works, in the units of the game's player.x/y (default 5 — pixels; a game in world units needs far less). Overrides the scheme's.",
    type: "string",
  },
  model: { default: "jev-latest", description: "Decision model id.", type: "string" },
  out: {
    description: "Save a picture of the game as play starts to this PNG.",
    type: "string",
  },
  pinMove: {
    description:
      "Hold this one move for the whole run and never call the model — for tuning a reflex deterministically, for free. The report's decisions are then yours, not the model's.",
    type: "string",
  },
  seed: { default: "12345", description: "Seed for the game's RNG.", type: "string" },
  tickMs: {
    default: String(DEFAULT_TICK_MS),
    description: `Minimum time each decision's inputs stay held (ms). The default caps the playtester near a fast player's cadence; 0 = as fast as decisions arrive.`,
    type: "string",
  },
  ticks: { default: "60", description: "Decisions to make.", type: "string" },
  url: {
    description: "Where the game is served (mutually exclusive with --game).",
    type: "string",
  },
  ...outputArgs,
  where: {
    ...whereArg.where,
    description: "auto and local drive a browser here. Use cloud to upload and play a build.",
  },
} as const;

interface ParsedArgs {
  controls?: string;
  expectProgress?: boolean;
  game?: string;
  goal?: string;
  headed?: boolean;
  keepOpen?: boolean;
  minDisplacement?: string;
  model: string;
  out?: string;
  pinMove?: string;
  seed: string;
  tickMs: string;
  ticks: string;
  url?: string;
}

const numberArg = (raw: string, flag: string, check: (n: number) => boolean, hint: string) => {
  const value = raw.trim() === "" ? Number.NaN : Number(raw);

  if (!check(value)) {
    throw new HarnessError(`\`${flag}\` must be ${hint}.`);
  }

  return value;
};

interface Settings {
  explicitControls: Controls | null;
  expectProgress: boolean;
  goal: string | null;
  headed: boolean;
  keepOpen: boolean;
  minDisplacement: number | null;
  model: string;
  out: string | null;
  pinMove: string | null;
  seed: number;
  target: string;
  tickMs: number;
  ticks: number;
  url: string;
}

const isFilled = (value: string | undefined) => value !== undefined && value !== "";

const assertOneTarget = (args: ParsedArgs) => {
  if (!isFilled(args.url) && args.game === undefined) {
    throw new HarnessError(
      "Pass --url <url>, --game <slug> or --where cloud to have a model play the game, or a browser step such as `vg playtest open <url>`.",
    );
  }

  if (isFilled(args.url) && args.game !== undefined) {
    throw new HarnessError("Pass either --url or --game, not both.");
  }
};

const deployedUrl = (slug: string) => {
  const url = new URL(resolveGameUrl(slug === "" ? null : slug));
  url.searchParams.set("test", "1");

  return url.href;
};

const settingsFrom = (args: ParsedArgs) => {
  assertOneTarget(args);
  const url = args.game === undefined ? (args.url ?? "") : deployedUrl(args.game);

  if (args.goal !== undefined && args.goal.trim() === "") {
    throw new HarnessError("`--goal` must not be empty.");
  }

  if (args.out?.trim() === "") {
    throw new HarnessError("`--out` must not be empty.");
  }

  if (args.model.trim() === "") {
    throw new HarnessError("`--model` must not be empty.");
  }

  return {
    expectProgress: args.expectProgress === true,
    explicitControls: args.controls === undefined ? null : readControlsArg(args.controls),
    goal: args.goal ?? null,
    headed: args.headed === true,
    keepOpen: args.keepOpen === true,
    minDisplacement:
      args.minDisplacement === undefined
        ? null
        : numberArg(
            args.minDisplacement,
            "--min-displacement",
            (n) => Number.isFinite(n) && n > 0,
            "a positive number",
          ),
    model: args.model,
    out: args.out ?? null,
    pinMove: args.pinMove ?? null,
    seed: numberArg(args.seed, "--seed", Number.isFinite, "a finite number"),
    target: isFilled(args.game) ? `game:${args.game ?? ""}` : url,
    tickMs: numberArg(
      args.tickMs,
      "--tick-ms",
      (n) => Number.isFinite(n) && n >= 0 && n <= 5000,
      "between 0 and 5000 milliseconds",
    ),
    ticks: numberArg(
      args.ticks,
      "--ticks",
      (n) => Number.isInteger(n) && n > 0,
      "a positive integer",
    ),
    url,
  };
};

const chooseControls = (settings: Settings, manifest: JsonValue | null) => {
  const controls: Controls | null | undefined =
    settings.explicitControls ??
    (manifest === null
      ? PRESETS.get(DEFAULT_PRESET)
      : parseControls(manifest, "window.__GAME_PLAYTEST__"));

  if (!controls) {
    throw new HarnessError("no control scheme available.");
  }

  return {
    ...controls,
    goal: settings.goal ?? controls.goal,
    minDisplacement: settings.minDisplacement ?? controls.minDisplacement,
  };
};

const isLoopback = (url: string) => {
  const host = URL.canParse(url) ? new URL(url).hostname : null;

  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
};

const assertReachable = (gameUrl: string) => {
  if (isLoopback(getBaseUrl()) && !isLoopback(gameUrl)) {
    throw new HarnessError(
      `the game at ${gameUrl} is a public page and the API (${getBaseUrl()}) is on localhost — the browser blocks that request. Serve the game locally, or point VG_API_URL at a deployed API.`,
    );
  }
};

const mintSession: () => Promise<Session> = async () => {
  const hosted = hostedDecideUrl();

  if (hosted !== undefined) {
    return { decideUrl: hosted, token: "hosted" };
  }

  try {
    const { token } = await createClient().playtest.session();

    return { decideUrl: new URL("/api/playtest/decide", getBaseUrl()).toString(), token };
  } catch (error) {
    const code = authErrorCode(error);

    if (code === "UNAUTHORIZED" || code === "FORBIDDEN") {
      throw new HarnessError(
        "Not authenticated. Run `vg login`, or check your VG_TOKEN / API key.",
      );
    }

    throw new HarnessError(
      `couldn't start a playtest session: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
};

const summarize = (
  report: ReturnType<typeof buildReport>,
  failures: string[],
  warnings: string[],
) => {
  const rate = report.decisionsPerSecond === null ? "" : ` at ${report.decisionsPerSecond}/s`;
  consola.log(
    `The model made ${report.ticksRun} decisions${rate} (mean ${report.model.meanDecisionMs ?? "?"} ms each) on ${report.target}`,
  );
  consola.log(
    `  frames +${report.framesAdvanced}  moved ${report.distanceTravelled} (peak ${report.maxTickDisplacement}/tick)  score ${report.scoreBefore} → ${report.scoreAfter}  stuck ${report.stuckTicks} (longest run ${report.longestStuckRun})`,
  );

  const moves = Object.entries(report.decisions.moves)
    .map(([label, count]) => `${label}×${count}`)
    .join(" ");

  const { progress } = report.decisions;
  const judged = progress === null ? "n/a" : `${progress.first} → ${progress.last}`;
  consola.log(
    `  moves: ${moves || "none"}  confidence ${report.decisions.meanConfidence ?? "n/a"}  progress ${judged}  tokens ${report.model.inputTokens}`,
  );

  for (const warning of warnings) {
    consola.warn(warning);
  }

  if (failures.length > 0) {
    consola.error(`FAILED — ${failures.join("; ")}`);
  } else {
    consola.success("PASSED");
  }
};

export const playtestCommand = defineCommand({
  args: runArgs,
  meta: {
    description:
      "Have a model play the game (`--url`, `--game` or `--where cloud`) and report how it went. Fails at once on a blank screen or an uncaught error. Reads the game's diagnostics each tick, decides what to hold, drives real input. Requires vg login or VG_TOKEN and the diagnostics contract (see the playtest skill). `--where cloud` plays the built game (`--build`, dist/ by default) on Vibedgames' servers instead of a browser here. A verb first drives the browser one step by hand instead: `vg playtest open <url>`, `click`, `keydown`, `eval`, `screenshot`, `diff` and more (`vg playtest skills get core --full` lists them, `vg playtest <verb> --help` explains one).",
    name: "playtest",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, runArgs);

    const where = parseWhere(args.where, (message) => {
      consola.error(message);
      process.exit(HARNESS_FAILURE);
    });

    if (where === "cloud") {
      const { runGameInCloud } = await import("./game-cloud.ts");
      const { rest } = takeFlag(takeFlag(rawArgs, "--where").rest, "--build");
      await runGameInCloud(rest, args.build);

      return;
    }

    let settings: Settings;

    try {
      settings = settingsFrom(args);
    } catch (error) {
      consola.error(error instanceof Error ? error.message : String(error));
      process.exit(HARNESS_FAILURE);
    }

    if ((getToken() ?? "") === "" && hostedDecideUrl() === undefined) {
      consola.warn(notLoggedIn());
      process.exit(1);
    }

    const { bin } = ensureAgentBrowser();
    const browser = new GameBrowser(bin, agentBrowserSession() ?? projectSessionId());

    for (const signal of ["SIGINT", "SIGTERM"] as const) {
      process.on(signal, () => {
        browser.stopAgent();
        process.exit(HARNESS_FAILURE);
      });
    }

    let opts: RunOptions;
    let payload: ReturnType<typeof buildReport> & { failures: string[]; warnings: string[] };

    try {
      assertReachable(settings.url);
      const session = await mintSession();

      const launched = browser.launch({
        headed: settings.headed,
        seed: settings.seed,
        url: settings.url,
      });

      const pictureWarning = await browser.assertAlive(settings.out);
      const controls = chooseControls(settings, launched.manifest);

      if (settings.pinMove !== null && !Object.hasOwn(controls.move, settings.pinMove)) {
        throw new HarnessError(
          `--pin-move ${settings.pinMove} is not a move in this scheme — those are ${Object.keys(controls.move).join(", ")}.`,
        );
      }

      opts = {
        controls,
        expectProgress: settings.expectProgress,
        model: settings.model,
        pinMove: settings.pinMove,
        tickMs: settings.tickMs,
        ticks: settings.ticks,
      };
      const run = await runInPage(browser, opts, session);

      const report = buildReport(opts, {
        before: launched.before,
        consoleErrors: browser.consoleErrors(),
        gpu: browser.gpuInfo(),
        pageErrors: browser.pageErrors(),
        run,
        seed: settings.seed,
        seedApplied: launched.seedApplied,
        target: settings.target,
      });

      const { failures, warnings } = verdict(report, opts);

      payload = {
        ...report,
        failures,
        warnings: pictureWarning === null ? warnings : [pictureWarning, ...warnings],
      };
    } catch (error) {
      browser.stopAgent();
      const message = error instanceof Error ? error.message : String(error);

      if (error instanceof BrokenGameError) {
        if (
          !writeStructured({ failures: [message], target: settings.target, warnings: [] }, args)
        ) {
          consola.error(`FAILED — ${message}`);
        }

        process.exit(1);
      }

      consola.error(
        error instanceof HarnessError ? message : `playtest harness failed: ${message}`,
      );
      process.exit(HARNESS_FAILURE);
    }

    if (!settings.keepOpen) {
      browser.close();
    }

    if (!writeStructured(payload, args)) {
      summarize(payload, payload.failures, payload.warnings);
    }

    if (payload.failures.length > 0) {
      process.exit(1);
    }
  },
});
