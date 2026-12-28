import type { Clip } from "./controller.ts";
import type { Point, Rotation, Pose } from "./analysis.ts";

export const spriteSheet = (
  id: string,
  durationsMs: number[],
  display: (index: number) => void,
  gameMs?: number,
) => {
  if (!durationsMs.length || durationsMs.some((ms) => !(ms > 0 && Number.isFinite(ms)))) {
    throw new Error("Missing frame durations");
  }

  const total = durationsMs.reduce((sum, n) => sum + n, 0);
  const duration = (gameMs ?? total) / 1000;

  if (!(duration > 0 && Number.isFinite(duration) && Number.isFinite(total))) {
    throw new Error("Invalid sprite duration");
  }

  let offset = 0;

  const frames = durationsMs.map((ms) => {
    const start = (offset * duration) / total;
    offset += ms;

    return start;
  });

  return {
    id,
    duration,
    frames,
    seek(seconds) {
      const frame = frames.findLastIndex((t) => t <= seconds);
      display(frame);

      return { frame };
    },
  } satisfies Clip;
};

export const phaserClip = (
  id: string,
  animation: {
    msPerFrame: number;
    frames: readonly { duration: number; textureFrame: string | number }[];
  },
  display: (frame: string | number) => void,
  gameMs?: number,
) => {
  const timeline = spriteSheet(
    id,
    animation.frames.map((f) => f.duration || animation.msPerFrame),
    (i) => {
      const frame = animation.frames[i];

      if (frame) {
        display(frame.textureFrame);
      }
    },
    gameMs,
  );

  return {
    ...timeline,
    seek(seconds) {
      const { frame } = timeline.seek(seconds);

      return { frame: animation.frames[frame]?.textureFrame };
    },
  } satisfies Clip;
};

interface Bone {
  name: string;
  quaternion: { x: number; y: number; z: number; w: number };
  matrixWorld: { elements: ArrayLike<number> };
}

export const threePose = (bones: Bone[]) => {
  const rotations: Record<string, Rotation> = {};
  const points: Record<string, Point> = {};

  for (const {
    name,
    quaternion: q,
    matrixWorld: { elements: e },
  } of bones) {
    rotations[name] = [q.x, q.y, q.z, q.w];
    points[name] = [e[12] ?? 0, e[13] ?? 0, e[14] ?? 0];
  }

  return { points, rotations };
};

/** Restore a seeded simulation and advance whole fixed ticks for each absolute seek. */
export const replayClip = (
  id: string,
  simulation: {
    duration: number;
    timestep: number;
    reset: () => void;
    step: () => void;
    sample: () => Pose;
  },
) => {
  const { duration, timestep } = simulation;

  if (!(timestep > 0 && Number.isFinite(timestep) && duration > 0 && Number.isFinite(duration))) {
    throw new RangeError("Use a positive duration and timestep in seconds");
  }

  return {
    id,
    duration,
    seek(seconds) {
      simulation.reset();
      const ticks = Math.floor(Math.max(0, Math.min(duration, seconds)) / timestep + 1e-9);

      for (let i = 0; i < ticks; i += 1) {
        simulation.step();
      }

      return simulation.sample();
    },
  } satisfies Clip;
};
