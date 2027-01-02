import { parseJson } from "@repo/contract/json";
import { suffixedSlug } from "@repo/contract/games/games-schema";
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { defineCommand } from "citty";
import { consola } from "consola";

import { createClient } from "../lib/api.ts";
import { SLUG_RE } from "../lib/config-file.ts";
import { isJsonOutput, outputArgs, writeStructured } from "../lib/output.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";
import { downloadSource } from "../lib/source-download.ts";
import { isJsonObject } from "../lib/types.ts";
import type { JsonValue } from "../lib/types.ts";

const forkArgs = {
  force: {
    default: false,
    description: "Overwrite the target directory if it exists.",
    type: "boolean",
  },
  name: {
    description: "Display name for the fork (defaults to the original's).",
    type: "string",
  },
  slug: {
    description: "Slug of the game to fork (e.g. kapow): yours, or any remixable game.",
    required: true,
    type: "positional",
  },
  target: {
    description: "Slug of your new game, and the directory it lands in. Defaults to <slug>-fork.",
    required: false,
    type: "positional",
  },
  ...outputArgs,
} as const;

const rewritePackageName = (dir: string, slug: string) => {
  const pkgPath = path.resolve(dir, "package.json");

  if (!existsSync(pkgPath)) {
    return;
  }

  try {
    const pkg: JsonValue = parseJson(readFileSync(pkgPath, "utf-8"));

    if (!isJsonObject(pkg)) {
      throw new Error("package.json is not a JSON object");
    }

    pkg.name = slug;
    delete pkg.repository;
    delete pkg.bugs;
    delete pkg.homepage;
    writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  } catch (error) {
    consola.warn(
      `Could not rewrite package.json name: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
};

export const forkCommand = defineCommand({
  args: forkArgs,
  meta: {
    description:
      "Fork a game into a new game of yours: copies its shared source into the new game's own Git history and downloads it into ./<target>. Same as the fork MCP tool.",
    name: "fork",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, forkArgs);

    const source = args.slug.trim().toLowerCase();
    const target = (args.target ?? suffixedSlug(source, "fork")).trim().toLowerCase();

    if (!SLUG_RE.test(target)) {
      consola.error(`Invalid target slug "${target}". Use lowercase letters, digits, and hyphens.`);
      process.exit(1);
    }

    const dir = path.resolve(process.cwd(), target);

    if (existsSync(dir) && !args.force) {
      consola.error(
        `Directory ${dir} already exists. Pass --force to overwrite, or pick another target.`,
      );
      process.exit(1);
    }

    const client = createClient();

    if (!isJsonOutput(args) && (args.field === undefined || args.field === "")) {
      consola.start(`Forking ${source} into ${target}`);
    }

    const staging = mkdtempSync(path.join(path.dirname(dir), `.${target}-`));

    let forked;

    try {
      forked = await client.games.fork({ name: args.name, slug: source, target });
      await downloadSource(forked.files, staging);
    } catch (error) {
      rmSync(staging, { force: true, recursive: true });
      consola.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    }

    const name = forked.name ?? target.replaceAll("-", " ");
    writeFileSync(
      path.resolve(staging, "vibedgames.json"),
      `${JSON.stringify({ name, slug: target }, null, 2)}\n`,
    );
    rewritePackageName(staging, target);

    if (existsSync(dir)) {
      if (!args.force) {
        rmSync(staging, { force: true, recursive: true });
        consola.error(
          `Directory ${dir} appeared while forking. The fork ${target} exists; run this again with another directory or --force to download it.`,
        );
        process.exit(1);
      }

      rmSync(dir, { force: true, recursive: true });
    }

    renameSync(staging, dir);

    if (
      writeStructured(
        {
          commit: forked.commit,
          dir,
          files: forked.files.length,
          forkedFrom: source,
          slug: target,
        },
        args,
      )
    ) {
      return;
    }

    consola.success(`Forked ${source} → ${target}`);
    consola.log(`  ${dir}`);
    consola.log("");
    consola.info("Next steps:");
    consola.log(`  cd ${target}`);
    consola.log("  npm install");
    consola.log("  npm run dev");
    consola.log(`  # then: npm run build && vg deploy  → ${target}.vibedgames.com`);
  },
});
