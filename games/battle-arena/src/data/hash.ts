/** Deterministic 2-int hash → [0,1). Identical on every client — scenery must
 *  never touch runtime RNG. */
export const hash2 = (a: number, b: number) => {
  // oxlint-disable-next-line no-bitwise, unicorn/prefer-math-trunc -- int32 wrap for the hash mix
  let n = (a * 374_761_393 + b * 668_265_263) | 0;
  // oxlint-disable-next-line no-bitwise -- xorshift hash mixing
  n = Math.imul(n ^ (n >>> 13), 1_274_126_177);

  // oxlint-disable-next-line no-bitwise -- xorshift mix, then uint32 wrap
  return ((n ^ (n >>> 16)) >>> 0) / 4_294_967_296;
};
