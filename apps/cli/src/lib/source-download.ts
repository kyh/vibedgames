import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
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

/** Downloads every file into `dir`, keeping its path, a few at a time. */
export const downloadSource = async (files: readonly SourceFileLink[], dir: string) => {
  const queue = [...files];

  const worker = async () => {
    const file = queue.shift();

    if (!file) {
      return;
    }

    const target = sourceTarget(dir, file.path);

    if (target === null) {
      throw new Error(`Refusing to write "${file.path}" outside ${dir}.`);
    }

    const res = await fetch(file.url);

    if (!res.ok) {
      throw new Error(`Downloading ${file.path} failed: ${res.status} ${res.statusText}`);
    }

    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, Buffer.from(await res.arrayBuffer()));

    if (file.executable) {
      chmodSync(target, 0o755);
    }

    await worker();
  };

  await Promise.all(Array.from({ length: Math.min(PARALLEL, files.length) }, worker));
};
