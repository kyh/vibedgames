import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { path } from "./node-path.ts";

import { bestEffort } from "./best-effort.ts";
import { xdgCacheHome } from "./env.ts";
import { repeatWhile } from "./repeat-while.ts";
import { storeGames, tagNames } from "./steam-store.ts";
import type { StoreGame, StoreMedia } from "./steam-store.ts";
import { saveTrailer } from "./steam-trailer.ts";
import { refusal, steamRequest } from "./steam-web.ts";
import type { SteamOptions } from "./steam-web.ts";

const MAX_FILE_BYTES = 30_000_000;
const DOWNLOADS_AT_ONCE = 6;

const sharedLibrary = () =>
  path.join(xdgCacheHome() ?? path.join(homedir(), ".cache"), "vg", "factory", "steam");

/**
 * Where a game's store media is on this computer. Every factory shares it, so a game is
 * downloaded once however many games it inspires.
 */
export const libraryDir = (appid: number, library = sharedLibrary()) =>
  path.join(library, String(appid));

const complete = (dir: string) => existsSync(path.join(dir, "game.md"));

const download = async ({ file, url }: StoreMedia, dir: string, options: SteamOptions) => {
  const response = await steamRequest(url, options);

  if (response.status === 404 || response.status === 403) {
    return false;
  }

  if (!response.ok) {
    throw refusal(response.status);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());

  if (
    !(response.headers.get("content-type") ?? "").startsWith("image/jpeg") ||
    bytes.length === 0 ||
    bytes.length > MAX_FILE_BYTES
  ) {
    return false;
  }

  writeFileSync(path.join(dir, file), bytes);

  return true;
};

const downloadAll = async (media: StoreMedia[], dir: string, options: SteamOptions) => {
  const queue = [...media];
  const saved = new Set<string>();

  const worker = async () => {
    const next = queue.shift();

    if (next === undefined) {
      return;
    }

    try {
      if (await download(next, dir, options)) {
        saved.add(next.file);
      }
    } catch (error) {
      queue.splice(0);

      throw error;
    }

    await worker();
  };

  await Promise.all(Array.from({ length: DOWNLOADS_AT_ONCE }, worker));

  return media.filter((entry) => saved.has(entry.file));
};

const downloadTrailers = async (trailers: StoreMedia[], dir: string, options: SteamOptions) => {
  const lines: string[] = [];

  await repeatWhile(async (round) => {
    const trailer = trailers[round];

    if (trailer === undefined) {
      return false;
    }

    const { about, file, url } = trailer;
    const saved = await saveTrailer(url, path.join(dir, file), options);

    if (saved !== null) {
      lines.push(
        `- ${file}: the full trailer "${about}", ${saved.seconds} seconds. For stills across it: --frames ${saved.frames.join(",")}`,
      );
    }

    return true;
  });

  return lines;
};

const page = (game: StoreGame, files: string[], tags: string[]) => `# ${game.name}

https://store.steampowered.com/app/${game.appid}

Pitch: ${game.pitch || "none"}
Tags: ${tags.join(", ") || "none"}

Files beside this one:

${files.join("\n")}
`;

/**
 * Makes sure a game's store media is in the shared library, and returns its folder: `game.md`
 * with the pitch and tags, key art, screenshots and full trailers. A pull that fails or is
 * aborted leaves nothing behind.
 */
export const pullGame = async (
  appid: number,
  { library, ...options }: SteamOptions & { library?: string } = {},
) => {
  const dir = libraryDir(appid, library);

  if (complete(dir)) {
    return dir;
  }

  const [game] = await storeGames([appid], options);

  if (game === undefined) {
    throw new Error(`Steam no longer shows the game https://store.steampowered.com/app/${appid}.`);
  }

  const tags = await tagNames(game.tagIds, options);
  const staged = `${dir}.${randomUUID()}.partial`;

  mkdirSync(staged, { recursive: true });

  try {
    const media = await downloadAll(game.media, staged, options);
    const images = media.map(({ about, file }) => `- ${file}: ${about}`);
    const trailers = await downloadTrailers(game.trailers, staged, options);

    writeFileSync(path.join(staged, "game.md"), page(game, [...images, ...trailers], tags));

    bestEffort(() => {
      renameSync(staged, dir);
    });
  } finally {
    rmSync(staged, { force: true, recursive: true });
  }

  if (!complete(dir)) {
    throw new Error(`Could not save the game's media to ${dir}.`);
  }

  return dir;
};
