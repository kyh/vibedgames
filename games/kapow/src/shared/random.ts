/* oxlint-disable no-bitwise -- mulberry32 and the cell hash: int32 wraps and xor-shift mixing are the algorithm */
/** Mulberry32: a small seeded generator, the same on every client. */
export const seeded = (seed: number) => {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
};

export type Rng = ReturnType<typeof seeded>;

/** A cheap hash of two cell coordinates and a seed, for stable per-cell variety. */
export const hash2 = (x: number, y: number, seed = 0) => {
  let h = Math.imul(x, 374_761_393) + Math.imul(y, 668_265_263) + Math.imul(seed, 2_246_822_519);
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);

  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
};
