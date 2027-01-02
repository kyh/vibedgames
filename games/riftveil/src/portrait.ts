import { asset } from "./asset.ts";

/** The painting of a fighter, as an inline style. All six share one sheet, three to a row. */
export const painting = (hero: number) =>
  `background:url(${asset("heroes.webp")}) ${(hero % 3) * 50}% ${Math.floor(hero / 3) * 100}% / 300% 200%`;
