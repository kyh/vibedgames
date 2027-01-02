import { existsSync } from "node:fs";
import path from "node:path";

import { createClient } from "../lib/api.ts";
import { die, landResult, relativeHere, shipPaths, uploadArchive } from "../lib/cloud-run.ts";
import { followJob } from "../lib/recipe-job.ts";

const TARGET_FLAG = /^--(?:url|game)(?:=|$)/u;

const siteOf = (build: string | undefined) => {
  const folder = build ?? "dist";

  if (!existsSync(path.join(folder, "index.html"))) {
    die(
      build === undefined
        ? "On Vibedgames' servers the run plays the built game: build it into dist/, or pass --build <folder with index.html>."
        : `${build} has no index.html; pass --build the folder the build wrote.`,
    );
  }

  return relativeHere(folder);
};

/**
 * Runs `vg playtest run` on Vibedgames' servers against the built game: packs the
 * build and any file the arguments name, serves the build inside the job, prints the report, writes
 * what the run wrote back here, and exits with the run's exit code.
 */
export const runGameInCloud = async (argv: readonly string[], build?: string) => {
  const target = argv.find((arg) => TARGET_FLAG.test(arg));

  if (target !== undefined) {
    die(
      `${target} is not reachable from Vibedgames' servers; the run plays the build (--build, dist/ by default).`,
    );
  }

  const site = siteOf(build);
  const { args, inputs } = shipPaths(argv);
  const client = createClient();

  const archive =
    (await uploadArchive(client, [site, ...inputs])) ?? die("Nothing to send to Vibedgames.");

  const input = { archive_url: archive, args, site, wait_seconds: 20 };

  const started = await client.playtest.run(input);

  const job = await followJob(client, started);

  if (job.status === "failed") {
    die(job.error ?? "vg playtest run failed on Vibedgames.");
  }

  const result = await landResult(job, "vg playtest run");
  process.exit(result.code ?? 1);
};
