import * as T from "three";
import { channels, sampleRate, takes } from "./captures.ts";
import type { Take } from "./captures.ts";
import type { castMotion } from "./casting.ts";

const { lerp, smoothstep } = T.MathUtils;

export const readTakes = (bytes: ArrayBuffer) => {
  const data = new Int16Array(bytes);
  const library = new Map<string, Float32Array>();
  let at = 0;

  for (const name of takes) {
    const size = (data[at] ?? 0) * channels;
    at += 1;

    if (size < 2 * channels || at + size > data.length) {
      throw new Error(`Incomplete motion capture: ${name}`);
    }

    library.set(
      name,
      Float32Array.from(data.subarray(at, at + size), (v) => v / 32_767),
    );
    at += size;
  }

  if (at !== data.length) {
    throw new Error("Unexpected motion data");
  }

  return library;
};

type Gesture = ReturnType<typeof castMotion>["name"];

interface Cue {
  take: Take;
  frames: readonly [gather: number, release: number, extension: number, recovery: number];
  weight: number;
}

const cues = {
  magic_1h_forward: { take: "SpearThrow", frames: [55, 60, 64, 75], weight: 0.21 },
  magic_1h_sweep: { take: "Fling", frames: [36, 42, 49, 73], weight: 0.19 },
  magic_1h_upward: { take: "CastRaiseHand", frames: [69, 82, 116, 136], weight: 0.78 },
  magic_2h_slam: { take: "Explode", frames: [73, 80, 86, 113], weight: 0.43 },
  magic_2h_blast: { take: "Siphon", frames: [29, 42, 54, 78], weight: 0.28 },
  magic_2h_beam: { take: "Blast", frames: [52, 60, 68, 109], weight: 0.63 },
  ward: { take: "RaiseHandHold", frames: [53, 70, 86, 123], weight: 0.9 },
  blink: { take: "PullIntoSelf", frames: [46, 57, 67, 80], weight: 0.85 },
} as const satisfies Record<Gesture | "ward" | "blink", Cue>;

const frameAt = ({ frames, take }: Cue, phase: number) => {
  const [a, b, c, d] = frames;
  const release = take === "Explode" ? 0.27 : 0.23;

  if (phase < release) {
    return lerp(a, b, phase / release);
  }

  return phase < 0.45
    ? lerp(b, c, (phase - release) / (0.45 - release))
    : lerp(c, d, (phase - 0.45) / 0.55);
};

const influence = (cue: Cue, phase: number) => {
  if (cue.take === "CastRaiseHand") {
    return cue.weight * (1 - smoothstep(phase, 0.35, 0.5));
  }

  if (cue.take === "SpearThrow" || cue.take === "Fling") {
    return cue.weight + 0.22 * smoothstep(phase, 0.47, 0.71);
  }

  return cue.weight;
};

