import { statSync } from "node:fs";
import path from "node:path";

import type { RecipeInput } from "@repo/contract/asset/recipe-schema";
import { CLOUD_DECIDE_URL } from "@repo/contract/asset/recipe-schema";

import type { RecipeContext, RecipeOutcome } from "../recipe.ts";
import { ensureDir, insideDir, one, RecipeError, snapshotFiles } from "../recipe.ts";
import { failureText, returnWritten, runVg, unpackArchive } from "../vg-run.ts";
import { serveDir } from "./serve-dir.ts";
import { decideUrlOverride } from "../env.ts";

type GameParams = Pick<RecipeInput<"playtest-run">, "args" | "site">;

const TARGET_FLAG = /^--(?:url|game)(?:=|$)/u;

const withPlaytestHooks = (served: string) => {
  const url = new URL(served);
  url.searchParams.set("test", "1");

  return url.href;
};

const siteOf = (dir: string, site: string) => {
  const root = site === "." ? dir : insideDir(dir, site);

  if (statSync(path.join(root, "index.html"), { throwIfNoEntry: false })?.isFile() !== true) {
    throw new RecipeError(
      `No index.html at ${site} in archive_url; pack the built game (e.g. \`tar -czf game.tgz -C dist .\`) or point \`site\` at its folder.`,
    );
  }

  return root;
};

const runGame = async (
  ctx: RecipeContext<GameParams>,
  command: (url: string) => readonly string[],
) => {
  const target = ctx.params.args.find((arg) => TARGET_FLAG.test(arg));

  if (target !== undefined) {
    throw new RecipeError(
      `${target} cannot be used here: the run plays the built game in archive_url, served inside the job.`,
    );
  }

  const dir = ensureDir(path.join(ctx.work, "run"));
  await unpackArchive(ctx, one(ctx.files, "archive_url"), dir);
  const site = await serveDir(siteOf(dir, ctx.params.site));
  const before = snapshotFiles(dir);
  const argv = [...command(withPlaytestHooks(site.url)), ...ctx.params.args];

  const env = {
    VG_AGENT_BROWSER_BIN: ctx.tools.agentBrowser,
    VG_PLAYTEST_DECIDE_URL: decideUrlOverride() ?? CLOUD_DECIDE_URL,
    VG_RENDER_MODULES: ctx.tools.renderModules,
  };

  try {
    const printed = await runVg(ctx, { argv, cwd: dir, env });

    if (printed.code !== 0 && printed.code !== 1) {
      throw new RecipeError(`vg ${argv.slice(0, 2).join(" ")} failed:\n${failureText(printed)}`);
    }

    return {
      outputs: [],
      result: {
        code: printed.code,
        files: returnWritten(ctx, dir, before),
        passed: printed.code === 0,
        stderr: printed.stderr,
        stdout: printed.stdout,
      },
    } satisfies RecipeOutcome;
  } finally {
    site.close();
  }
};

/** `vg playtest run` against the uploaded build. */
export const playtestRun = async (ctx: RecipeContext<RecipeInput<"playtest-run">>) =>
  await runGame(ctx, (url) => ["playtest", "run", "--url", url]);

/** `vg playtest canvas` against the uploaded build. */
export const playtestCanvas = async (ctx: RecipeContext<RecipeInput<"playtest-canvas">>) =>
  await runGame(ctx, (url) => ["playtest", "canvas", url]);

/** `vg playtest scripted` against the uploaded build. */
export const playtestScripted = async (ctx: RecipeContext<RecipeInput<"playtest-scripted">>) =>
  await runGame(ctx, (url) => ["playtest", "scripted", "--url", url]);
