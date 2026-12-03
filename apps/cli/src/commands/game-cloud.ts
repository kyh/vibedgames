import { existsSync, statSync } from "node:fs";
import path from "node:path";

import type { HOSTED_CHECKS } from "@repo/contract/asset/recipe-schema";

import { createClient } from "../lib/api.ts";
import { die, landResult, relativeHere, shipPaths, uploadArchive } from "../lib/cloud-run.ts";
import { followJob } from "../lib/recipe-job.ts";

type HostedCheck = (typeof HOSTED_CHECKS)[number];

/** A run against a built game that vibedgames can host: `vg playtest run`, or a `vg check`. */
export type GameRun = { check: HostedCheck; recipe: "check" } | { recipe: "playtest-run" };

const TARGET_FLAG = /^--(?:url|game)(?:=|$)/u;

const nameOf = (run: GameRun) =>
  run.recipe === "check" ? `vg check ${run.check}` : "vg playtest run";

const siteOf = (build: string | undefined) => {
  const folder = build ?? "dist";

  if (!existsSync(path.join(folder, "index.html"))) {
    die(
      build === undefined
        ? "On vibedgames' servers the run plays the built game: build it into dist/, or pass --build <folder with index.html>."
        : `${build} has no index.html; pass --build the folder the build wrote.`,
    );
  }

  return relativeHere(folder);
};

const canvasTarget = (run: GameRun, argv: readonly string[]) => {
  const [first, ...rest] = argv;

  if (
    run.recipe !== "check" ||
    run.check !== "canvas" ||
    first === undefined ||
    first.startsWith("-")
  ) {
    return { args: argv, build: undefined };
  }

  if (URL.canParse(first) || !existsSync(first)) {
    return die(
      `${first} is not reachable from vibedgames' servers; name the build folder instead.`,
    );
  }

  return { args: rest, build: statSync(first).isDirectory() ? first : path.dirname(first) };
};

/**
 * Runs `vg playtest run` or a `vg check` on vibedgames' servers against the built game: packs the
 * build and any file the arguments name, serves the build inside the job, prints the report, writes
 * what the run wrote back here, and exits with the run's exit code.
 */
export const runGameInCloud = async (run: GameRun, argv: readonly string[], build?: string) => {
  const target = argv.find((arg) => TARGET_FLAG.test(arg));

  if (target !== undefined) {
    die(
      `${target} is not reachable from vibedgames' servers; the run plays the build (--build, dist/ by default).`,
    );
  }

  const named = canvasTarget(run, argv);
  const site = siteOf(build ?? named.build);
  const { args, inputs } = shipPaths(named.args);
  const client = createClient();

  const archive =
    (await uploadArchive(client, [site, ...inputs])) ?? die("Nothing to send to vibedgames.");

  const input = { archive_url: archive, args, site, wait_seconds: 20 };

  const started =
    run.recipe === "check"
      ? await client.playtest.check({ ...input, check: run.check })
      : await client.playtest.run(input);

  const job = await followJob(client, started);

  if (job.status === "failed") {
    die(job.error ?? `${nameOf(run)} failed on vibedgames.`);
  }

  const result = await landResult(job, nameOf(run));
  process.exit(result.code ?? 1);
};
