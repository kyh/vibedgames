import { suffixedSlug } from "@repo/contract/games/games-schema";

/** Text files over this many bytes are offered as a download instead of shown. */
export const MAX_PREVIEW_BYTES = 512 * 1024;

const IMAGE_RE = /\.(?:avif|gif|jpe?g|png|webp)$/iu;

/** Whether the source endpoint serves `path` as an image a page may show inline. */
export const isImagePath = (path: string) => IMAGE_RE.test(path);

export const formatSize = (bytes: number) => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/** The `vg` command that forks `slug` into a new game of the caller's. */
export const forkCommand = (slug: string) => `vg fork ${slug} ${suffixedSlug(slug, "remix")}`;

/** What to paste into a coding agent to remix `slug`. */
export const forkPrompt = (slug: string) =>
  `Read https://www.vibedgames.com/install, then fork the Vibedgames game "${slug}" into a game of mine (\`${forkCommand(slug)}\`, or the fork tool) and help me remix it.`;
