/** Bubble growth: opens from under half size, overshoots a touch, settles at 1. */
export const swellTo = (u: number) => {
  if (u >= 1) {
    return 1;
  }

  const k = u - 1;

  return 0.4 + 0.6 * (1 + 2.7 * k ** 3 + 1.7 * k ** 2);
};
