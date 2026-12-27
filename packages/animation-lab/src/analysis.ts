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

const angle = (a: Rotation, b: Rotation) => {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];

  return (
    (360 / Math.PI) * Math.acos(Math.min(1, Math.abs(dot) / (Math.hypot(...a) * Math.hypot(...b))))
  );
};

export const analyzePoses = (samples: readonly Pose[], duration: number, profile: Profile = {}) => {
  const findings: Finding[] = [];
  const dt = duration / (samples.length - 1);

  if (!(dt > 0 && Number.isFinite(dt))) {
    throw new Error("Expected at least two poses and a positive duration");
  }

  const worst = new Map<string, Finding>();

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

    if ((worst.get(key)?.measured ?? -1) >= value) {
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

  const joints = () => {
    for (const [i, sample] of samples.entries()) {
      const prev = samples[i - 1];

      for (const [joint, q] of Object.entries(sample.rotations ?? {})) {
        const prior = prev?.rotations?.[joint];

        if (prior) {
          record(
            "joint-snapping",
            joint,
            angle(prior, q) / dt,
            profile.snapDegreesPerSecond ?? 1440,
            i,
            "Peak °/s. Check key spacing and intentional impacts.",
          );
        }

        const seam = () => {
          if (profile.loop === true && i === 0) {
            const end = last?.rotations?.[joint];
            const next = samples[1]?.rotations?.[joint];
            const before = samples.at(-2)?.rotations?.[joint];

            if (end) {
              record(
                "loop-continuity",
                joint,
                angle(q, end),
                profile.seamDegrees ?? 3,
                0,
                "Match the first and last local rotations (°).",
              );
            }

            if (end && next && before) {
              const sign = (u: Rotation, v: Rotation) =>
                u.reduce((sum, n, k) => sum + n * (v[k] ?? 0), 0) < 0 ? -1 : 1;

              const error = q.map(
                (n, k) =>
                  (next[k] ?? 0) * sign(q, next) -
                  n -
                  ((end[k] ?? 0) - (before[k] ?? 0) * sign(end, before)) * sign(q, end),
              );

              record(
                "loop-velocity",
                joint,
                (Math.hypot(...error) * 360) / Math.PI / dt,
                profile.seamVelocity ?? 120,
                0,
                "Match incoming and outgoing angular velocities (°/s).",
              );
            }
          }
        };

        seam();
      }

      for (const [joint, [low, high]] of Object.entries(profile.limits ?? {})) {
        const value = sample.angles?.[joint];

        if (value !== undefined) {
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
      for (const [start, stop] of windows) {
        const index = Math.round(start * (samples.length - 1));
        const origin = groundPoint(samples[index], joint);

        if (!origin || stop > 1 || start < 0 || Math.round(stop * (samples.length - 1)) <= index) {
          findings.push({
            check: "foot-sliding",
            joint,
            status: "unavailable",
            detail: "Supply a measurable stance window and ground-relative positions.",
          });
          continue;
        }

        for (let i = index + 1; i <= Math.round(stop * (samples.length - 1)); i += 1) {
          const p = groundPoint(samples[i], joint);

          if (!p) {
            findings.push({
              check: "foot-sliding",
              joint,
              status: "unavailable",
              detail: "Missing stance sample.",
            });
            break;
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

  if (first?.frame !== undefined) {
    const frames = new Set(samples.map((s) => s.frame));
    const status = frames.size === 1 ? "warning" : "pass";
    findings.push({
      check: "sprite-frames",
      status: frames.has(undefined) ? "fail" : status,
      detail: `${frames.size} distinct frames. Inspect spacing and holds.`,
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
