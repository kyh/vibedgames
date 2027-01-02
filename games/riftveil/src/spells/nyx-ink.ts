/** Ink, blacker than any shade in the arena. */
export const ink = "#06040b";

/** Smoke that still shows its lumps in the sun. */
export const soot = "#131019";

/** The light of everything Nyx does, and the colour she is known by. */
export const violet = "#a63cff";

/** The same at its hottest: a hairline inside the violet, never a surface. */
export const lilac = "#dca8ff";

/** Smoke with that light in it. */
export const plum = "#45177a";

/** The same where it lies over much of a mark: no more than a sheen on tar. */
export const gloam = "#4a2390";

/** What is taken out of the wounded. */
export const blood = "#b5146a";

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export const smooth = (from: number, to: number, x: number) => {
  const t = clamp01((x - from) / (to - from));

  return t * t * (3 - 2 * t);
};
