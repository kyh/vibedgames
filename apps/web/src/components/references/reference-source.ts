import type { ListedReference } from "@repo/contract/references/references-schema";

import { ENGINE_NAMES } from "#/lib/engine-names.ts";

export const KIND_NAMES = {
  clip: "Clip",
  effect: "Effect",
} satisfies Record<ListedReference["kind"], string>;

/** The engine an effect is for, or the game a clip is from. */
export const sourceOf = ({ engine, game }: Pick<ListedReference, "engine" | "game">) =>
  engine === null ? (game ?? "") : ENGINE_NAMES[engine];
