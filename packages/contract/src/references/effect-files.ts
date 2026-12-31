import type { EffectMeta } from "./references-schema.ts";

interface SourceFile {
  content: string;
  path: string;
}

const RELATIVE_IMPORT = /(?:from|import)\s*\(?\s*["'](?<to>\.{1,2}\/[^"']+)["']/gu;

const WARM_UP = "warm.ts";

const folderOf = (path: string) => path.split("/").slice(0, -1);

const resolve = (from: string, to: string) => {
  const parts = folderOf(from);

  for (const part of to.split("/")) {
    if (part === "..") {
      parts.pop();
    } else if (part !== ".") {
      parts.push(part);
    }
  }

  return parts.join("/");
};

const importsOf = ({ content, path }: SourceFile) =>
  Array.from(content.matchAll(RELATIVE_IMPORT), (match) => resolve(path, match.groups?.to ?? ""));

/** The file an effect's code starts at. */
export const effectEntry = (id: string) => `${id}/${id}.ts`;

/**
 * The files a game needs for one effect: its entry, everything that imports,
 * and for three.js the warm-up every such effect needs. `read` gives a file's
 * text by its path beside the effect's folder, or null when there is none.
 */
export const effectFiles = (
  { engine, id }: Pick<EffectMeta, "engine" | "id">,
  read: (path: string) => string | null,
) => {
  const found = new Map<string, SourceFile>();
  const wanted = engine === "three" ? [effectEntry(id), WARM_UP] : [effectEntry(id)];

  for (const path of wanted) {
    if (!found.has(path)) {
      const content = read(path);

      if (content === null) {
        throw new Error(`${id} needs ${path}, which is not there.`);
      }

      const file = { content, path };
      found.set(path, file);
      wanted.push(...importsOf(file));
    }
  }

  return [...found.values()];
};
