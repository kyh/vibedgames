import * as T from "three";
import { asset } from "./asset.ts";

const frames = 37;
const joints = 5;
const response = await fetch(asset("movement.bin"));

if (!response.ok) {
  throw new Error("Missing motion tracks");
}

const packed = new Int16Array(await response.arrayBuffer());

if (packed.length !== 9 * frames * joints * 4) {
  throw new Error("Invalid motion tracks");
}

const keys = Float32Array.from(packed, (value) => value / 32_767);
const signatures = [4, 2, 1, 5, 3, 6];
const bolts = [7, 6, 8, 8, 7, 6];

export const choreography = (hero: number, targets: T.Bone[]) => {
  const from = new T.Quaternion();
  const to = new T.Quaternion();
  const previous = targets.map(() => new T.Quaternion());
  let started = false;

  const sample = (index: number, clip: number, progress: number) => {
    const t = T.MathUtils.clamp(progress, 0, 1) * (frames - 1);
    const key = Math.min(Math.floor(t), frames - 2);
    const offset = ((clip * frames + key) * joints + index) * 4;
    from.fromArray(keys, offset).normalize();
    to.fromArray(keys, offset + joints * 4).normalize();

    return from.slerp(to, t - key);
  };

  return (
    action: string,
    progress: number,
    cast: number,
    cycle: number,
    stride: number,
    dt: number,
  ) => {
    let clip = signatures[hero] ?? 1;

    if (action === "flare") {
      clip = bolts[hero] ?? 7;
    } else if (action === "storm") {
      clip = hero % 2 === 0 ? 1 : 3;
    }

    for (const [i, node] of targets.entries()) {
      const q = node.quaternion;

      if (stride > 0) {
        q.slerp(sample(i, 0, cycle), stride * 0.86);
      }

      if (cast > 0) {
        q.slerp(sample(i, clip, progress), cast);
      }

      const last = previous[i];

      if (last) {
        if (started) {
          q.copy(last.slerp(q, 1 - Math.exp(-dt * 42)));
        } else {
          last.copy(q);
        }
      }
    }

    started = true;
  };
};
