export type Vec = readonly [number, number, number];

export interface TraceFrame {
  /** Wall time the frame was read (ms, shared by every page of one browser). */
  at: number;
  id: string;
  self: Vec | null;
  drawn: Record<string, Vec>;
}

export interface MotionReport {
  /** How far behind the subject's own page the observer drew it (ms). */
  latencyMs: number;
  /** Distance from the subject's own track, shifted by the latency (world units). */
  errorRms: number;
  errorP95: number;
  /** Frames the subject moved whose drawn step was off its true step by over half. */
  uneven: number;
  /** Frames the subject moved but was drawn standing still. */
  frozen: number;
  /** Frames judged: the subject moving and drawn. */
  moving: number;
  /** Share of the observer's frames, once it first drew the subject, where the subject was alive but not drawn. */
  missing: number;
}

const MAX_SHIFT_MS = 1000;
const SHIFT_STEP_MS = 5;
const MAX_TRUTH_GAP_MS = 250;
const MAX_FRAME_MS = 100;
const MIN_FRAMES = 60;

const distance = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

interface Sample {
  at: number;
  pos: Vec;
}

const positionAt = (track: Sample[], at: number) => {
  const last = track.length - 1;
  const [first] = track;
  const newest = track[last];

  if (first === undefined || newest === undefined || at < first.at || at > newest.at) {
    return null;
  }

  let lo = 0;
  let hi = last;

  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);

    if ((track[mid]?.at ?? 0) <= at) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const p = track[lo];
  const q = track[hi];

  if (p === undefined || q === undefined || q.at - p.at > MAX_TRUTH_GAP_MS) {
    return null;
  }

  const k = q.at > p.at ? (at - p.at) / (q.at - p.at) : 0;

  const pos: Vec = [
    p.pos[0] + (q.pos[0] - p.pos[0]) * k,
    p.pos[1] + (q.pos[1] - p.pos[1]) * k,
    p.pos[2] + (q.pos[2] - p.pos[2]) * k,
  ];

  return pos;
};

const percentile = (values: number[], p: number) => {
  const sorted = values.toSorted((a, b) => a - b);

  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
};

const bestShift = (truth: Sample[], drawn: Sample[]) => {
  let best: { shift: number; error: number } | null = null;

  for (let shift = 0; shift <= MAX_SHIFT_MS; shift += SHIFT_STEP_MS) {
    let sum = 0;
    let n = 0;

    for (const frame of drawn) {
      const pos = positionAt(truth, frame.at - shift);

      if (pos !== null) {
        sum += distance(frame.pos, pos);
        n += 1;
      }
    }

    if (n >= MIN_FRAMES && (best === null || sum / n < best.error)) {
      best = { error: sum / n, shift };
    }
  }

  return best?.shift ?? null;
};

const typicalSpeed = (truth: Sample[]) => {
  const speeds: number[] = [];

  for (let i = 1; i < truth.length; i += 1) {
    const a = truth[i - 1];
    const b = truth[i];

    if (a !== undefined && b !== undefined && b.at > a.at && b.at - a.at <= MAX_FRAME_MS) {
      speeds.push((distance(a.pos, b.pos) / (b.at - a.at)) * 1000);
    }
  }

  return percentile(speeds, 0.9);
};

/** How `observer` drew `subjectId`, against the subject's own page; null without enough overlap. */
export const motionOf = (observer: TraceFrame[], subject: TraceFrame[], subjectId: string) => {
  const truth = subject.flatMap((f) => (f.self === null ? [] : [{ at: f.at, pos: f.self }]));

  const drawn = observer.flatMap((f) => {
    const pos = f.drawn[subjectId];

    return pos === undefined ? [] : [{ at: f.at, pos }];
  });

  if (truth.length < MIN_FRAMES || drawn.length < MIN_FRAMES) {
    return null;
  }

  const shift = bestShift(truth, drawn);

  if (shift === null) {
    return null;
  }

  const errors: number[] = [];

  for (const frame of drawn) {
    const pos = positionAt(truth, frame.at - shift);

    if (pos !== null) {
      errors.push(distance(frame.pos, pos));
    }
  }

  const { frozen, moving, uneven } = stepsOf(truth, drawn, shift);
  const missing = missingOf(observer, truth, subjectId, shift);

  const report: MotionReport = {
    errorP95: percentile(errors, 0.95),
    errorRms: Math.sqrt(errors.reduce((sum, e) => sum + e * e, 0) / Math.max(1, errors.length)),
    frozen: moving > 0 ? frozen / moving : 0,
    latencyMs: shift,
    missing,
    moving,
    uneven: moving > 0 ? uneven / moving : 0,
  };

  return report;
};

const missingOf = (observer: TraceFrame[], truth: Sample[], subjectId: string, shift: number) => {
  const start = observer.findIndex((f) => f.drawn[subjectId] !== undefined);
  let alive = 0;
  let missing = 0;

  for (const frame of start === -1 ? [] : observer.slice(start)) {
    if (positionAt(truth, frame.at - shift) !== null) {
      alive += 1;

      if (frame.drawn[subjectId] === undefined) {
        missing += 1;
      }
    }
  }

  return alive > 0 ? missing / alive : 0;
};

const stepsOf = (truth: Sample[], drawn: Sample[], shift: number) => {
  const cruise = typicalSpeed(truth);
  let moving = 0;
  let uneven = 0;
  let frozen = 0;

  if (cruise <= 0) {
    return { frozen, moving, uneven };
  }

  for (let i = 1; i < drawn.length; i += 1) {
    const a = drawn[i - 1];
    const b = drawn[i];
    const dt = a !== undefined && b !== undefined ? b.at - a.at : 0;

    if (a === undefined || b === undefined || dt <= 0 || dt > MAX_FRAME_MS) {
      continue;
    }

    const p = positionAt(truth, a.at - shift);
    const q = positionAt(truth, b.at - shift);

    if (p === null || q === null) {
      continue;
    }

    const trueSpeed = (distance(p, q) / dt) * 1000;
    const drawnSpeed = (distance(a.pos, b.pos) / dt) * 1000;

    if (trueSpeed < cruise * 0.25 || trueSpeed > cruise * 3) {
      continue;
    }

    moving += 1;

    if (drawnSpeed < trueSpeed * 0.05) {
      frozen += 1;
    }

    if (Math.abs(drawnSpeed - trueSpeed) > trueSpeed * 0.5) {
      uneven += 1;
    }
  }

  return { frozen, moving, uneven };
};
