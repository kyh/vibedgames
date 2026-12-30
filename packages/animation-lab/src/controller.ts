import { analyzePoses, guidance } from "./analysis.ts";
import type { Point, Pose, Profile } from "./analysis.ts";

interface Entry {
  id: string;
  label?: string;
  key?: string;
  detail?: string;
  group?: string;
}

export interface Clip extends Entry {
  /** Seconds. 0 is a held pose: selectable and capturable, with no motion to check. */
  duration: number;
  events?: { time: number; label: string }[];
  frames?: number[];
  seek: (seconds: number) => Pose;
  profile?: Profile;
}

export interface Scenario extends Entry {
  start: () => void;
}

export interface Character extends Entry {
  clips: () => (Clip | Scenario)[];
}

export interface Parameter {
  value: number;
  min: number;
  max: number;
  step: number;
  set: (value: number) => void;
}

export interface Adapter {
  project?: (point: Point) => readonly [number, number];
  title: string;
  canvas: HTMLCanvasElement;
  characters: Character[];
  views?: Record<string, () => void>;
  saveView?: () => () => void;
  onEscape?: () => void;
  hideOverlays?: () => void;
  toggles?: Record<
    string,
    {
      initial: boolean;
      overlay?: boolean;
      get: () => boolean;
      set: (enabled: boolean) => void;
      disabled?: () => boolean;
    }
  >;
  controls?: Record<string, () => void>;
  parameters?: Record<string, Parameter>;
  info?: () => string;
  afterRender?: (draw: () => void) => void;
}

const required = <T>(value: T | undefined, message: string) => {
  if (value === undefined) {
    throw new Error(message);
  }

  return value;
};

