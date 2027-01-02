import { readFileSync, writeFileSync } from "node:fs";
import { deflateSync, inflateSync } from "node:zlib";
import * as T from "three";
import * as zod from "zod";
import { grain, shelving, toStep, width } from "../src/motion/library.ts";
import { joints, parents, perJoint } from "../src/motion/skeleton.ts";
import type { Joint } from "../src/motion/skeleton.ts";

const wanted = new Set([
  "run",
  "sprint",
  "run_lean",
  "run_heavy",
  "walk",
  "death",
  "death_back",
  "death_thrown",
]);

const missingFrames = new Map([["run_lean", 3]]);

const source = new URL("../../../packages/recipes/src/blender/rig_clips.json", import.meta.url);

const packed = zod
  .object({
    heads: zod.array(zod.tuple([zod.number(), zod.number(), zod.number()])),
    clips: shelving,
    data: zod.string(),
  })
  .parse(JSON.parse(readFileSync(source, "utf-8")));

const raw = inflateSync(Buffer.from(packed.data, "base64"));
const channels = joints.length * 4 + 3;

const place = (x: number, y: number, z: number) => new T.Vector3(x, z, -y);

const heads = perJoint((j) => place(...(packed.heads[joints.indexOf(j)] ?? [0, 0, 0])));
const leg = heads.LeftUpLeg.y;

const soles = [
  ["LeftFoot", -0.05],
  ["LeftToeBase", 0.08],
  ["RightFoot", -0.05],
  ["RightToeBase", 0.08],
] as const;

const unpack = (at: number, frames: number) => {
  const size = frames * channels;
  const values = new Float64Array(size);

  for (let c = 0; c < channels; c += 1) {
    let value = 0;

    for (let f = 0; f < frames; f += 1) {
      const i = c * frames + f;
      value += toStep(raw[at + i], raw[at + size + i]);
      values[f * channels + c] = value / grain;
    }
  }

  return values;
};

const turned = perJoint(() => new T.Quaternion());
const placed = perJoint(() => new T.Vector3());
const spot = new T.Vector3();

const height = (joint: Joint, ahead: number) =>
  spot.set(0, -heads[joint].y, ahead).applyQuaternion(turned[joint]).add(placed[joint]).y / leg;

const placeHips = (row: Float64Array, into: Float64Array) => {
  const [x = 0, y = 0, z = 0] = row;
  const hips = place(x, y, z);
  placed.Hips.addVectors(heads.Hips, hips);
  hips.divideScalar(leg).toArray(into);
};

const convert = (values: Float64Array, frames: number, missing: number) => {
  const out = new Float64Array((frames + missing) * width);
  const before = perJoint(() => new T.Quaternion());

  for (let f = 0; f < frames; f += 1) {
    const row = values.subarray(f * channels, (f + 1) * channels);
    const into = f * width;

    for (const [n, joint] of joints.entries()) {
      const [w = 1, x = 0, y = 0, z = 0] = row.subarray(4 * n, 4 * n + 4);
      turned[joint].set(x, z, -y, w).normalize();
      const up = parents.get(joint);
      const own = turned[joint].clone();

      if (up) {
        own.premultiply(turned[up].clone().invert());
        placed[joint].copy(heads[joint]).sub(heads[up]).applyQuaternion(turned[up]).add(placed[up]);
      } else {
        placeHips(row.subarray(channels - 3), out.subarray(into + 4 * joints.length));
      }

      if (own.dot(before[joint]) < 0) {
        own.set(-own.x, -own.y, -own.z, -own.w);
      }

      before[joint].copy(own);
      own.toArray(out, into + 4 * n);
    }

    const [a = 0, b = 0, c = 0, d = 0] = soles.map(([joint, ahead]) => height(joint, ahead));
    out[into + width - 2] = Math.min(a, b);
    out[into + width - 1] = Math.min(c, d);
  }

  for (let f = frames; f < frames + missing; f += 1) {
    out.copyWithin(f * width, (frames - 1) * width, frames * width);
  }

  return out;
};

const closeLoop = (out: Float64Array, closing: number) => {
  const total = out.length / width;

  for (let c = 0; c < width; c += 1) {
    const gap = (out[c] ?? 0) - (out[(total - 1) * width + c] ?? 0);

    for (let f = 1; f <= closing; f += 1) {
      const i = (total - 1 - closing + f) * width + c;
      out[i] = (out[i] ?? 0) + (gap * f) / closing;
    }
  }
};

const shelf: zod.infer<typeof shelving> = {};
const steps: number[] = [];

const everything = process.argv.includes("--all");
let at = 0;

for (const [name, { frames, loop }] of Object.entries(packed.clips)) {
  if (everything || wanted.has(name)) {
    const missing = missingFrames.get(name) ?? 0;
    const data = convert(unpack(at, frames), frames, missing);
    const kept = frames + missing;
    shelf[name] = { frames: kept, loop };

    if (loop) {
      closeLoop(data, Math.max(missing, 4));
    }

    for (let c = 0; c < width; c += 1) {
      let last = 0;

      for (let f = 0; f < kept; f += 1) {
        const value = Math.round((data[f * width + c] ?? 0) * grain);
        steps.push(value - last);
        last = value;
      }
    }
  }

  at += frames * channels * 2;
}

const bytes = new Uint8Array(steps.length * 2);

for (const [i, step] of steps.entries()) {
  const word = (step + 65_536) % 65_536;
  bytes[i] = word % 256;
  bytes[i + steps.length] = Math.floor(word / 256);
}

const head = Buffer.from(JSON.stringify(shelf));

const size = Buffer.alloc(4);

size.writeUInt32LE(head.length);

const file = Buffer.concat([size, head, deflateSync(bytes, { level: 9 })]);

const target = process.argv.find((word) => word.endsWith(".bin"));

writeFileSync(target ?? new URL("../public/motion.bin", import.meta.url), file);

process.stdout.write(`${Object.keys(shelf).length} clips, ${file.length} bytes\n`);
