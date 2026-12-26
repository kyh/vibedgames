const KEPT = "lunerfall:turning";

/** A phone or tablet held upright: the menus work so, the game does not. */
export const HELD_UPRIGHT = window.matchMedia("(orientation: portrait) and (pointer: coarse)");

/** Remember who was picked across the reload that a turned phone needs; false where nothing can be kept. */
export const keepHero = (hero: string) => {
  try {
    sessionStorage.setItem(KEPT, hero);

    return true;
  } catch {
    return false;
  }
};

/** A run was picked before this load, so the page goes straight to it. */
export const heroIsKept = () => {
  try {
    return sessionStorage.getItem(KEPT) !== null;
  } catch {
    return false;
  }
};

/** The hero picked just before the reload, told once. */
export const keptHero = () => {
  try {
    const hero = sessionStorage.getItem(KEPT);
    sessionStorage.removeItem(KEPT);

    return hero;
  } catch {
    return null;
  }
};
