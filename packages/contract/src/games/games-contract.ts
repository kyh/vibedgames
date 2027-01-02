import { z } from "zod";

import { anyAdminBase, protectedBase, publicBase, requiresScope } from "../base.ts";
import { documented } from "../openapi.ts";
import {
  browseInput,
  browseOutput,
  coverInput,
  deleteInput,
  deployInput,
  sourceInput,
} from "./games-schema.ts";

const presignedUpload = z.object({
  headers: z.object({ "content-type": z.string() }),
  url: z.string(),
});

/** What `deploy` returns: the staged deployment, its upload URLs, and once published its live URL. */
export const deployOutput = z.object({
  bundle_upload: presignedUpload.nullable(),
  deployment_id: z.string(),
  file_count: z.number().int(),
  game_id: z.string(),
  published: z.boolean(),
  source_upload: presignedUpload.nullable(),
  total_bytes: z.number().int(),
  uploads: z.array(presignedUpload.extend({ path: z.string() })),
  url: z.string().nullable(),
});

/** `deploy`'s description, shared by the API docs and the MCP tool. */
export const DEPLOY_DESCRIPTION =
  "Deploys a game. The usual way: pass `bundle: true`, PUT a gzipped tar of the built game (`tar -czf game.tgz -C dist .`, `index.html` at its root) to `bundle_upload.url` with `bundle_upload.headers`, then call again with the `deployment_id` and `publish: true`; publish unpacks it. Files can also be given one by one: `files` carries `utf-8` text, or with `encoding: url` the URL of an asset generate made, which the server fetches itself (up to 32 MB a call); `presign` takes a file's path, size and SHA-256 and returns a signed PUT URL for it in `uploads`. Upload URLs are on this server and last 15 minutes. A call without `deployment_id` stages a new deployment beside the live one; later calls pass it back to add or replace files. `publish: true` requires `index.html` and every presigned file at its declared size, makes the deployment live at `{slug}.vibedgames.com` and only then removes the previous one, so the game never goes dark mid-upload. With `source: true` publish also keeps the deployment's files as the game's forkable source (up to 64 MB); a caller with its own source archive passes `source_archive` instead and PUTs it to `source_upload.url` with `source_upload.headers` before publishing. 403 when the slug belongs to someone else.";

const deploymentSummary = z.object({
  created_at: z.date(),
  file_count: z.number().int(),
  id: z.string(),
  status: z.enum(["pending", "ready"]),
  total_bytes: z.number().int(),
});

const gameSummary = z.object({
  cover_url: z
    .url()
    .nullable()
    .describe(
      "The live deployment's cover image, its `og.jpg`, `og.png` or `og.webp`; null when it ships none",
    ),
  created_at: z.date(),
  current_deployment_id: z.string().nullable(),
  deployment: deploymentSummary.nullable(),
  id: z.string(),
  name: z.string().nullable(),
  slug: z.string(),
  updated_at: z.date(),
  user_id: z.string(),
});

/** Games: deploy one, list and delete yours, browse the site's, fetch one's source to fork. */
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
          "Takes a cover video for a game the site features: a short silent loop of play. Returns `upload`, a signed URL to PUT exactly that video to within 15 minutes, and `cover_url`, where the game's own address serves it from then on. Covers are kept apart from deployments, so a deploy never removes one, and a new video gets a new `cover_url`. Admins only.",
        errors: [403, 404],
        summary: "Upload a game's cover video",
      }),
    )
    .input(coverInput)
    .output(z.object({ cover_url: z.url(), upload: presignedUpload })),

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

  source: protectedBase
    .meta(requiresScope("games:read"))
    .meta(
      documented({
        description:
          "Returns a one-hour download URL for a game's forkable source archive. Any signed-in user may fork any game that shipped source. Backs `vg fork`.",
        errors: [404],
        summary: "Get a game's source",
      }),
    )
    .input(sourceInput)
    .output(
      z.object({
        bytes: z.number().int().nullable(),
        name: z.string().nullable(),
        slug: z.string(),
        url: z.string(),
      }),
    ),
};
