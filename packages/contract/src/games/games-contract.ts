import { z } from "zod";

import { anyAdminBase, protectedBase, publicBase, requiresScope } from "../base.ts";
import { documented } from "../openapi.ts";
import {
  browseInput,
  browseOutput,
  coverInput,
  deleteInput,
  deployInput,
  forkInput,
  sourceInput,
  updateInput,
} from "./games-schema.ts";

const presignedUpload = z.object({
  headers: z.object({ "content-type": z.string() }),
  url: z.string(),
});

/** What `deploy` returns: the staged deployment, its upload URLs, and once published its live URL. */
export const deployOutput = z.object({
  bundleUpload: presignedUpload.nullable(),
  deploymentId: z.string(),
  fileCount: z.number().int(),
  gameId: z.string(),
  published: z.boolean(),
  remixable: z.boolean().describe("Whether anyone may read this game's source and fork it"),
  sourceCommit: z
    .string()
    .nullable()
    .describe("Once published, the Git commit that holds this deploy's source"),
  sourceUpload: presignedUpload.nullable(),
  totalBytes: z.number().int(),
  uploads: z.array(presignedUpload.extend({ path: z.string() })),
  url: z.string().nullable(),
});

/** `deploy`'s description, shared by the API docs and the MCP tool. */
export const DEPLOY_DESCRIPTION =
  "Deploys a game. The usual way: pass `bundle: true`, PUT a gzipped tar of the built game (`tar -czf game.tgz -C dist .`, `index.html` at its root) to `bundleUpload.url` with `bundleUpload.headers`, then call again with the `deploymentId` and `publish: true`; publish unpacks it. Files can also be given one by one: `files` carries `utf-8` text, or with `encoding: url` the URL of an asset generate made, which the server fetches itself (up to 32 MB a call); `presign` takes a file's path, size and SHA-256 and returns a signed PUT URL for it in `uploads`. Upload URLs are on this server and last 15 minutes. A call without `deploymentId` stages a new deployment beside the live one; later calls pass it back to add or replace files. `publish: true` requires `index.html` and every presigned file at its declared size, makes the deployment live at `{slug}.vibedgames.com` and only then removes the previous one, so the game never goes dark mid-upload. Every publish also commits the game's source to its Git history: the deployed files, or, from a caller with the project's own source, the `sourceArchive` it PUTs to `sourceUpload.url` with `sourceUpload.headers` before publishing. A new game is remixable, so anyone can read its source and fork it; the publish call's `remixable: false` keeps it to the owner. 403 when the slug belongs to someone else.";

const deploymentSummary = z.object({
  createdAt: z.date(),
  fileCount: z.number().int(),
  id: z.string(),
  status: z.enum(["pending", "ready"]),
  totalBytes: z.number().int(),
});

const gameSummary = z.object({
  coverUrl: z
    .url()
    .nullable()
    .describe(
      "The live deployment's cover image, its `og.jpg`, `og.png` or `og.webp`; null when it ships none",
    ),
  createdAt: z.date(),
  currentDeploymentId: z.string().nullable(),
  deployment: deploymentSummary.nullable(),
  forkedFrom: z
    .string()
    .nullable()
    .describe("The slug of the game this one was forked from, if it still exists"),
  id: z.string(),
  name: z.string().nullable(),
  remixable: z.boolean().describe("Whether anyone may read this game's source and fork it"),
  slug: z.string(),
  sourceCommit: z
    .string()
    .nullable()
    .describe("The Git commit of the source last deployed or forked"),
  updatedAt: z.date(),
  userId: z.string(),
});

