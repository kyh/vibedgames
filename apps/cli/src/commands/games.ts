import { defineCommand } from "citty";
import { consola } from "consola";

import type { GameFilter } from "@repo/contract/games/featured-games";
import { GAME_CATEGORIES, GAME_TAGS } from "@repo/contract/games/featured-games";

import { authErrorCode, createClient, createPublicClient } from "../lib/api.ts";
import { getToken, notLoggedIn } from "../lib/config.ts";
import { outputArgs, writeStructured } from "../lib/output.ts";
import { downloadSource } from "../lib/source-download.ts";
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

const readSource = async (slug: string, out: string | undefined) => {
  const client = (getToken() ?? "") === "" ? createPublicClient() : createClient();

  try {
    const source = await client.games.source({ slug });

    if (out !== undefined && out !== "") {
      await downloadSource(source.files, out);
    }

    return source;
  } catch (error) {
    return fail(
      `Could not read ${slug}'s source`,
      authErrorCode(error),
      error instanceof Error ? error.message : String(error),
    );
  }
};

const updateGame = async (input: {
  name: string | undefined;
  remixable: boolean | undefined;
  slug: string;
}) => {
  try {
    return await createClient().games.update(input);
  } catch (error) {
    return fail(
      `Could not update ${input.slug}`,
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
      cover_url: g.coverUrl,
      deployed_at: g.deployment?.createdAt.toISOString() ?? null,
      files: g.deployment?.fileCount ?? null,
      forked_from: g.forkedFrom,
      id: g.id,
      name: g.name,
      remixable: g.remixable,
      slug: g.slug,
      source_commit: g.sourceCommit,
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

      const tags = [
        row.remixable ? "remixable" : "private",
        row.forked_from === null ? "" : `fork of ${row.forked_from}`,
      ]
        .filter((tag) => tag !== "")
        .join(", ");

      consola.log(`${row.slug}  ${live}  (${tags})`);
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

const sourceArgs = {
  out: {
    description: "Also download every file into this directory.",
    type: "string",
  },
  slug: {
    description: "Slug of the game: yours, or any remixable game.",
    required: true,
    type: "positional",
  },
  ...outputArgs,
} as const;

const sourceCommand = defineCommand({
  args: sourceArgs,
  meta: {
    description:
      "List a game's source as last deployed, or download it with --out. Same as the games_source MCP tool.",
    name: "source",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, sourceArgs);

    const source = await readSource(args.slug, args.out);

    if (writeStructured(source, args)) {
      return;
    }

    consola.log(
      `${source.slug} @ ${source.commit.slice(0, 12)}: ${source.files.length} files, ${formatBytes(source.totalBytes)}${source.remixable ? ", remixable" : ", private"}`,
    );

    if (args.out !== undefined && args.out !== "") {
      consola.success(`Downloaded to ${args.out}`);

      return;
    }

    for (const file of source.files) {
      consola.log(`  ${file.path}`);
    }
  },
});

const updateArgs = {
  name: { description: "New display name.", type: "string" },
  remixable: {
    description: "Let anyone read the source and fork it; --no-remixable makes it private.",
    type: "boolean",
  },
  slug: {
    description: "Slug of one of your games.",
    required: true,
    type: "positional",
  },
  ...outputArgs,
} as const;

const updateCommand = defineCommand({
  args: updateArgs,
  meta: {
    description:
      "Rename one of your games, or change whether anyone may read its source and fork it. Same as the games_update MCP tool.",
    name: "update",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, updateArgs);
    requireLogin();

    const updated = await updateGame({
      name: args.name,
      remixable: args.remixable,
      slug: args.slug,
    });

    if (
      writeStructured(
        { name: updated.name, remixable: updated.remixable, slug: updated.slug },
        args,
      )
    ) {
      return;
    }

    consola.success(
      `${updated.slug}: ${updated.remixable ? "remixable — anyone can read and fork its source" : "private"}`,
    );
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
      "List, update or delete your games, read a game's source, or browse everyone's (`vg games <command> --help`).",
    name: "games",
  },
  subCommands: {
    browse: browseCommand,
    delete: deleteCommand,
    list: listCommand,
    source: sourceCommand,
    update: updateCommand,
  },
});
