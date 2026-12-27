import * as T from "three";

const frames = 37;
const joints = 5;
const signatures = [4, 2, 1, 5, 3, 6];
const bolts = [7, 6, 8, 8, 7, 6];

export const choreography = (hero: number, targets: T.Bone[], keys: Float32Array) => {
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
