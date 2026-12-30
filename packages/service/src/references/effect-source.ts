import type { EffectMeta } from "@repo/contract/references/references-schema";

interface SourceFile {
  content: string;
  path: string;
}

/** One effect of `references/effects`, as the web app bundles it. */
export interface EffectSource extends EffectMeta {
  files: readonly SourceFile[];
  /** The site paths its pictures are served at. */
  imagePath: string;
  videoPath: string;
}

const SHARED_IMPORT = /from "\.\.\/(?<file>[\w-]+\.ts)"/gu;

const WARM_UP = "warm.ts";

/**
 * The files a game needs for one effect: its own folder, then the shared files
 * its code imports, and for three.js the warm-up every such effect needs.
 * `sources` maps each path under `references/effects` to its text.
 */
export const effectFiles = (
  { engine, id }: Pick<EffectMeta, "engine" | "id">,
  sources: ReadonlyMap<string, string>,
) => {
  const own = [...sources].flatMap(([path, content]) =>
    path.startsWith(`${id}/`) ? [{ content, path }] : [],
  );

  const imported = own.flatMap(({ content }) =>
    [...content.matchAll(SHARED_IMPORT)].map((match) => match.groups?.file ?? ""),
  );

  const shared = new Set(engine === "three" ? [...imported, WARM_UP] : imported);

  return [
    ...own,
    ...[...shared].toSorted().map((path) => {
      const content = sources.get(path);

      if (content === undefined) {
        throw new Error(`${id} needs references/effects/${path}, which is not there.`);
      }

      return { content, path };
    }),
  ];
};
