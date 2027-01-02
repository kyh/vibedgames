import { z } from "zod";

import { GAME_CATEGORIES, GAME_TAGS } from "./featured-games.ts";

export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const MAX_TOTAL_SIZE = 200 * 1024 * 1024;
export const MAX_FILE_COUNT = 500;
export const MAX_SOURCE_SIZE = 60 * 1024 * 1024;

/** The largest one file of a game's source may be; Artifacts refuses a file over 32 MiB. */
export const MAX_SOURCE_FILE_SIZE = 30 * 1024 * 1024;

/** The largest body `/api/upload` takes, in bytes. */
export const MAX_UPLOAD_BODY = 100 * 1024 * 1024;

const MAX_SLUG_LENGTH = 40;

/** `slug` with `-{suffix}` on the end, cut so the whole still fits a slug, e.g. a fork's default target. */
export const suffixedSlug = (slug: string, suffix: string) =>
  `${slug.slice(0, MAX_SLUG_LENGTH - suffix.length - 1).replace(/-+$/u, "")}-${suffix}`;

const slugSchema = z
  .string()
  .min(3)
  .max(MAX_SLUG_LENGTH)
  .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/u, {
    error: "slug must be lowercase alphanumeric with hyphens",
  });

export const fileSchema = z.object({
  contentType: z.string().min(1).max(127),
  path: z
    .string()
    .min(1)
    .max(512)
    .refine((p) => !p.startsWith("/"), "path must be relative")
    .refine((p) => !p.includes(".."), "path must not contain ..")
    .describe(
      "The file's path from the game's root, e.g. `index.html` or `assets/hero.png`; no leading `/` and no `..`",
    ),
  sha256: z
    .string()
    .length(64)
    .describe("The SHA-256 of the file's bytes as 64 hex characters, as `sha256sum` prints it"),
  size: z
    .number()
    .int()
    .nonnegative()
    .max(MAX_FILE_SIZE)
    .describe(
      `The file's exact size in bytes, at most ${MAX_FILE_SIZE} (10 MB); publish checks the uploaded file has this size`,
    ),
});

export const deleteInput = z.object({
  slug: slugSchema.describe(
    "The slug of one of your games, as in its address `{slug}.vibedgames.com`; games_list lists them",
  ),
});

export const sourceInput = z.object({
  slug: slugSchema.describe(
    "The slug of the game, as in its address `{slug}.vibedgames.com`, e.g. `space-pong`: one of yours, or any game its owner made remixable",
  ),
});

export const forkInput = z.object({
  name: z
    .string()
    .max(120)
    .optional()
    .describe("The remix's display name, up to 120 characters; omit to use the original's"),
  slug: sourceInput.shape.slug,
  target: slugSchema.describe(
    "The new game's slug, which becomes yours and its address `{target}.vibedgames.com` once deployed: a free slug, e.g. `space-pong-remix`",
  ),
});

export const updateInput = z.object({
  name: z.string().max(120).optional().describe("The game's new display name; omit to keep it"),
  remixable: z
    .boolean()
    .optional()
    .describe(
      "true lets anyone read the game's source as last deployed and fork it into a game of their own; false keeps it to you. Omit to keep it",
    ),
  slug: deleteInput.shape.slug,
});

const inlineFileSchema = z.object({
  content: z.string().describe("The file's text, or with `encoding: url` a generated asset's URL"),
  contentType: z
    .string()
    .min(1)
    .max(127)
    .optional()
    .describe(
      "The MIME type to serve the file with, e.g. `text/html; charset=utf-8`; omit to infer it from the path's extension",
    ),
  encoding: z
    .enum(["utf-8", "url"])
    .default("utf-8")
    .describe(
      "How to read `content`: `utf-8` (the default) stores it as the file's text; `url` fetches it from a URL a generate tool returned (other hosts are refused), up to 10 MB a file and 32 MB a call",
    ),
  path: fileSchema.shape.path,
});

export type InlineFile = z.infer<typeof inlineFileSchema>;

const presignedFileSchema = fileSchema.extend({
  contentType: fileSchema.shape.contentType
    .optional()
    .describe(
      "The MIME type to serve the file with, and the Content-Type to PUT it with, e.g. `image/png`; omit to infer it from the path's extension",
    ),
});

export type PresignedFile = z.infer<typeof presignedFileSchema>;

