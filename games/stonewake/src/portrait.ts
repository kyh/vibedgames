import { asset } from "./asset.ts";
import { heroFor } from "./heroes.ts";

/**
 * The painting of a fighter, as an inline style, over the fighter's own color until the sheet is there.
 * All six share one sheet, three to a row.
 */
export const painting = (hero: number) =>
  `background:url(${asset("heroes.webp")}) ${(hero % 3) * 50}% ${Math.floor(hero / 3) * 100}% / 300% 200% ${heroFor(hero).color}`;

/** The same painting cut to the face, in a circle. */
export const face = (hero: number) =>
  `<span class="face" aria-hidden="true"><i style="${painting(hero)}"></i></span>`;

const sheet = new Image();

const preload = () => {
  sheet.fetchPriority = "low";
  sheet.src = asset("heroes.webp");
};

if (document.readyState === "complete") {
  preload();
} else {
  addEventListener("load", preload, { once: true });
}
