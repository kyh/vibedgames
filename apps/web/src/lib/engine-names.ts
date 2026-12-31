import type { PREFAB_ENGINES } from "@repo/contract/references/references-schema";

/** How each engine writes its own name. */
export const ENGINE_NAMES = {
  phaser: "Phaser",
  three: "three.js",
} satisfies Record<(typeof PREFAB_ENGINES)[number], string>;
