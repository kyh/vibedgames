/** Ink, blacker than any shade in the arena. */
export const ink = "#06040b";

/** Smoke that still shows its lumps in the sun. */
export const soot = "#131019";

/** The pale edge of everything Nyx makes: moon, beak and blade. */
export const bone = "#f3e7cd";

/** The dusk on the edge of a shadow. Only ever a thin line. */
export const dusk = "#8f6bff";

/** The same where it lies over much of a mark: no more than a sheen on tar. */
export const gloam = "#3d3260";

/** What is taken out of the wounded. */
export const blood = "#8a1024";

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export const smooth = (from: number, to: number, x: number) => {
  const t = clamp01((x - from) / (to - from));

  return t * t * (3 - 2 * t);
};
