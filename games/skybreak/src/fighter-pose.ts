import { move } from "./sim.ts";
import type { Fighter } from "./types.ts";

export type Joint = [number, number];

interface Pose {
  hips: Joint;
  lean: number;
  tilt: number;
  roll: number;
  left: Joint;
  right: Joint;
  back: Joint;
  front: Joint;
}

const between = (a: Joint, b: Joint, t: number) =>
  [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] satisfies Joint;

const blend = (a: Pose, b: Pose, t: number) => ({
  back: between(a.back, b.back, t),
  front: between(a.front, b.front, t),
  hips: between(a.hips, b.hips, t),
  lean: a.lean + (b.lean - a.lean) * t,
  left: between(a.left, b.left, t),
  right: between(a.right, b.right, t),
  roll: a.roll + (b.roll - a.roll) * t,
  tilt: a.tilt + (b.tilt - a.tilt) * t,
});

const ready = (f: Fighter, tick: number) => {
  const bob = 1.8 * Math.sin(tick * 0.11 + f.facing);
  const wide = f.hero === "bao" ? 5 : 0;
  const guard = f.hero === "yuna" ? 8 : 0;

  return {
    back: [-22 - wide, -7],
    front: [19 + wide, -7],
    hips: [-3, -26 + bob],
    lean: 0.16 + bob / 65,
    left: [-23 - wide + guard, -36 - guard + 1.3 * bob],
    right: [40 + wide, -48 + bob * 1.8],
    roll: 0,
    tilt: bob / 70,
  } satisfies Pose;
};

const run = (f: Fighter) => {
  const phase = f.frame * 0.4;
  const step = Math.cos(phase);
  const lift = Math.sin(phase);

  return {
    back: [-11 - step * 32, -7 - Math.max(0, -lift) * 18],
    front: [-11 + step * 32, -7 - Math.max(0, lift) * 18],
    hips: [-6, -22 - Math.abs(step) * 5],
    lean: 0.72,
    left: [-step * 42, -32 - 11 * step * step - 3 * step],
    right: [3 + step * 42, -35 - 12 * step * step - 3 * step],
    roll: 0,
    tilt: 0.14 + lift * step * 0.14,
  } satisfies Pose;
};

const leap = (f: Fighter) => {
  const rise = Math.min(1, Math.max(0, 0.4 - f.vy / 18));

  return {
    back: [-18 - rise * 12, -5 - rise * 7],
    front: [20, -9 - rise * 16],
    hips: [-2, -25],
    lean: 0.36 * rise - 0.14,
    left: [-41, -54 + rise * 19],
    right: [38 + rise * 2, -50 - rise * 23],
    roll: 0,
    tilt: 0.24 - rise * 0.48,
  } satisfies Pose;
};

const dodge = (base: Pose, f: Fighter) => {
  const phase = Math.min(1, f.frame / (move(f.hero, "dodge").duration - 1));
  const tuck = Math.min(1, 6 * phase, 6 * (1 - phase));

  const pose = blend(
    base,
    {
      back: [-20, -21],
      front: [10, -20],
      hips: [-8, -28],
      lean: 0.74,
      left: [-5, -27],
      right: [19, -41],
      roll: 0,
      tilt: 0.8,
    },
    tuck,
  );

  pose.roll = Math.PI * 2 * (phase - Math.sin(2 * Math.PI * phase) / 7);

  return pose;
};

const hurt = (base: Pose, f: Fighter) =>
  blend(
    base,
    {
      ...base,
      back: [-12, -5],
      front: [32, -17],
      hips: [4, -23],
      lean: -0.73,
      left: [-49, -58],
      right: [30, -32],
      roll: f.grounded ? 0 : -0.32,
      tilt: -0.6,
    },
    Math.min(1, (1 + f.stun) / 6),
  );

const special = (base: Pose, f: Fighter, reach: number) => {
  switch (f.hero) {
    case "kiro": {
      return {
        ...base,
        back: [-43, -20],
        front: [13, -14],
        hips: [-11, -27],
        lean: 1.04,
        left: [-47, -33],
        right: [reach, -43],
        tilt: 0.2,
      } satisfies Pose;
    }

    case "bao": {
      return {
        ...base,
        back: [-25, -7],
        front: [26, -7],
        hips: [-3, -17],
        lean: 0.37,
        left: [-40, -15],
        right: [42, -15],
        tilt: 0.21,
      } satisfies Pose;
    }

    case "kage": {
      return {
        ...base,
        back: [-28, -7],
        hips: [-6, -24],
        lean: 0.24,
        left: [20, -37],
        right: [44, -50],
        tilt: -0.1,
      } satisfies Pose;
    }

    case "yuna": {
      const punch = (Math.min(f.frame, 14) - 4) / 5;
      const wave = Math.cos(Math.PI * punch);

      return {
        ...base,
        back: [-25, -7],
        front: [28, -7],
        hips: [4, -25],
        lean: 0.41,
        left: [22 - wave * (reach - 30), -40 - 5 * Math.sin(punch)],
        right: [31 + wave * (reach - 31), -49 - 6 * Math.cos(punch)],
        tilt: 0.13,
      } satisfies Pose;
    }

    default: {
      return base;
    }
  }
};

