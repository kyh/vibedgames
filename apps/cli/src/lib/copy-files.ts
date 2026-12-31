import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

interface SourceFile {
  content: string;
  path: string;
}

/**
 * Writes source files under `out`, keeping their folders. A file that is
 * already there and differs is the game's own by now, so it stays as it is and
 * is listed under `kept`.
 */
export const copyFiles = (files: readonly SourceFile[], out: string) => {
  const root = path.resolve(out);
  const kept: string[] = [];
  const written: string[] = [];

  for (const { content, path: name } of files) {
    const target = path.resolve(root, name);

    if (!target.startsWith(root + path.sep)) {
      throw new Error(`Refusing to write outside ${out}: ${name}`);
    }

    const shown = path.relative(process.cwd(), target);

    if (!existsSync(target)) {
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, content);
      written.push(shown);
    } else if (readFileSync(target, "utf-8") !== content) {
      kept.push(shown);
    }
  }

  return { kept, written };
};
