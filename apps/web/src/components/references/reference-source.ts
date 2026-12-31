import type { ListedReference } from "@repo/contract/references/references-schema";

import { ENGINE_NAMES } from "#/lib/engine-names.ts";

export const KIND_NAMES = {
  capture: "Capture",
  prefab: "Prefab",
  model: "3D model",
} satisfies Record<ListedReference["kind"], string>;

/** The engine a prefab is for, the game a capture is from, or that it is a 3D model. */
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