/** A game's source at one commit, as `source` and `fork` return it. */
export const sourceOutput = z.object({
  commit: z.string().describe("The Git commit these files are from"),
  files: z
    .array(
      z.object({
        executable: z.boolean().describe("Whether the file is marked executable, as a script is"),
        path: z.string(),
        size: z.number().int(),
        url: z
          .string()
          .describe(
            "Downloads the file's bytes with a plain GET; a private game's URLs last an hour",
          ),
      }),
    )
    .describe("Every file at `commit`, in path order"),
  forkedFrom: z
    .string()
    .nullable()
    .describe("The slug of the game this one was forked from, if it still exists"),
  name: z.string().nullable(),
  owned: z.boolean().describe("true when the game is the caller's own"),
  remixable: z.boolean(),
  slug: z.string(),
  totalBytes: z.number().int(),
});

/** Games: deploy one, list, update and delete yours, browse the site's, read one's source and fork it. */
export const gamesContract = {
  browse: publicBase
    .meta(
      documented({
        description:
          "Browses the games on Vibedgames, as the site's gallery shows them: each with its description, categories (`shooter`, `battle`, `driving`, `sports`, `co-op`, `webcam`; a game can be in several), tags (`3d`, `multiplayer`), cover image and the URL it plays at. `query` matches words in a name, description, category or tag, and common words for a kind of game such as `fps`; `category` and `tag` keep only games with them. Hosts with MCP Apps render it as a gallery to play from.",
        summary: "Browse games",
      }),
    )
    .input(browseInput)
    .output(browseOutput),

  cover: anyAdminBase
    .meta(requiresScope("games:write"))
    .meta(
      documented({
        description:
          "Takes a cover video for a game the site features: a short silent loop of play. Returns `upload`, a signed URL to PUT exactly that video to within 15 minutes, and `coverUrl`, where the game's own address serves it from then on. Covers are kept apart from deployments, so a deploy never removes one, and a new video gets a new `coverUrl`. Admins only.",
        errors: [403, 404],
        summary: "Upload a game's cover video",
      }),
    )
    .input(coverInput)
    .output(z.object({ coverUrl: z.url(), upload: presignedUpload })),

  delete: protectedBase
    .meta(requiresScope("games:write"))
    .meta(
      documented({
        description: "Permanently deletes one of the caller's games and all of its deployed files.",
        errors: [404],
        summary: "Delete a game",
      }),
    )
    .input(deleteInput)
    .output(z.object({ success: z.literal(true) })),

  deploy: protectedBase
    .meta(requiresScope("games:write"))
    .meta(
      documented({
        description: DEPLOY_DESCRIPTION,
        errors: [403, 404],
        summary: "Deploy a game",
      }),
    )
    .input(deployInput)
    .output(deployOutput),

  list: protectedBase
    .meta(requiresScope("games:read"))
    .meta(
      documented({
        description:
          "Lists the caller's games, most recently updated first, each with its live deployment.",
        summary: "List your games",
      }),
    )
    .output(z.object({ games: z.array(gameSummary) })),

  fork: protectedBase
    .meta(requiresScope("games:write"))
    .meta(
      documented({
        description:
          "Forks a game into a new game of yours: copies the source its owner last deployed (no older history) into `target`'s own Git history, records where it came from, and returns its files to download and build on. Works on your own games and on any game its owner made remixable. The new game is remixable if the original was, and not live until you deploy it under `target`. Backs `vg fork`.",
        errors: [403, 404, 409],
        summary: "Fork a game",
      }),
    )
    .input(forkInput)
    .output(sourceOutput),

  source: publicBase
    .meta(
      documented({
        description:
          "Lists a game's source as last deployed, each file with a URL to download it. Anyone may read a remixable game's source; only its owner may read a private one. Backs `vg games source`.",
        errors: [404],
        summary: "Read a game's source",
      }),
    )
    .input(sourceInput)
    .output(sourceOutput),

  update: protectedBase
    .meta(requiresScope("games:write"))
    .meta(
      documented({
        description:
          "Changes one of your games' settings: its display name, and whether anyone may read its source and fork it (`remixable`).",
        errors: [404],
        summary: "Update a game",
      }),
    )
    .input(updateInput)
    .output(gameSummary),
};
