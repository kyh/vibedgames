import type { EffectSource } from "@repo/service/references/effect-source";
import { effectFiles } from "@repo/service/references/effect-source";

import { effectList } from "./effect-list.ts";

const ROOT = "../../../../references/effects/";

const code = import.meta.glob<string>("../../../../references/effects/**/*.ts", {
  eager: true,
  import: "default",
  query: "?raw",
});

const sheets = import.meta.glob<string>("../../../../references/effects/*/sheet.jpg", {
  import: "default",
  query: "?inline",
});

const sources = new Map(
  Object.entries(code).map(([path, content]) => [path.slice(ROOT.length), content]),
);

/** Every effect in `references/effects` with its code, for the API to search and hand out. */
export const effects: readonly EffectSource[] = effectList.map((effect) => ({
  ...effect,
  files: effectFiles(effect, sources),
}));

/** An effect's frame sheet as base64, for a tool result to carry; null for an id that is no effect. */
export const effectSheet = async (id: string) => {
  const inlined = await sheets[`${ROOT}${id}/sheet.jpg`]?.();

  return inlined?.split(",")[1] ?? null;
};
