import * as T from "three";
import { z } from "zod";
import { joints } from "./skeleton.ts";
import type { Pose } from "./skeleton.ts";

/** Frames a second in the file. */
export const rate = 30;

/** Numbers in a frame: a turn per joint, the hips' place, and each sole's height off the floor. */
export const width = joints.length * 4 + 5;

/** Whole steps per unit. */
export const grain = 8192;

export interface Clip {
  name: string;
  frames: number;
  loop: boolean;
  seconds: number;
  data: Float32Array;
}

/** What the head of the file says about each clip. */
export const shelving = z.record(z.string(), z.object({ frames: z.number(), loop: z.boolean() }));

/** A step between frames from its low and high byte. */
export const toStep = (low = 0, high = 0) => {
  const word = low + 256 * high;

  return word < 32_768 ? word : word - 65_536;
};

const inflate = async (bytes: Uint8Array<ArrayBuffer>) =>
  await new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")),
  ).arrayBuffer();

/** Reads what tools/bake-motion.mts wrote. Steps between frames, low bytes first, deflated. */
export const readLibrary = async (bytes: ArrayBuffer) => {
  const size = new DataView(bytes).getUint32(0, true);
  const head = new TextDecoder().decode(new Uint8Array(bytes, 4, size));
  const shelf = shelving.parse(JSON.parse(head));
  const raw = new Uint8Array(await inflate(new Uint8Array(bytes, 4 + size)));
  const clips = new Map<string, Clip>();
  const count = raw.length / 2;
  let at = 0;

  for (const [name, { frames, loop }] of Object.entries(shelf)) {
    const data = new Float32Array(frames * width);

    for (let c = 0; c < width; c += 1) {
      let value = 0;

      for (let f = 0; f < frames; f += 1) {
        value += toStep(raw[at], raw[at + count]);
        data[f * width + c] = value / grain;
        at += 1;
      }
    }

    clips.set(name, { name, frames, loop, data, seconds: (frames - 1) / rate });
  }

  return clips;
};

const turn = new T.Quaternion();

/** Poses a body as it is `seconds` into a clip, and returns how high its soles are. */
export const sampleClip = (
  { data, frames, loop, seconds: length }: Clip,
  seconds: number,
  out: Pose,
  lift: { Left: number; Right: number },
) => {
  const t = loop ? T.MathUtils.euclideanModulo(seconds, length) : Math.min(seconds, length);
  const at = Math.min(Math.max(t, 0) * rate, frames - 1 - 1e-4);
  const i = Math.floor(at);
  const u = at - i;
  const last = frames - 1;
  const h = loop && i === 0 ? last - 1 : Math.max(i - 1, 0);
  const k = loop && i + 2 > last ? 1 : Math.min(i + 2, last);
  const a = ((2 - u) * u - 1) * u * 0.5;
  const b = (u * u * (3 * u - 5) + 2) * 0.5;
  const c = ((4 - 3 * u) * u + 1) * u * 0.5;
  const d = (u - 1) * u * u * 0.5;

  const value = (channel: number) =>
    a * (data[h * width + channel] ?? 0) +
    b * (data[i * width + channel] ?? 0) +
    c * (data[(i + 1) * width + channel] ?? 0) +
    d * (data[k * width + channel] ?? 0);

  for (const [n, joint] of joints.entries()) {
    const q = 4 * n;
    out.turns[joint].copy(turn.set(value(q), value(q + 1), value(q + 2), value(q + 3)).normalize());
  }

  const q = 4 * joints.length;
  out.hips.set(value(q), value(q + 1), value(q + 2));
  lift.Left = value(q + 3);
  lift.Right = value(q + 4);
};
