import type * as THREE from "three";

import { PIECE_KINDS, TIERS } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import { isWall } from "../sim/piece.ts";
import { TOYS, WALLS, clapper } from "./toys.ts";

const CUTS = new Map<string, () => THREE.BufferGeometry>();

for (const [kind, cut] of WALLS) {
  for (let tier = 1; tier <= TIERS; tier += 1) {
    for (const wear of [0, 1, 2] as const) {
      CUTS.set(`${kind}${tier}${wear}`, () => cut(tier, wear, false));
    }

    CUTS.set(`${kind}${tier}0b`, () => cut(tier, 0, true));
  }
}

for (const kind of PIECE_KINDS) {
  if (!isWall(kind)) {
    CUTS.set(`${kind}0`, () => TOYS[kind]());
  }
}

CUTS.set("keep1", () => TOYS.keep(1));

CUTS.set("keep2", () => TOYS.keep(2));

CUTS.set("clapper", clapper);

/** Every cut a fort piece can wear: `<kind><layers><wear>` for a wall, `<kind><wear>` for the rest. */
export const CUT_KEYS: readonly string[] = [...CUTS.keys()];

const made = new Map<string, THREE.BufferGeometry>();

/** One cut's painted geometry, made the first time anything asks for it. */
export const cutOf = (key: string) => {
  const cut = made.get(key) ?? CUTS.get(key)?.();

  if (cut) {
    made.set(key, cut);
  }

  return cut;
};

/** A whole piece as it is first built: in the field, as a ghost, on a card. */
export const stampOf = (kind: PieceKind) =>
  cutOf(isWall(kind) ? `${kind}10` : `${kind}0`) ?? TOYS[kind]();
