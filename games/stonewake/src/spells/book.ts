import type { SpellFx } from "../fx/types.ts";
import { cael } from "./cael.ts";
import { iria } from "./iria.ts";
import { nyx } from "./nyx.ts";
import { ren } from "./ren.ts";
import { sola } from "./sola.ts";
import { varr } from "./varr.ts";

/** How every ability looks, by its kind. */
export const looks = new Map<string, SpellFx>(
  [cael, varr, iria, sola, ren, nyx].flatMap((hero) => Object.entries(hero)),
);
