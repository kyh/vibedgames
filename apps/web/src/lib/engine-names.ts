import type { EFFECT_ENGINES } from "@repo/contract/references/references-schema";

/** How each engine writes its own name. */
export const ENGINE_NAMES = {
  phaser: "Phaser",
  three: "three.js",
} satisfies Record<(typeof EFFECT_ENGINES)[number], string>;
