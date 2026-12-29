import { contactWindows } from "./contacts.ts";

export type Point = readonly [number, number, number];

export type Rotation = readonly [number, number, number, number];

export interface Pose {
  rotations?: Record<string, Rotation>;
  angles?: Record<string, number>;
  points?: Record<string, Point>;
  travel?: Point;
  frame?: string | number;
}

export interface Profile {
  loop?: boolean;
  gait?: { speed: number; cadence: number; stride: number; lean: number };
  feet?: string[];
  contactHeight?: number;
  contacts?: Record<string, readonly (readonly [number, number])[]>;
  limits?: Record<string, readonly [number, number]>;
  slideMeters?: number;
  snapDegreesPerSecond?: number;
  seamDegrees?: number;
  /** Fixed limit in °/s. Left out, the seam is held to the clip's own fastest changes. */
  seamVelocity?: number;
}

export interface Finding {
  check: string;
  status: "pass" | "fail" | "unavailable" | "warning";
  detail: string;
  time?: number;
  joint?: string;
  measured?: number;
  limit?: number;
}

export const guidance = [
  "Research locomotion biomechanics and record reference footage or sources before generating keyframes.",
  "Specify cadence in steps/min, stride length in metres, speed and torso lean for each gait.",
  "Define rig-specific joint rotation limits, including wrist deviation and elbow flexion.",
  "Use IK to lock stance feet to the support surface and hip-driven FK for leg recovery.",
  "Counter-rotate pelvis and torso and stabilize the head.",
  "Offset shoulder, elbow and wrist timing for follow-through.",
  "Check planted foot sliding, joint snapping and loop continuity. Review the poses and the gameplay camera before accepting a change.",
];

const groundPoint = (sample: Pose | undefined, joint: string) => {
  const p = sample?.points?.[joint];
  const offset = sample?.travel ?? [0, 0, 0];

  if (!p) {
    return null;
  }

  return [p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]] satisfies Point;
};

export const angle = (a: Rotation, b: Rotation) => {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];

  return (
    (360 / Math.PI) * Math.acos(Math.min(1, Math.abs(dot) / (Math.hypot(...a) * Math.hypot(...b))))
  );
};

const SEAM_VELOCITY_FLOOR = 120;

const SEAM_VELOCITY_RATIO = 1.5;

const angularVelocity = ([x, y, z, w]: Rotation, [a, b, c, d]: Rotation, dt: number) => {
  const axis = [
    w * a - x * d - y * c + z * b,
    w * b - y * d - z * a + x * c,
    w * c - z * d - x * b + y * a,
  ];

  const dot = x * a + y * b + z * c + w * d;
  const length = Math.hypot(...axis);
  const degrees = (360 / Math.PI) * Math.atan2(length, Math.abs(dot));
  const scale = (dot < 0 ? -degrees : degrees) / (dt * (length || 1));

  return axis.map((n) => n * scale);
};

const sharpestTurn = (samples: readonly Pose[], joint: string, dt: number) => {
  const velocities = samples.slice(1).map((sample, i) => {
    const from = samples[i]?.rotations?.[joint];
    const to = sample.rotations?.[joint];

    return from && to ? angularVelocity(from, to, dt) : null;
  });

  let sharpest = 0;

  for (const [i, before] of velocities.entries()) {
    const after = velocities[i + 2];

    if (before && after) {
      const change = after.map((v, axis) => v - (before[axis] ?? 0));
      sharpest = Math.max(sharpest, Math.hypot(...change));
    }
  }

  return sharpest;
};