export const deployInput = z.object({
  bundle: z
    .boolean()
    .default(false)
    .describe(
      "true returns `bundleUpload.url` and `bundleUpload.headers` to PUT the whole built game to as one gzipped tar, `index.html` at its root (`tar -czf game.tgz -C dist .`); a later call with `publish: true` unpacks it. The usual way in. Default false",
    ),
  deploymentId: z
    .string()
    .optional()
    .describe(
      "The `deploymentId` an earlier deploy call for this slug returned, to add files to that staged deployment or publish it; omit to stage a new one",
    ),
  files: z
    .array(inlineFileSchema)
    .max(MAX_FILE_COUNT)
    .default([])
    .describe(
      "Files sent in the call itself: text, or a generated asset's URL with `encoding: url`. A path already staged is replaced. Default none",
    ),
  name: z
    .string()
    .max(120)
    .optional()
    .describe(
      "The game's display name, up to 120 characters, e.g. `Space Pong`; omit to keep the name it has",
    ),
  presign: z
    .array(presignedFileSchema)
    .max(MAX_FILE_COUNT)
    .default([])
    .describe(
      "Files you PUT yourself: each returns a signed URL in `uploads`, valid 15 minutes, to PUT its bytes to with the `headers` given; list a file again to renew its URL. Default none",
    ),
  publish: z
    .boolean()
    .default(false)
    .describe(
      "true makes the staged deployment live at `{slug}.vibedgames.com` once this call's files are in (it needs `index.html` and every presigned file at its declared size), then removes the previous one. Default false: the files stay staged",
    ),
  slug: slugSchema.describe(
    "The game's slug, which makes its address `{slug}.vibedgames.com`: 3 to 40 lowercase letters, digits and hyphens, no hyphen at either end, e.g. `space-pong`. A new slug becomes your game, one another account owns is refused; pass the same one on every call of a deployment",
  ),
  remixable: z
    .boolean()
    .optional()
    .describe(
      "With `publish: true` only, and applied once the deploy is live: true lets anyone read this game's source and fork it, false keeps it to you. Omit to keep the game's setting (a new game starts remixable)",
    ),
  sourceArchive: z
    .object({
      bytes: z
        .number()
        .int()
        .positive()
        .max(MAX_SOURCE_SIZE)
        .describe(
          `The archive's exact size in bytes, at most ${MAX_SOURCE_SIZE} (60 MB); publish checks the upload has this size`,
        ),
      sha256: z
        .string()
        .length(64)
        .describe("The SHA-256 of the archive's bytes as 64 hex characters"),
    })
    .optional()
    .describe(
      "The project's source as a .tar.gz (what `vg deploy` packs), which you PUT to `sourceUpload.url` with `sourceUpload.headers` before publishing. Publish commits it to the game's Git history; omit it and the deployed files are committed instead",
    ),
});

const COVER_TYPES = ["video/mp4", "video/webm"] as const;

export const coverInput = z.object({
  contentType: z
    .enum(COVER_TYPES)
    .describe("What the video is, and the Content-Type to PUT it with"),
  sha256: fileSchema.shape.sha256.regex(/^[0-9a-f]+$/u),
  size: fileSchema.shape.size
    .positive()
    .describe(`The video's exact size in bytes, at most ${MAX_FILE_SIZE} (10 MB)`),
  slug: slugSchema.describe("The slug of the game, already deployed once"),
});

export const browseInput = z.object({
  category: z.enum(GAME_CATEGORIES).optional().describe("Only games in this category"),
  query: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe(
      "Words to match against a game's name, description, categories, tags and other words people search for it by",
    ),
  tag: z.enum(GAME_TAGS).optional().describe("Only games with this tag"),
});

const galleryGame = z.object({
  categories: z
    .array(z.enum(GAME_CATEGORIES))
    .describe("Every category it is in, the main one first"),
  coverUrl: z.url().describe("Landscape cover image"),
  description: z.string(),
  name: z.string(),
  playUrl: z.url().describe("Where the game runs, in the browser"),
  portraitUrl: z.url().optional().describe("Portrait cover image"),
  slug: z.string(),
  tags: z.array(z.enum(GAME_TAGS)),
});

export const browseOutput = z.object({
  galleryUrl: z.url().describe("The gallery on the website"),
  games: z.array(galleryGame),
});

export type BrowseInput = z.infer<typeof browseInput>;

export type GalleryGame = z.infer<typeof galleryGame>;

export type BrowseOutput = z.infer<typeof browseOutput>;
