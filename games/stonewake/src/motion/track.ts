type Triple = readonly [number, number, number];

/** One hand: see `Grasp` in limbs.ts. Whatever a key leaves out passes through it. */
interface HandKey {
  reach?: Triple;
  palm?: Triple;
  point?: Triple;
  elbow?: number;
  /** 0 open, 1 a fist. */
  grip?: number;
}

/** One foot, in leg lengths from the middle of the body: to the left and ahead. */
interface FootKey {
  at?: readonly [number, number];
  /** Degrees it points to the left. */
  yaw?: number;
  /** Degrees the heel is raised over the ball. */
  heel?: number;
  /** How far the ball is off the floor. */
  lift?: number;
}

/** A moment of a move that is drawn by hand. Angles in degrees. */
export interface Key {
  /** -1 is the start of the cast and 0 the release. From there on it counts seconds. */
  t: number;
  /** Where the hips go, in leg lengths: left, up, ahead. */
  hips?: Triple;
  /** Pitch forward, turn to the left, tip to the right. */
  pelvis?: Triple;
  spine?: Triple;
  /** The head, away from where the fighter aims. */
  look?: Triple;
  left?: HandKey;
  right?: HandKey;
  /** Both hands, mirrored. */
  hands?: HandKey;
  leftFoot?: FootKey;
  rightFoot?: FootKey;
  /** 1 when hands and feet go with the body, as in a tumble, instead of with the aim. */
  loose?: number;
  /** Turns the whole body, legs too, to the left. A move that turns ends on a full turn. */
  spin?: number;
}

const names = [
  ...["hips", "pelvis", "spine", "look"].flatMap((n) => [`${n}0`, `${n}1`, `${n}2`]),
  ...["left", "right"].flatMap((n) => [
    ...["reach", "palm", "point"].flatMap((p) => [`${n}${p}0`, `${n}${p}1`, `${n}${p}2`]),
    `${n}elbow`,
    `${n}grip`,
  ]),
  ...["leftFoot", "rightFoot"].flatMap((n) => [
    `${n}x`,
    `${n}z`,
    `${n}yaw`,
    `${n}heel`,
    `${n}lift`,
  ]),
  "loose",
  "spin",
];

export const size = names.length;

/** Where each part of a stance starts in its list of numbers. */
export const slot = {
  hips: 0,
  pelvis: 3,
  spine: 6,
  look: 9,
  Left: 12,
  Right: 23,
  LeftFoot: 34,
  RightFoot: 39,
  loose: 44,
  spin: 45,
} as const;

const spread = (key: Key) => {
  const found = new Map<string, number>();

  const triple = (name: string, value: Triple | undefined) => {
    for (const [i, v] of (value ?? []).entries()) {
      found.set(`${name}${i}`, v);
    }
  };

  const single = (name: string, value: number | undefined) => {
    if (value !== undefined) {
      found.set(name, value);
    }
  };

  triple("hips", key.hips);
  triple("pelvis", key.pelvis);
  triple("spine", key.spine);
  triple("look", key.look);
  single("loose", key.loose);
  single("spin", key.spin);

  for (const side of ["left", "right"] as const) {
    const hand = { ...key.hands, ...key[side] };
    triple(`${side}reach`, hand.reach);
    triple(`${side}palm`, hand.palm);
    triple(`${side}point`, hand.point);
    single(`${side}elbow`, hand.elbow);
    single(`${side}grip`, hand.grip);
    const foot = key[`${side}Foot`];
    single(`${side}Footx`, foot?.at?.[0]);
    single(`${side}Footz`, foot?.at?.[1]);
    single(`${side}Footyaw`, foot?.yaw);
    single(`${side}Footheel`, foot?.heel);
    single(`${side}Footlift`, foot?.lift);
  }

  return found;
};

const slopes = (times: number[], values: number[]) =>
  values.map((v, i) => {
    const before = values[i - 1];
    const after = values[i + 1];
    const t = times[i] ?? 0;

    if (before === undefined || after === undefined) {
      return 0;
    }

    const h = t - (times[i - 1] ?? 0);
    const k = (times[i + 1] ?? 0) - t;
    const a = (v - before) / h;
    const b = (after - v) / k;

    return a * b <= 0 ? 0 : (3 * (h + k)) / ((2 * k + h) / a + (k + 2 * h) / b);
  });

/** Compiles keys into one smooth curve for each number of a stance. */
export const compile = (keys: readonly Key[], windup: number) => {
  const tracks = names.map(() => ({ times: [0], values: [0], slopes: [0] }));
  const last = keys.at(-1)?.t ?? 0;

  const spreads = keys.map((key) => ({
    time: key.t < 0 ? (key.t + 1) * windup : key.t + windup,
    found: spread(key),
  }));

  for (const [n, name] of names.entries()) {
    const own = spreads.filter(({ found }) => found.has(name));

    if (own.length > 0) {
      const times = own.map(({ time }) => time);
      const values = own.map(({ found }) => found.get(name) ?? 0);
      tracks[n] = { times, values, slopes: slopes(times, values) };
    }
  }

  return {
    seconds: last + windup,
    read(seconds: number, out: Float64Array) {
      for (const [n, track] of tracks.entries()) {
        const { times, values } = track;
        let i = times.length - 1;

        while (i > 0 && (times[i] ?? 0) > seconds) {
          i -= 1;
        }

        const from = values[i] ?? 0;
        const t = times[i] ?? 0;
        const next = times[i + 1];

        if (next === undefined || seconds <= t) {
          out[n] = from;
          continue;
        }

        const to = values[i + 1] ?? 0;
        const h = next - t;
        const u = (seconds - t) / h;
        const w = u * u * (3 - 2 * u);
        const s = track.slopes[i] ?? 0;
        const e = track.slopes[i + 1] ?? 0;
        out[n] = from + (to - from) * w + h * u * (1 - u) * (s * (1 - u) - e * u);
      }
    },
  };
};

export type Track = ReturnType<typeof compile>;
