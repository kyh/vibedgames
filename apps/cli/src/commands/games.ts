import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { defineCommand } from "citty";
import { consola } from "consola";

import type { GameFilter } from "@repo/contract/games/featured-games";
import { contentTypeForPath } from "@repo/contract/games/content-types";
import { GAME_CATEGORIES, GAME_TAGS } from "@repo/contract/games/featured-games";

import { authErrorCode, createClient, createPublicClient } from "../lib/api.ts";
import { findProjectRoot, readProjectConfig, writeCoverUrl } from "../lib/config-file.ts";
import { getToken, notLoggedIn } from "../lib/config.ts";
import { outputArgs, writeStructured } from "../lib/output.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";

const requireLogin = () => {
  if ((getToken() ?? "") === "") {
    consola.warn(notLoggedIn());
    process.exit(1);
  }
};

const fail = (doing: string, code: string | null, message: string): never => {
  if (code === "UNAUTHORIZED") {
    consola.warn("Not authenticated. Run `vg login`, or check your VG_TOKEN / API key.");
  } else {
    consola.error(`${doing}: ${message}`);
  }

  process.exit(1);
};

const listGames = async () => {
  try {
    const { games } = await createClient().games.list();

    return games;
  } catch (error) {
    return fail(
      "Could not list your games",
      authErrorCode(error),
      error instanceof Error ? error.message : String(error),
    );
  }
};

const browseGames = async (filter: GameFilter) => {
  try {
    return await createPublicClient().games.browse(filter);
  } catch (error) {
    return fail(
      "Could not browse games",
      authErrorCode(error),
      error instanceof Error ? error.message : String(error),
    );
  }
};

const formatBytes = (n: number) => {
  if (n < 1024 * 1024) {
    return `${(n / 1024).toFixed(1)} KB`;
  }

  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

const listArgs = { ...outputArgs } as const;

const listCommand = defineCommand({
  args: listArgs,
  meta: {
    description: "List your games and their live deployments.",
    name: "list",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, listArgs);
    requireLogin();
    const games = await listGames();

    const rows = games.map((g) => ({
      bytes: g.deployment?.totalBytes ?? null,
      deployed_at: g.deployment?.createdAt.toISOString() ?? null,
      files: g.deployment?.fileCount ?? null,
      id: g.id,
      name: g.name,
      slug: g.slug,
      status: g.deployment?.status ?? null,
    }));

    if (writeStructured({ games: rows }, args)) {
      return;
    }

    if (rows.length === 0) {
      consola.log(
        "No games yet. Ship one with `vg deploy`; `vg games browse` shows what others made.",
      );

      return;
    }

    for (const row of rows) {
      const live =
        row.files === null || row.bytes === null
          ? "not deployed"
          : `${row.files} files, ${formatBytes(row.bytes)}, ${row.deployed_at ?? ""}`;

      consola.log(`${row.slug}  ${live}`);
    }
  },
});

const coverArgs = {
  dir: {
    default: ".",
    description: "The project (the folder holding vibedgames.json).",
    type: "string",
  },
  file: {
    description: "The video: MP4 or WebM, silent, 16:9, up to 10 MB.",
    required: true,
    type: "positional",
  },
  ...outputArgs,
} as const;

const videoType = (file: string) => {
  const type = contentTypeForPath(file);

  if (type !== "video/mp4" && type !== "video/webm") {
    consola.error(`${file} is not an MP4 or WebM video.`);
    process.exit(2);
  }

  return type;
};

const projectOf = (dir: string) => {
  const root = findProjectRoot(dir);
  const config = readProjectConfig(dir);

  if (root === null || config === null) {
    consola.error(`No vibedgames.json at or above ${dir}: deploy the game first, or pass --dir.`);
    process.exit(1);
  }

  return { root, slug: config.slug };
};