export const retarget = (
  root: T.Group,
  hips: T.Object3D,
  library: ReturnType<typeof readTakes>,
  [toeHeight, heelHeight]: [number, number],
) => {
  const joint = (name: string) => {
    const bone = root.getObjectByName(`mixamorig${name}`);

    if (!bone) {
      throw new Error(`Missing mocap joint ${name}`);
    }

    return bone;
  };

  const chest = joint("Spine2");
  const head = joint("Head");

  const torso = [
    [joint("Spine"), 0.48],
    [joint("Spine1"), 0.28],
    [chest, 0.24],
  ] as const;

  const gaze = [
    [joint("Neck"), 0.56],
    [head, 0.44],
  ] as const;

  const arms = ["Left", "Right"].flatMap((side) =>
    ["Shoulder", "Arm", "ForeArm", "Hand"].map((part) => joint(side + part)),
  );

  const first = new T.Quaternion();
  const second = new T.Quaternion();
  const neutral = new T.Quaternion();
  const delta = new T.Quaternion();
  const rotation = new T.Quaternion();
  const world = new T.Quaternion();

  const aim = (
    end: T.Object3D,
    chain: readonly (readonly [T.Object3D, number])[],
    target: T.Quaternion,
    weight: number,
  ) => {
    end.getWorldQuaternion(world);
    delta.copy(root.quaternion).multiply(target).multiply(world.invert());

    for (const [bone, share] of chain) {
      bone.getWorldQuaternion(world);
      rotation.slerpQuaternions(neutral, delta, weight * share);
      rotation.multiply(world).premultiply(world.invert());
      bone.quaternion.multiply(rotation);
    }
  };

  const legs = ["Left", "Right"].map((side, i) => {
    const thigh = joint(`${side}UpLeg`);
    const shin = joint(`${side}Leg`);
    const foot = joint(`${side}Foot`);
    const toe = joint(`${side}ToeBase`);
    const scale = foot.getWorldScale(new T.Vector3()).y;

    const pitch = Math.asin(
      T.MathUtils.clamp((heelHeight - toeHeight) / (scale * toe.position.length()), 0, 0.9),
    );

    const x = new T.Vector3(1, 0, 0);
    const boot = new T.Quaternion().setFromAxisAngle(x, Math.PI / 2 - pitch);
    const level = new T.Quaternion().setFromAxisAngle(x, pitch);

    return (sample: (i: number) => T.Quaternion, weight: number) => {
      const at = 49 + 12 * i;
      thigh.quaternion.slerp(sample(at), weight);
      shin.quaternion.slerp(sample(at + 4), weight);
      foot.quaternion.slerp(sample(at + 8).multiply(boot), weight);
      toe.quaternion.slerp(level, weight);
    };
  });

  const shift = new T.Vector3();

  const stance = (
    sample: (i: number) => T.Quaternion,
    value: (i: number) => number,
    weight: number,
  ) => {
    if (!hips.parent || weight === 0) {
      return;
    }

    shift.set(value(43), 0.95 - value(40), value(44));
    hips.parent.worldToLocal(root.localToWorld(shift));
    hips.position.lerp(shift, weight);
    hips.parent.getWorldQuaternion(world);
    rotation.copy(world).invert().multiply(root.quaternion).multiply(sample(45));
    hips.quaternion.slerp(rotation, weight);

    for (const leg of legs) {
      leg(sample, weight);
    }
  };

  const grip = { left: 0, right: 0, weight: 0 };
  const trace = { elapsed: 0, intensity: 0, both: false };
  let release = 0;
  let cue: Cue | undefined;
  let clip: Float32Array | undefined;
  let time = 0;

  return {
    grip,
    trace,
    study(name: string) {
      const preview = Object.values(cues).find((entry) => entry.take === name);
      trace.both = name === "Explode" || name === "Blast" || name === "PullIntoSelf";
      release = (preview?.frames[1] ?? 0) / sampleRate;
      cue = undefined;
      clip = library.get(name);
      time = 0;
    },
    cue(kind: string, gesture: Gesture) {
      cue = cues[kind === "ward" || kind === "blink" ? kind : gesture];
      clip = library.get(cue.take);
    },
    pose(dt: number, phase: number, cast: number, planted: number) {
      const data = clip;
      grip.weight = 0;
      trace.intensity = 0;

      if (!data) {
        return 0;
      }

      time += dt;
      const last = data.length / channels - 1;
      const frame = Math.min(last, cue ? frameAt(cue, phase) : time * sampleRate);
      const duration = last / sampleRate;

      const weight = cue
        ? cast * influence(cue, phase)
        : smoothstep(time, 0, 0.24) - smoothstep(time, duration, duration + 0.34);

      if (weight <= 0) {
        if (cue ? phase === 1 : time >= duration) {
          clip = undefined;
        }

        return 0;
      }

      const start = Math.floor(frame) * channels;
      const next = Math.ceil(frame) * channels;
      const t = frame - Math.floor(frame);

      const sample = (i: number) => {
        first.fromArray(data, start + i).normalize();
        second.fromArray(data, next + i).normalize();

        return first.slerp(second, t);
      };

      const value = (i: number) => lerp(data[start + i] ?? 0, data[next + i] ?? 0, t);

      if (!cue) {
        stance(sample, value, weight * planted);
      }

      aim(chest, torso, sample(0), weight);

      for (const [index, bone] of arms.entries()) {
        bone.quaternion.slerp(sample(8 + 4 * index), weight);
      }

      if (cue) {
        return 0;
      }

      const relative = time - release;
      trace.elapsed = time;
      trace.intensity =
        weight * (smoothstep(relative, -0.68, -0.05) - smoothstep(relative, 0.1, 0.65));
      aim(head, gaze, sample(4), weight);
      grip.left = value(41);
      grip.right = value(42);
      grip.weight = weight;

      return weight;
    },
  };
};