const smash = (base: Pose, f: Fighter) => {
  if (f.smashDir < 0) {
    return {
      ...base,
      hips: [0, -33],
      lean: -0.12,
      left: [-39, -95],
      right: [34, -104],
      tilt: -0.44,
    } satisfies Pose;
  }

  if (f.smashDir > 0) {
    return {
      ...base,
      back: [-36, -9],
      front: [38, -9],
      hips: [-4, -17],
      lean: 0.43,
      left: [-32, -19],
      right: [46, -18],
      tilt: 0.32,
    } satisfies Pose;
  }

  return {
    ...base,
    back: [-28, -9],
    front: [35, -7],
    hips: [12, -22],
    lean: 0.82,
    left: [65, -29],
    right: [86, -48],
    tilt: 0.16,
  } satisfies Pose;
};

const strike = (base: Pose, f: Fighter, reach: number) => {
  switch (f.action) {
    case "smash": {
      return smash(base, f);
    }

    case "grab": {
      return {
        ...base,
        hips: [6, -24],
        lean: 0.53,
        left: [48, -36],
        right: [54, -59],
        tilt: -0.14,
      } satisfies Pose;
    }

    case "up":
    case "recovery": {
      return {
        ...base,
        front: f.grounded ? base.front : [13, -27],
        hips: [-5, -31],
        lean: -0.28,
        left: [-29, -31],
        right: [25, -Math.max(103, reach - 7)],
        tilt: -0.45,
      } satisfies Pose;
    }

    case "down": {
      return {
        ...base,
        back: [-19, -7],
        front: [reach - 23, f.grounded ? -15 : 12],
        hips: [8, -18],
        lean: -0.78,
        left: [-42, -18],
        right: [31, -35],
        tilt: 0.19,
      } satisfies Pose;
    }

    case "special": {
      return special(base, f, reach);
    }

    default: {
      return {
        ...base,
        back: [-23, -7],
        front: [24, -7],
        hips: [6, -23],
        lean: 0.54,
        left: [-19, -30],
        right: [reach, -48],
        tilt: 0.16,
      } satisfies Pose;
    }
  }
};

const windUp = (f: Fighter, base: Pose) => {
  const wind: Pose = {
    ...base,
    hips: [-10, -19],
    lean: -0.22,
    left: [-39, -47],
    right: [19, -42],
    tilt: 0.13,
  };

  if (f.action === "smash") {
    wind.hips = [-8, -17];
    wind.lean = f.smashDir === 0 ? -0.69 : 0.18;
    wind.left = [-36, f.smashDir > 0 ? -81 : -30];
    wind.right = [34, f.smashDir > 0 ? -90 : -28];
    wind.tilt = f.smashDir * 0.27;
  } else if (f.action === "special" && f.hero === "bao") {
    wind.lean = -0.1;
    wind.left = [-41, -87];
    wind.right = [41, -87];
  } else if (f.action === "up") {
    wind.lean = 0.48;
    wind.hips = [0, -16];
    wind.right = [32, -22];
    wind.tilt = -0.26;
  } else if (f.action === "down") {
    wind.lean = 0.33;
    wind.front = [22, -23];
    wind.left = [-23, -22];
    wind.right = [37, -40];
  }

  return wind;
};

const followThrough = (pose: Pose, f: Fighter, amount: number) => {
  if (f.action === "grab" && f.hit) {
    pose.left[1] -= amount * 26;
    pose.right[0] += amount * 22;
    pose.right[1] -= amount * 21;
    pose.tilt -= amount * 0.2;
  } else if (f.action === "smash") {
    pose.lean -= amount * 0.18;
    pose.tilt -= amount * 0.2;
    pose.left[0] -= amount * (f.smashDir === 0 ? 5 : 17);
    pose.right[0] += amount * 12;
    pose.right[1] -= amount * (f.smashDir > 0 ? 0 : 16);
  } else if (f.action === "attack") {
    pose.right[1] -= 9 * amount;
    pose.lean += 0.14 * amount;
    pose.tilt -= 0.11 * amount;
  } else if (f.action === "up" || f.action === "recovery") {
    pose.right[0] -= 18 * amount;
    pose.lean -= 0.2 * amount;
    pose.tilt -= 0.13 * amount;
  } else if (f.action === "down") {
    pose.front[1] += (f.grounded ? -7 : 23) * amount;
    pose.tilt += 0.22 * amount;
  }

  if (!f.grounded && f.action !== "special") {
    pose.back = [-21, -12];

    if (f.action === "attack") {
      pose.front = [20, -24];
    }
  }
};

const swing = (f: Fighter, base: Pose) => {
  const { startup, active, duration, reach } = move(f.hero, f.action);
  const extended = strike(base, f, Math.max(50, reach - 30));

  if (f.frame < startup) {
    const wind = windUp(f, base);
    const anticipation = Math.max(1, startup - 2);

    if (f.frame <= anticipation) {
      return blend(base, wind, f.frame / anticipation);
    }

    return blend(wind, extended, 0.52);
  }

  followThrough(extended, f, Math.min(1, (f.frame - startup) / active));
  const elapsed = f.frame - startup - active;
  const release = Math.min(1, Math.max(0, elapsed / Math.max(1, duration - startup - active)));

  return blend(extended, base, release * release * (3 - 2 * release));
};

export const poseFor = (f: Fighter, tick: number) => {
  const base = f.grounded ? ready(f, tick) : leap(f);

  switch (f.action) {
    case "run": {
      return run(f);
    }

    case "hurt": {
      return hurt(base, f);
    }

    case "dodge": {
      return dodge(base, f);
    }

    case "shield": {
      return {
        ...base,
        hips: [-4, -19],
        lean: 0.17,
        left: [18, -45],
        right: [37, -62],
        tilt: 0.14,
      } satisfies Pose;
    }

    case "grab":
    case "smash":
    case "attack":
    case "down":
    case "up":
    case "special":
    case "recovery": {
      return swing(f, base);
    }

    default: {
      return base;
    }
  }
};
