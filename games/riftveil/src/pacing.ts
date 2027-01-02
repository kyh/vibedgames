const scales = [1, 1, 0.86, 0.73];

/** Sacrifice the second camera before reducing scene resolution. Never resize the HUD. */
export const frameBudget = () => {
  let tier = 0;
  let samples = 0;
  let elapsed = 0;
  let late = 0;
  let headroom = 0;
  let cooldown = 0;

  const clear = () => {
    samples = 0;
    elapsed = 0;
    late = 0;
    headroom = 0;
    cooldown = 0;
  };

  return {
    get mirror() {
      return tier === 0;
    },
    get overloaded() {
      return tier === scales.length - 1;
    },
    get scale() {
      return scales[tier] ?? 1;
    },
    clear,
    sample(seconds: number) {
      if (!(seconds > 0) || seconds > 0.25) {
        clear();

        return;
      }

      if (cooldown > 0) {
        cooldown -= seconds;

        return;
      }

      elapsed += Math.min(seconds, 0.064);
      samples += 1;
      late += Number(seconds > 0.022);

      if (elapsed < 0.38 || samples < 6) {
        return;
      }

      const interval = elapsed / samples;
      const old = tier;
      headroom = interval < 0.019 ? headroom + elapsed : 0;

      if (late >= 6 && interval > 0.046) {
        tier = 3;
      } else if (late >= 6 && interval > 0.024 && tier < 2) {
        tier += 1;
      } else if (headroom > 3 && tier > 0) {
        tier -= 1;
      }

      if (old !== tier) {
        headroom = 0;
        cooldown = 0.65;
      }

      elapsed = 0;
      samples = 0;
      late = 0;
    },
  };
};
