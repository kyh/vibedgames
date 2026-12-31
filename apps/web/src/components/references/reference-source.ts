import type { ListedReference } from "@repo/contract/references/references-schema";

import { ENGINE_NAMES } from "#/lib/engine-names.ts";

export const KIND_NAMES = {
  clip: "Clip",
  effect: "Effect",
  model: "3D model",
} satisfies Record<ListedReference["kind"], string>;

/** The engine an effect is for, the game a clip is from, or that it is a 3D model. */
export const sourceOf = ({
  engine,
  game,
  kind,
}: Pick<ListedReference, "engine" | "game" | "kind">) => {
  if (kind === "model") {
    return KIND_NAMES.model;
  }

  return engine === null ? (game ?? "") : ENGINE_NAMES[engine];
};