export const analyzePoses = (samples: readonly Pose[], duration: number, profile: Profile = {}) => {
  const findings: Finding[] = [];
  const dt = duration / (samples.length - 1);

  if (!(dt > 0 && Number.isFinite(dt))) {
    throw new Error("Expected at least two poses and a positive duration");
  }

  for (const threshold of [
    profile.slideMeters,
    profile.snapDegreesPerSecond,
    profile.seamDegrees,
    profile.seamVelocity,
    profile.contactHeight,
  ]) {
    if (threshold !== undefined && !(Number.isFinite(threshold) && threshold >= 0)) {
      throw new RangeError("Expected finite, nonnegative diagnostic thresholds");
    }
  }

  const worst = new Map<string, Finding>();

  const unavailable = (check: string, joint: string, detail: string) => {
    const key = JSON.stringify([check, joint]);

    if (worst.get(key)?.status !== "fail") {
      worst.set(key, { check, joint, status: "unavailable", detail });
    }
  };

  const record = (
    check: string,
    joint: string,
    measured: number,
    limit: number,
    index: number,
    detail: string,
  ) => {
    const key = JSON.stringify([check, joint]);
    const value = Number.isFinite(measured) ? measured : Number.MAX_VALUE;

    const previous = worst.get(key);

    if (
      (previous?.measured ?? -1) >= value ||
      (previous?.status === "unavailable" && value <= limit)
    ) {
      return;
    }

    worst.set(key, {
      check,
      joint,
      measured: value,
      limit,
      time: index * dt,
      status: value > limit ? "fail" : "pass",
      detail,
    });
  };

  const [first] = samples;
  const last = samples.at(-1);

  const seam = (joint: string) => {
    const start = first?.rotations?.[joint];
    const end = last?.rotations?.[joint];
    const next = samples[1]?.rotations?.[joint];
    const before = samples.at(-2)?.rotations?.[joint];

    if (start && end) {
      record(
        "loop-continuity",
        joint,
        angle(start, end),
        profile.seamDegrees ?? 3,
        0,
        "Match the first and last local rotations (°).",
      );
    } else {
      unavailable("loop-continuity", joint, "Supply rotations at both loop endpoints.");
    }

    if (samples.length < 3 || !start || !end || !next || !before) {
      unavailable(
        "loop-velocity",
        joint,
        "Supply rotations at and adjacent to both loop endpoints.",
      );

      return;
    }

    const incoming = angularVelocity(before, end, dt);
    const outgoing = angularVelocity(start, next, dt);
    const error = outgoing.map((v, i) => v - (incoming[i] ?? 0));

    record(
      "loop-velocity",
      joint,
      Math.hypot(...error),
      profile.seamVelocity ??
        Math.max(SEAM_VELOCITY_FLOOR, SEAM_VELOCITY_RATIO * sharpestTurn(samples, joint, dt)),
      0,
      "Match incoming and outgoing angular velocities (°/s).",
    );
  };

  const joints = () => {
    const rotations = new Set(samples.flatMap((sample) => Object.keys(sample.rotations ?? {})));

    for (const joint of rotations) {
      if (profile.loop === true) {
        seam(joint);
      }

      for (let i = 1; i < samples.length; i += 1) {
        const prior = samples[i - 1]?.rotations?.[joint];
        const q = samples[i]?.rotations?.[joint];

        if (!prior || !q) {
          unavailable("joint-snapping", joint, "Missing local rotation samples.");
          continue;
        }

        record(
          "joint-snapping",
          joint,
          angle(prior, q) / dt,
          profile.snapDegreesPerSecond ?? 1440,
          i,
          "Peak °/s. Check key spacing and intentional impacts.",
        );
      }
    }

    for (const [i, sample] of samples.entries()) {
      for (const [joint, [low, high]] of Object.entries(profile.limits ?? {})) {
        const value = sample.angles?.[joint];

        if (value === undefined) {
          unavailable("joint-limits", joint, "Missing signed angle samples for this limit.");
        } else {
          record(
            "joint-limits",
            joint,
            Math.max(0, low - value, value - high),
            0,
            i,
            `Degrees outside [${low}, ${high}]. Check local joint axes.`,
          );
        }
      }
    }
  };

  joints();

  const feet = () => {
    for (const [joint, windows] of Object.entries(contactWindows(samples, profile))) {
      if (!windows.length) {
        unavailable("foot-sliding", joint, "No measurable contact interval for this foot.");
      }

      for (const [start, stop] of windows) {
        const index = Math.ceil(start * (samples.length - 1) - 1e-9);
        const end = Math.floor(stop * (samples.length - 1) + 1e-9);
        const origin = groundPoint(samples[index], joint);

        if (!origin || !(start >= 0 && stop <= 1 && end > index)) {
          unavailable(
            "foot-sliding",
            joint,
            "Supply a measurable stance window and ground-relative positions.",
          );
          continue;
        }

        for (let i = index + 1; i <= end; i += 1) {
          const p = groundPoint(samples[i], joint);

          if (!p) {
            unavailable("foot-sliding", joint, "Missing stance sample.");
            continue;
          }

          record(
            "foot-sliding",
            joint,
            Math.hypot(p[0] - origin[0], p[2] - origin[2]),
            profile.slideMeters ?? 0.02,
            i,
            profile.contacts?.[joint]
              ? "Horizontal stance drift (m). Check speed and foot IK."
              : "Estimated stance drift (m) near minimum foot height. Confirm contact timing and speed.",
          );
        }
      }
    }
  };

  feet();

  if (profile.gait) {
    const { speed, cadence, stride } = profile.gait;
    record(
      "gait-speed",
      "root",
      Math.abs((cadence * stride) / 120 - speed),
      0.05,
      0,
      "Speed mismatch in m/s. Check stride and cadence.",
    );
  }

  if (samples.some((s) => s.frame !== undefined)) {
    const frames = new Set(samples.map((s) => s.frame));
    const missing = frames.delete(undefined);
    const status = frames.size === 1 ? "warning" : "pass";
    findings.push({
      check: "sprite-frames",
      status: missing ? "fail" : status,
      detail: missing
        ? "Missing sprite frame samples."
        : `${frames.size} distinct frames. Inspect spacing and holds.`,
    });
  }

  for (const name of ["joint-snapping", "loop-continuity", "foot-sliding", "joint-limits"]) {
    if (![...worst.values(), ...findings].some((f) => f.check === name)) {
      findings.push({
        check: name,
        status: "unavailable",
        detail: "Requires corresponding rig samples, contact windows, limits or a looping clip.",
      });
    }
  }

  return [...findings, ...worst.values()].toSorted(
    (a, b) => Number(b.status === "fail") - Number(a.status === "fail"),
  );
};
