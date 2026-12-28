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

interface Triple {
  x: number;
  y: number;
  z: number;
  set: (x: number, y: number, z: number) => void;
}

interface MovingNode {
  visible: boolean;
  position: Triple;
  scale: Triple;
  quaternion: Omit<Triple, "set"> & {
    w: number;
    set: (x: number, y: number, z: number, w: number) => void;
  };
}

const CHANNELS = 11;

const readNode = ({ position: p, quaternion: q, scale: s, visible }: MovingNode) => [
  p.x,
  p.y,
  p.z,
  s.x,
  s.y,
  s.z,
  q.x,
  q.y,
  q.z,
  q.w,
  Number(visible),
];

/**
 * Record code-driven motion once, in fixed steps, then seek the recording. Use it when a pose
 * depends on state that cannot be rewound, such as springs, blends or physics. `record` starts a
 * fresh run and returns the nodes it moves, in the same order as the `nodes` on show.
 */
export const bakeClip = (
  id: string,
  motion: {
    duration: number;
    timestep: number;
    nodes: readonly MovingNode[];
    record: () => { nodes: readonly MovingNode[]; step: () => void };
    sample: (seconds: number) => Pose;
  },
) => {
  const { duration, nodes, timestep } = motion;

  if (!(timestep > 0 && Number.isFinite(timestep) && duration > 0 && Number.isFinite(duration))) {
    throw new RangeError("Use a positive duration and timestep in seconds");
  }

  const steps = Math.max(1, Math.round(duration / timestep));
  let frames: Float32Array[] | undefined;

  const bake = () => {
    const run = motion.record();

    if (run.nodes.length !== nodes.length) {
      throw new Error(`Recorded ${run.nodes.length} nodes for the ${nodes.length} on show`);
    }

    return Array.from({ length: steps + 1 }, (_, i) => {
      if (i > 0) {
        run.step();
      }

      return Float32Array.from(run.nodes.flatMap(readNode));
    });
  };

  return {
    id,
    duration,
    seek(seconds) {
      frames ??= bake();
      const at = (Math.max(0, Math.min(duration, seconds)) / duration) * steps;
      const index = Math.min(steps - 1, Math.floor(at));
      const from = frames[index];
      const to = frames[index + 1];
      const mix = at - index;

      if (from && to) {
        for (const [i, node] of nodes.entries()) {
          const base = i * CHANNELS;

          const value = (channel: number, sign = 1) =>
            (from[base + channel] ?? 0) * (1 - mix) + (to[base + channel] ?? 0) * mix * sign;

          let dot = 0;

          for (let c = 6; c < 10; c += 1) {
            dot += (from[base + c] ?? 0) * (to[base + c] ?? 0);
          }

          const sign = dot < 0 ? -1 : 1;
          const [x, y, z, w] = [value(6, sign), value(7, sign), value(8, sign), value(9, sign)];
          const length = Math.hypot(x, y, z, w) || 1;
          node.position.set(value(0), value(1), value(2));
          node.scale.set(value(3), value(4), value(5));
          node.quaternion.set(x / length, y / length, z / length, w / length);
          node.visible = (mix < 1 ? from : to)[base + 10] === 1;
        }
      }

      return motion.sample(seconds);
    },
  } satisfies Clip;
};
