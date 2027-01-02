const modulus = 2_147_483_647;

/** The same sequence on every machine, so the baked shade fits the stones it was baked for. */
export const randomFrom = (seed: number) => {
  let state = (seed * 48_271 + 11) % modulus;

  return () => {
    state = (state * 48_271) % modulus;

    return state / modulus;
  };
};
