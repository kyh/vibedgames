import * as T from "three";
import type { Shared, Stage } from "./types.ts";

export interface SwarmOptions {
  /** The most alive at once. The oldest give way after that. */
  capacity: number;
  /** Names of the `vec4` attributes each one has. */
  slots: readonly string[];
  /** What one of them is made of. */
  form: T.BufferGeometry;
  material: T.Material;
  /** Left out: casts none. */
  depth?: T.Material;
  order?: number;
}

const createSwarm = ({ capacity, depth, material, order = 0, form, slots }: SwarmOptions) => {
  const stride = slots.length * 4;
  const data = new Float32Array(capacity * stride);
  const buffer = new T.InstancedInterleavedBuffer(data, stride, 1);
  buffer.setUsage(T.DynamicDrawUsage);
  const geometry = new T.InstancedBufferGeometry();
  geometry.setIndex(form.index);

  for (const [name, attribute] of Object.entries(form.attributes)) {
    geometry.setAttribute(name, attribute);
  }

  for (const [i, name] of slots.entries()) {
    geometry.setAttribute(name, new T.InterleavedBufferAttribute(buffer, 4, i * 4));
  }

  geometry.instanceCount = 0;
  const object = new T.Mesh(geometry, material);
  object.frustumCulled = false;
  object.visible = false;
  object.renderOrder = order;
  object.receiveShadow = true;

  if (depth) {
    object.customDepthMaterial = depth;
    object.castShadow = true;
  }

  let cursor = 0;
  let used = 0;
  let over = -1;
  let low = Infinity;
  let high = 0;

  buffer.onUpload(() => {
    low = Infinity;
    high = 0;
  });

  const put = (at: number, slot: number, x: number, y: number, z: number, w: number) => {
    const from = at + slot * 4;
    data[from] = x;
    data[from + 1] = y;
    data[from + 2] = z;
    data[from + 3] = w;
  };

  return {
    capacity,
    object,
    claim: (ends: number) => {
      const at = cursor * stride;
      cursor = (cursor + 1) % capacity;
      used = Math.max(used, at / stride + 1);
      over = Math.max(over, ends);
      low = Math.min(low, at);
      high = Math.max(high, at + stride);

      return at;
    },
    put,
    clear: () => {
      cursor = 0;
      used = 0;
      over = -1;
    },
    settle: (now: number) => {
      if (now > over) {
        cursor = 0;
        used = 0;
      }

      object.visible = used > 0;
      geometry.instanceCount = used;

      if (used > 0 && high > low) {
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(low, high - low);
        buffer.needsUpdate = true;
      }
    },
  };
};

type Swarm = ReturnType<typeof createSwarm>;

/**
 * Many copies of one form, moved by the graphics card alone: each is written once as it is born,
 * with the second it starts, and the shader works out the rest from `now`. One draw call,
 * kept by the stage under `key`.
 */
export const shareSwarm = (stage: Stage, key: string, make: (stage: Stage) => SwarmOptions) =>
  stage.share(key, (one) => {
    const swarm = createSwarm(make(one));

    return {
      clear: swarm.clear,
      object: swarm.object,
      swarm,
      update: () => {
        swarm.settle(one.now);
      },
    } satisfies Shared & { swarm: Swarm };
  }).swarm;

/** A flat card from -1 to 1. */
export const card = () =>
  new T.BufferGeometry()
    .setAttribute(
      "position",
      new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    )
    .setIndex([0, 1, 2, 0, 2, 3]);

/** A strip: x from 0 to 1 along it, y from -1 to 1 across. */
export const strip = (along: number, across = 1) => {
  const plane = new T.PlaneGeometry(1, 2, along, across);
  plane.translate(0.5, 0, 0);

  return new T.BufferGeometry()
    .setAttribute("position", plane.getAttribute("position"))
    .setIndex(plane.index);
};
