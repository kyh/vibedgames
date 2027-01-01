import * as T from "three";

const alignQuaternionSigns = (values: Float32Array) => {
  const value = new T.Quaternion();
  const previous = new T.Quaternion();

  for (let i = 0; i < values.length; i += 4) {
    value.fromArray(values, i);

    if (value.dot(previous) < 0) {
      value.set(-value.x, -value.y, -value.z, -value.w).toArray(values, i);
    }

    previous.copy(value);
  }
};

/** Resample the clip as a periodic cubic spline before the mixer blends rotations. */
export const smoothLoop = (track: T.KeyframeTrack, duration: number) => {
  const stride = track.getValueSize();

  if (track.times.length < 3) {
    return;
  }

  if (stride === 4) {
    alignQuaternionSigns(track.values);
  }

  const sampler = new T.CubicInterpolant(track.times, track.values, stride);
  sampler.settings = { endingStart: T.WrapAroundEnding, endingEnd: T.WrapAroundEnding };
  const frames = Math.round(duration * 120);
  const times = new Float32Array(frames + 1);
  const values = new Float32Array((frames + 1) * stride);
  const rotation = new T.Quaternion();

  for (let j = 0; j <= frames; j += 1) {
    const t = (duration * j) / frames;
    times[j] = t;
    const sample = sampler.evaluate(t);

    if (stride === 4) {
      rotation
        .fromArray(sample)
        .normalize()
        .toArray(values, j * stride);
    } else {
      values.set(sample, j * stride);
    }
  }

  track.times = times;
  track.values = values;
};
