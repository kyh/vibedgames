import { angle } from "./analysis.ts";
import type { Pose } from "./analysis.ts";
import { contactWindows } from "./contacts.ts";
import type { Clip } from "./controller.ts";

export interface Track {
  kind: "event" | "frames" | "contact" | "joint";
  label: string;
  /** Start and end as a share of the clip. An event starts and ends at the same point. */
  spans: readonly (readonly [number, number])[];
  /** Turning speed at each sample, as a share of the fastest joint's, or of 90°/s in a slow clip. */
  curve?: number[];
}

const STILL_DEGREES_PER_SECOND = 8;

const SLOW_DEGREES_PER_SECOND = 90;

const turning = (samples: readonly Pose[], joint: string, dt: number) =>
  samples.slice(1).map((sample, i) => {
    const from = samples[i]?.rotations?.[joint];
    const to = sample.rotations?.[joint];

    return from && to ? angle(from, to) / dt : 0;
  });

export const buildTracks = (clip: Clip, samples: readonly Pose[]) => {
  const { duration, frames = [], events = [], profile = {} } = clip;

  const cues = new Map<string, Track["spans"]>();

  for (const { label, time } of events) {
    cues.set(label, [...(cues.get(label) ?? []), [time / duration, time / duration]]);
  }

  const tracks: Track[] = [...cues].map(([label, spans]) => ({ kind: "event", label, spans }));

  const holds = frames.filter((time) => time < duration);

  if (holds.length) {
    tracks.push({
      kind: "frames",
      label: "Frames",
      spans: holds.map((time, i) => [time / duration, (holds[i + 1] ?? duration) / duration]),
    });
  }

  if (samples.length) {
    for (const [label, spans] of Object.entries(contactWindows(samples, profile))) {
      tracks.push({ kind: "contact", label, spans });
    }
  }

  const dt = duration / Math.max(1, samples.length - 1);

  const speeds = Object.keys(samples[0]?.rotations ?? {})
    .map((label) => {
      const speed = turning(samples, label, dt);

      return { label, speed, peak: Math.max(...speed) };
    })
    .filter(({ peak }) => peak > STILL_DEGREES_PER_SECOND)
    .toSorted((a, b) => b.peak - a.peak);

  const fastest = Math.max(SLOW_DEGREES_PER_SECOND, speeds[0]?.peak ?? 0);

  for (const { label, speed } of speeds) {
    tracks.push({ kind: "joint", label, spans: [], curve: speed.map((n) => n / fastest) });
  }

  return tracks;
};

const STEPS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 30, 60];

/** Seconds to label on the ruler, ten steps at most at any clip length. */
export const rulerTicks = (duration: number) => {
  const step = STEPS.find((s) => duration / s <= 10) ?? duration;

  return Array.from({ length: Math.floor(duration / step + 1e-6) + 1 }, (_, i) =>
    Number((i * step).toFixed(3)),
  );
};
