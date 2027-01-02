import { existsSync, lstatSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";

const PARALLEL = 8;

/** A file of a game's source, as `games.source` and `games.fork` list it. */
export interface SourceFileLink {
  executable: boolean;
  path: string;
  url: string;
}

/** Where `file` lands under `dir`; null for a path that would leave it. */
export const sourceTarget = (dir: string, filePath: string) => {
  const target = path.resolve(dir, filePath);

  return target.startsWith(`${path.resolve(dir)}${path.sep}`) ? target : null;
};

const isInside = (root: string, candidate: string) =>
  candidate === root || candidate.startsWith(`${root}${path.sep}`);

/**
 * Makes `file`'s folders under `dir` and returns where to write it; null when
 * a symlink already in `dir` would carry the write outside it.
 */
export const prepareSourceTarget = (dir: string, filePath: string) => {
  const target = sourceTarget(dir, filePath);

  if (target === null) {
    return null;
  }

  const root = realpathSync(dir);
  let existing = path.dirname(target);

  while (!existsSync(existing)) {
    existing = path.dirname(existing);
  }

  if (!isInside(root, realpathSync(existing))) {
    return null;
  }

  mkdirSync(path.dirname(target), { recursive: true });

  return lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink() === true ? null : target;
};

/** Downloads every file into `dir`, keeping its path, a few at a time. */
export const downloadSource = async (files: readonly SourceFileLink[], dir: string) => {
  mkdirSync(dir, { recursive: true });
  const queue = [...files];

  const worker = async () => {
    const file = queue.shift();

    if (!file) {
      return;
    }

    const target = prepareSourceTarget(dir, file.path);

    if (target === null) {
      throw new Error(`Refusing to write "${file.path}" outside ${dir}.`);
    }

    const res = await fetch(file.url);

    if (!res.ok) {
      throw new Error(`Downloading ${file.path} failed: ${res.status} ${res.statusText}`);
    }

    writeFileSync(target, Buffer.from(await res.arrayBuffer()), {
      mode: file.executable ? 0o777 : 0o666,
    });
    await worker();
  };

  await Promise.all(Array.from({ length: Math.min(PARALLEL, files.length) }, worker));
};
