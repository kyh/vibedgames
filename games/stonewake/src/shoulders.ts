import type * as T from "three";

const lateral = ["Shoulder", "Arm", "ForeArm"];
const torso = ["Spine2", "Spine1", "Spine", "Neck", "Head", "Hips"];
const channels = lateral.length + torso.length;
const centerLine = 2450 / 32_767;
const shoulderPasses = 16;
const elbowPasses = 5;

const palette = (bones: T.Bone[], side: string) => {
  const names = [...lateral.map((part) => side + part), ...torso];

  return names.map((name) => bones.findIndex((b) => b.name === `mixamorig${name}`));
};

const collect = (
  mesh: T.SkinnedMesh,
  joint: Uint8Array,
  weight: Uint8Array,
  left: number[],
  right: number[],
) => {
  const position = mesh.geometry.getAttribute("position");
  const seams = new Map<number, number>();
  const sources = new Int32Array(position.count).fill(-1);
  const values = new Float32Array(position.count * channels);
  const codes = mesh.skeleton.bones.map((_, i) => Math.max(left.indexOf(i), right.indexOf(i)));

  for (let i = 0; i < position.count; i += 1) {
    const x = Math.round(position.getX(i) * 32_767);
    let active = false;
    let outside = Math.abs(position.getX(i)) < centerLine;

    for (let j = 0; j < 4; j += 1) {
      const w = weight[4 * i + j] ?? 0;

      if (!w) {
        continue;
      }

      const code = codes[joint[4 * i + j] ?? -1] ?? -1;

      if (code < 0) {
        outside = true;
      } else {
        active ||= code < 2 || code === 3 || code === 4;
        values[i * channels + code] = w;
      }
    }

    if (!active || outside) {
      continue;
    }

    // WARNING: Weld packed 16-bit positions for weight solving only. UVs and normals stay split.
    const y = Math.round(position.getY(i) * 32_767);
    const z = Math.round(position.getZ(i) * 32_767);
    const key = x + 65_536 * (y + 65_536 * z);
    const source = seams.get(key) ?? i;
    seams.set(key, source);
    sources[i] = source;
  }

  return { position, unique: [...seams.values()], sources, values };
};

type Surface = ReturnType<typeof collect>;

const connections = ({ position, sources }: Surface, index: T.BufferAttribute) => {
  const edges: number[] = [];

  for (let t = 0; t < index.count; t += 1) {
    const a = sources[index.getX(t)] ?? -1;

    if (a < 0) {
      continue;
    }

    const n = index.getX(t % 3 === 2 ? t - 2 : t + 1);
    const neighbor = sources[n] ?? -1;
    const b = neighbor < 0 ? n : neighbor;
    const dx = position.getX(a) - position.getX(b);
    const dy = position.getY(a) - position.getY(b);
    const dz = position.getZ(a) - position.getZ(b);
    const length = Math.hypot(dx, dy, dz);

    if (length) {
      edges.push(a * channels, b * channels, 1 / length);
    }
  }

  return edges;
};

const caelLining = [
  [8300, 781],
  [8301, 784],
  [8297, 774],
  [8302, 785],
  [8303, 785],
  [8304, 785],
  [18_051, 774],
  [18_048, 774],
  [8305, 783],
  [8306, 10_676],
  [8307, 10_688],
  [8308, 10_690],
  [8311, 782],
  [12_223, 783],
  [12_224, 10_676],
  [12_225, 10_688],
  [12_226, 10_678],
  [12_227, 10_678],
  [12_228, 10_687],
  [12_229, 10_690],
  [12_230, 10_691],
] as const;

const attachLining = ({ sources }: Surface, index: T.BufferAttribute, edges: number[]) => {
  // WARNING: The lining pairs use Cael's packed vertex order. Skip them after a remesh.
  if (
    sources.length !== 22_191 ||
    index.getX(16_656 * 3) !== 12_225 ||
    index.getX(11_456 * 3) !== 8302
  ) {
    return;
  }

  for (const [inside, sleeve] of caelLining) {
    const a = sources[inside] ?? -1;
    const b = sources[sleeve] ?? -1;

    if (a >= 0 && b >= 0) {
      edges.push(a * channels, b * channels, 340);
    }
  }
};