export const createController = (adapter: Pick<Adapter, "characters" | "views" | "parameters">) => {
  let character = required(adapter.characters[0], "No characters");
  let clips = character.clips();
  let clip = required(clips[0], "No actions");
  let time = 0;
  let playing = true;
  let loop = true;
  let speed = 1;
  let range: readonly [number, number] | null = null;
  let [view] = Object.keys(adapter.views ?? {});
  let pose: Pose = {};
  const parameters = adapter.parameters ?? {};

  const list = () =>
    adapter.characters.map(({ id, label, clips: catalog }) => ({
      id,
      label,
      actions: catalog().map((action) => ({
        id: action.id,
        kind: "seek" in action ? "clip" : "scenario",
      })),
    }));

  const state = () => ({
    character: character.id,
    clip: clip.id,
    time,
    playing,
    loop,
    range,
    speed,
    duration: "seek" in clip ? clip.duration : null,
    view,
    pose,
    parameters: Object.fromEntries(Object.entries(parameters).map(([k, p]) => [k, p.value])),
  });

  const seek = (seconds: number) => {
    if (!("seek" in clip)) {
      throw new Error("Live scenario. Select a clip to seek.");
    }

    if (!Number.isFinite(seconds)) {
      throw new TypeError("Expected seconds");
    }

    const next = Math.min(clip.duration, Math.max(0, seconds));
    pose = clip.seek(next);
    time = next;

    return pose;
  };

  const activate = (next: Character, actions: (Clip | Scenario)[], action: Clip | Scenario) => {
    if ("seek" in action && !(Number.isFinite(action.duration) && action.duration >= 0)) {
      throw new Error("Invalid duration");
    }

    character = next;
    clips = actions;
    clip = action;
    range = null;
    time = 0;
    playing = true;
    pose = {};

    if ("seek" in clip) {
      seek(0);
    } else {
      clip.start();
    }
  };

  const select = (id: string, name?: string) => {
    const next = required(
      adapter.characters.find((c) => c.id === id),
      "Unknown character",
    );

    const actions = next.clips();

    const action = required(
      name === undefined ? actions[0] : actions.find((a) => a.id === name),
      "Unknown action",
    );

    activate(next, actions, action);
  };

  const tick = (dt: number) => {
    if (!playing) {
      return 0;
    }

    const elapsed = dt * speed;

    if ("seek" in clip) {
      const [from, to] = range ?? [0, clip.duration];
      const t = time + elapsed;
      const past = to > from && t >= to;

      if (!loop && t >= to) {
        playing = false;
      }

      if (past) {
        seek(loop ? from + ((t - from) % (to - from)) : to);
      } else {
        seek(t);
      }
    }

    return elapsed;
  };

  const step = (direction: number) => {
    if (!("seek" in clip)) {
      throw new Error("Cannot step live scenarios");
    }

    playing = false;
    const { frames, duration } = clip;

    if (!frames) {
      return seek(time + direction / 60);
    }

    return seek(
      direction > 0
        ? (frames.find((t) => t > time + 1e-7) ?? duration)
        : (frames.findLast((t) => t < time - 1e-7) ?? 0),
    );
  };

  const sample = (count = 60) => {
    if (!("seek" in clip)) {
      return [];
    }

    if (!Number.isInteger(count) || count < 2 || count > 3600) {
      throw new RangeError("Sample count must be 2–3600");
    }

    const saved = time;
    const { duration } = clip;

    try {
      return Array.from({ length: count + 1 }, (_, i) =>
        structuredClone(seek(duration * (i / count))),
      );
    } finally {
      seek(saved);
    }
  };

  const analyze = (profile?: Profile) => {
    if (!("seek" in clip)) {
      return [
        {
          check: "scenario",
          status: "unavailable",
          detail: "Live simulation. Inspect a recording.",
        },
      ] satisfies ReturnType<typeof analyzePoses>;
    }

    const { duration } = clip;

    if (duration === 0) {
      return [
        { check: "held-pose", status: "unavailable", detail: "A single pose. No motion to check." },
      ] satisfies ReturnType<typeof analyzePoses>;
    }

    const count = Math.min(3600, Math.max(2, Math.ceil(duration * 120)));

    return analyzePoses(sample(count), duration, { ...clip.profile, ...profile });
  };

  const check = (owner: Character, actions: (Clip | Scenario)[], action: Clip) => {
    try {
      activate(owner, actions, action);

      return analyze();
    } catch (error) {
      return [
        {
          check: "clip-error",
          status: "fail",
          detail: error instanceof Error ? error.message : String(error),
        },
      ] satisfies ReturnType<typeof analyzePoses>;
    }
  };

  const testAll = () => {
    const saved = { character, clips, clip, time, playing, range };

    try {
      return adapter.characters.flatMap((c) => {
        const actions = c.clips();

        return actions.map((action) => {
          if (!("seek" in action)) {
            return { character: c.id, clip: action.id, skipped: "live scenario" };
          }

          return { character: c.id, clip: action.id, findings: check(c, actions, action) };
        });
      });
    } finally {
      activate(saved.character, saved.clips, saved.clip);

      if ("seek" in clip) {
        seek(saved.time);
      }

      ({ playing, range } = saved);
    }
  };

  const setParameters = (values: Record<string, number>) => {
    for (const [key, value] of Object.entries(values)) {
      const p = parameters[key];

      if (!p || !Number.isFinite(value) || value < p.min || value > p.max) {
        throw new Error(`Invalid parameter: ${key}`);
      }
    }

    for (const [key, value] of Object.entries(values)) {
      const p = parameters[key];

      if (p) {
        p.set(value);
        p.value = value;
      }
    }

    if ("seek" in clip) {
      seek(time);
    }
  };

  const enterRange = () => {
    if ("seek" in clip && clip.duration > 0) {
      const [from, to] = range ?? [0, clip.duration];

      if (time < from || time >= to) {
        seek(from);
      }
    }
  };

  const setRange = (next: readonly [number, number] | null) => {
    if (!("seek" in clip)) {
      throw new Error("Live scenario. Select a clip to loop part of it.");
    }

    if (next === null) {
      range = null;
    } else {
      const from = Math.max(0, next[0]);
      const to = Math.min(clip.duration, next[1]);

      if (!(from < to)) {
        throw new RangeError("Expected a start before its end, in seconds, inside the clip");
      }

      range = from === 0 && to === clip.duration ? null : [from, to];
    }

    if (playing) {
      enterRange();
    }
  };

  return {
    select,
    state,
    list,
    analyze,
    sample,
    testAll,
    step,
    tick,
    setParameters,
    guidance: () => guidance,
    current: () => ({ clip, clips, character }),
    play: (value = true) => {
      if (value) {
        enterRange();
      }

      playing = value;
    },
    seek: (seconds: number) => {
      const result = seek(seconds);
      playing = false;

      return result;
    },
    setLoop: (value: boolean) => {
      loop = value;
    },
    setRange,
    setSpeed: (value: number) => {
      if (!(value >= 0.1 && value <= 2)) {
        throw new Error("Use 0.1–2×");
      }

      speed = value;
    },
    view: (id: string) => {
      required(
        Object.entries(adapter.views ?? {}).find(([key]) => key === id),
        "Unknown camera",
      )[1]();
      view = id;
    },
  };
};

export type Controller = ReturnType<typeof createController>;