const coverCommand = defineCommand({
  args: coverArgs,
  meta: {
    description:
      "Upload a game's cover video and save its address as coverUrl in vibedgames.json. The video itself stays out of git, and no deploy removes it.",
    name: "cover",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, coverArgs);
    requireLogin();

    const contentType = videoType(args.file);

    try {
      const { root, slug } = projectOf(args.dir);
      const body = readFileSync(args.file);

      const { coverUrl, upload } = await createClient().games.cover({
        contentType,
        sha256: createHash("sha256").update(body).digest("hex"),
        size: body.byteLength,
        slug,
      });

      const response = await fetch(upload.url, { body, headers: upload.headers, method: "PUT" });

      if (!response.ok) {
        throw new Error(`the upload answered ${response.status} ${response.statusText}`);
      }

      writeCoverUrl(root, coverUrl);

      if (!writeStructured({ cover_url: coverUrl, slug }, args)) {
        consola.success(`${slug}: saved coverUrl in vibedgames.json`);
        consola.log(`  ${coverUrl}`);
      }
    } catch (error) {
      fail(
        "Could not upload the cover",
        authErrorCode(error),
        error instanceof Error ? error.message : String(error),
      );
    }
  },
});

const deleteArgs = {
  slug: {
    description: "Slug of the game to delete.",
    required: true,
    type: "positional",
  },
  yes: {
    description: "Delete without asking. Required when there is no TTY (e.g. a coding agent).",
    type: "boolean",
  },
  ...outputArgs,
} as const;

const deleteCommand = defineCommand({
  args: deleteArgs,
  meta: {
    description: "Permanently delete one of your games and all of its deployed files.",
    name: "delete",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, deleteArgs);
    requireLogin();
    const games = await listGames();
    const game = games.find((g) => g.slug === args.slug);

    if (!game) {
      consola.error(`You have no game "${args.slug}". List yours with \`vg games list\`.`);
      process.exit(1);
    }

    if (args.yes !== true) {
      if (!process.stdin.isTTY) {
        consola.error(`Deleting is permanent: pass --yes to delete ${args.slug}.`);
        process.exit(2);
      }

      const confirmed = await consola.prompt(
        `Permanently delete ${args.slug} and all of its files?`,
        { type: "confirm" },
      );

      if (!confirmed) {
        consola.info("Nothing deleted.");

        return;
      }
    }

    try {
      await createClient().games.delete({ slug: game.slug });
    } catch (error) {
      fail(
        `Could not delete ${args.slug}`,
        authErrorCode(error),
        error instanceof Error ? error.message : String(error),
      );
    }

    if (writeStructured({ deleted: true, slug: args.slug }, args)) {
      return;
    }

    consola.success(`Deleted ${args.slug}.`);
  },
});

const oneOf = <T extends string>(flag: string, known: readonly T[], value: string | undefined) => {
  const match = known.find((option) => option === value);

  if (value !== undefined && value !== "" && match === undefined) {
    consola.error(`--${flag}: expected one of ${known.join(", ")}, got "${value}".`);
    process.exit(2);
  }

  return match;
};

const browseArgs = {
  category: {
    description: `Only games in this category: ${GAME_CATEGORIES.join(", ")}.`,
    type: "string",
  },
  query: {
    description:
      "Words to match against a game's name, description, categories, tags and other words people search for it by.",
    required: false,
    type: "positional",
  },
  tag: { description: `Only games with this tag: ${GAME_TAGS.join(", ")}.`, type: "string" },
  ...outputArgs,
} as const;

const browseCommand = defineCommand({
  args: browseArgs,
  meta: {
    description:
      "Browse the games on Vibedgames, for inspiration or to fork (no login needed). Same as the games_browse MCP tool.",
    name: "browse",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, browseArgs);

    const result = await browseGames({
      category: oneOf("category", GAME_CATEGORIES, args.category),
      query: args.query,
      tag: oneOf("tag", GAME_TAGS, args.tag),
    });

    if (writeStructured(result, args)) {
      return;
    }

    if (result.games.length === 0) {
      consola.log(`No games match. See them all at ${result.galleryUrl}`);

      return;
    }

    for (const game of result.games) {
      const labels = [...game.categories, ...game.tags].join(", ");
      consola.log(`${game.slug} [${labels}]  ${game.playUrl}\n  ${game.description}`);
    }
  },
});

/**
 * `vg games`: the `games.*` API procedures, one subcommand each, and the
 * `games_*` MCP tools. `vg deploy` and `vg fork` are the other two, kept
 * top-level because they are the verbs an agent reaches for.
 */
export const gamesCommand = defineCommand({
  meta: {
    description:
      "List or delete your games, give one a cover video, or browse everyone's (`vg games <command> --help`).",
    name: "games",
  },
  subCommands: {
    browse: browseCommand,
    cover: coverCommand,
    delete: deleteCommand,
    list: listCommand,
  },
});