const diffuse = (surface: Surface, index: T.BufferAttribute) => {
  const { values, unique } = surface;
  const edges = connections(surface, index);
  attachLining(surface, index, edges);
  const next = new Float32Array(values.length);

  for (let pass = 0; pass < shoulderPasses; pass += 1) {
    next.fill(0);

    for (let e = 0; e < edges.length; e += 3) {
      const a = edges[e] ?? 0;
      const b = edges[e + 1] ?? 0;
      const scale = edges[e + 2] ?? 0;

      for (let j = 0; j < channels; j += 1) {
        next[a + j] = (next[a + j] ?? 0) + scale * (values[b + j] ?? 0);
      }
    }

    for (const i of unique) {
      const start = i * channels;

      const atElbow = (values[start + 2] ?? 0) > 30;

      if (pass >= elbowPasses && atElbow) {
        continue;
      }

      let sum = 0;

      for (let j = start; j < start + channels; j += 1) {
        sum += next[j] ?? 0;
      }

      if (sum) {
        const blend = atElbow ? 0.65 : 0.68;

        for (let j = start; j < start + channels; j += 1) {
          values[j] = (1 - blend) * (values[j] ?? 0) + ((blend * 255) / sum) * (next[j] ?? 0);
        }
      }
    }
  }
};

const restoreSeams = (sources: Int32Array, joint: Uint8Array, weight: Uint8Array) => {
  for (let i = 0; i < sources.length; i += 1) {
    const source = sources[i] ?? -1;

    if (source >= 0 && source !== i) {
      joint.copyWithin(i * 4, source * 4, source * 4 + 4);
      weight.copyWithin(i * 4, source * 4, source * 4 + 4);
    }
  }
};

const strongest = (order: Uint8Array, priorities: Float32Array) => {
  order.fill(0);

  for (let j = 1; j < priorities.length; j += 1) {
    const score = priorities[j] ?? 0;
    let k = Math.min(j, 4);

    while (k > 0 && score > (priorities[order[k - 1] ?? 0] ?? 0)) {
      if (k < 4) {
        order[k] = order[k - 1] ?? 0;
      }

      k -= 1;
    }

    if (k < 4) {
      order[k] = j;
    }
  }
};

const armInfluence = (weights: Float32Array, offset: number) =>
  (weights[offset] ?? 0) + (weights[offset + 1] ?? 0);

const pack = (
  surface: Surface,
  joint: Uint8Array,
  weight: Uint8Array,
  left: number[],
  right: number[],
  original: Float32Array,
) => {
  const { position, values, unique, sources } = surface;
  const order = new Uint8Array(4);
  const priorities = new Float32Array(channels);
  const blend = new Float32Array(channels);

  for (const i of unique) {
    const offset = i * channels;

    const arm = armInfluence(values, offset) + armInfluence(original, offset);

    if (arm < 1) {
      continue;
    }

    for (let j = 0; j < channels; j += 1) {
      const value = (values[offset + j] ?? 0) * 0.96 + (original[offset + j] ?? 0) * 0.04;
      blend[j] = value;
      priorities[j] = value * (j < lateral.length ? 2 : 1);
    }

    strongest(order, priorities);
    const ids = position.getX(i) > 0 ? left : right;
    const chest = order.find((j) => j >= lateral.length) ?? 3;
    let remainder = 255;

    for (let j = 0; j < 4; j += 1) {
      remainder -= blend[order[j] ?? 0] ?? 0;
    }

    let total = 0;
    let saved = 0;

    for (let j = 0; j < 4; j += 1) {
      const bone = order[j] ?? 0;
      total += (blend[bone] ?? 0) + (chest === bone ? remainder : 0);
      joint[4 * i + j] = ids[bone] ?? 0;
      weight[4 * i + j] = Math.round(total) - saved;
      saved = Math.round(total);
    }
  }

  restoreSeams(sources, joint, weight);
};

/**
 * Spread clavicle and arm weights across neighboring triangles once per shared fighter.
 * Keep the elbow transition narrow. Give the swinging arm priority when packing four
 * joints per vertex and return the remaining weight to the strongest torso joint.
 */
export const refineShoulders = (mesh: T.SkinnedMesh) => {
  const { geometry, skeleton } = mesh;
  const { index } = geometry;
  const joint = geometry.getAttribute("skinIndex").array;
  const weight = geometry.getAttribute("skinWeight").array;
  const left = palette(skeleton.bones, "Left");
  const right = palette(skeleton.bones, "Right");

  if (
    !index ||
    !(joint instanceof Uint8Array) ||
    !(weight instanceof Uint8Array) ||
    left.includes(-1) ||
    right.includes(-1)
  ) {
    return;
  }

  const surface = collect(mesh, joint, weight, left, right);
  const original = new Float32Array(surface.values);
  diffuse(surface, index);
  pack(surface, joint, weight, left, right, original);
};
