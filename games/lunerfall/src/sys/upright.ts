const KEPT = "lunerfall:turning";

/** A phone or tablet held upright: the menus work so, the game does not. */
export const HELD_UPRIGHT = window.matchMedia("(orientation: portrait) and (pointer: coarse)");

/** Remember who was picked across the reload that a turned phone may need; `null` forgets. */
export const keepHero = (hero: string | null) => {
  try {
    if (hero === null) {
      sessionStorage.removeItem(KEPT);
    } else {
      sessionStorage.setItem(KEPT, hero);
    }
  } catch {
    console.warn("no session storage: the hero must be picked again after turning");
  }
};

/** The hero picked just before the phone was turned, told once. */
export const keptHero = () => {
  try {
    const hero = sessionStorage.getItem(KEPT);
    sessionStorage.removeItem(KEPT);

    return hero;
  } catch {
    return null;
  }
};
