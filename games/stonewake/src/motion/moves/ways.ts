/** Directions for hands, read from the body's own side: out is away from it on either hand. */
export const up = [0, 1, 0] as const;
export const down = [0, -1, 0] as const;
export const ahead = [0, 0, 1] as const;
export const back = [0, 0, -1] as const;
export const out = [1, 0, 0] as const;
export const inward = [-1, 0, 0] as const;

/** Lets the fingers follow the forearm. */
export const along = [0, 0, 0] as const;
