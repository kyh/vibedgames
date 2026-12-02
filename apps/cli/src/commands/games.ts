import { defineCommand } from "citty";
import { consola } from "consola";

import { GAME_TAGS } from "@repo/contract/games/featured-games";

import { authErrorCode, createClient, createPublicClient } from "../lib/api.ts";
import { getToken } from "../lib/config.ts";
import { outputArgs, writeStructured } from "../lib/output.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";

const requireLogin = () => {
  if ((getToken() ?? "") === "") {
    consola.warn("Not logged in. Run `vg login` to authenticate.");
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

const browseGames = async (query: string | undefined, tag?: (typeof GAME_TAGS)[number]) => {
  try {
    return await createPublicClient().games.browse({ query, tag });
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
      await createClient().games.delete({ gameId: game.id });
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

const browseArgs = {
  query: {
    description: "Words to match against a game's name, description and tags.",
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
      "Browse the games on vibedgames, for inspiration or to fork (no login needed). Same as the games_browse MCP tool.",
    name: "browse",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, browseArgs);
    const tag = GAME_TAGS.find((known) => known === args.tag);

    if (args.tag !== undefined && args.tag !== "" && tag === undefined) {
      consola.error(`--tag: expected one of ${GAME_TAGS.join(", ")}, got "${args.tag}".`);
      process.exit(2);
    }

    const result = await browseGames(args.query, tag);

    if (writeStructured(result, args)) {
      return;
    }

    if (result.games.length === 0) {
      consola.log(`No games match. See them all at ${result.galleryUrl}`);

      return;
    }

    for (const game of result.games) {
      const tags = game.tags.length > 0 ? ` [${game.tags.join(", ")}]` : "";
      consola.log(`${game.slug}${tags}  ${game.playUrl}\n  ${game.description}`);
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
    description: "List or delete your games, or browse everyone's (`vg games <command> --help`).",
    name: "games",
  },
  subCommands: {
    browse: browseCommand,
    delete: deleteCommand,
    list: listCommand,
  },
});
