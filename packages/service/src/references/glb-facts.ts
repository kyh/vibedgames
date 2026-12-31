import { z } from "zod";

const MAGIC = 0x46_54_6c_67;
const JSON_CHUNK = 0x4e_4f_53_4a;
const HEADER_BYTES = 20;
const TRIANGLES = 4;
const CORNERS = 3;

const gltf = z.object({
  accessors: z
    .array(z.object({ count: z.number(), max: z.array(z.number()).optional() }))
    .default([]),
  animations: z
    .array(
      z.object({
        name: z.string().optional(),
        samplers: z.array(z.object({ input: z.number() })),
      }),
    )
    .default([]),
  meshes: z
    .array(
      z.object({
        primitives: z.array(
          z.object({
            attributes: z.record(z.string(), z.number()),
            indices: z.number().optional(),
            mode: z.number().default(TRIANGLES),
          }),
        ),
      }),
    )
    .default([]),
});

const jsonOf = (bytes: Uint8Array) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (
    bytes.byteLength < HEADER_BYTES ||
    view.getUint32(0, true) !== MAGIC ||
    view.getUint32(16, true) !== JSON_CHUNK
  ) {
    throw new Error("it is not a GLB");
  }

  const chunk = bytes.subarray(HEADER_BYTES, HEADER_BYTES + view.getUint32(12, true));

  return gltf.parse(JSON.parse(new TextDecoder().decode(chunk)));
};

/** What a GLB holds, read from the file itself: its animations by name, and its triangles. */
export const glbFacts = (bytes: Uint8Array) => {
  const { accessors, animations, meshes } = jsonOf(bytes);

  return {
    animations: animations.map(({ name, samplers }, i) => ({
      duration_ms: Math.round(
        1000 * Math.max(0, ...samplers.map(({ input }) => accessors[input]?.max?.[0] ?? 0)),
      ),
      name: name ?? `animation_${i}`,
    })),
    triangles: meshes
      .flatMap(({ primitives }) => primitives)
      .filter(({ mode }) => mode === TRIANGLES)
      .map(({ attributes, indices }) => accessors[indices ?? attributes.POSITION ?? -1]?.count ?? 0)
      .reduce((total, corners) => total + corners / CORNERS, 0),
  };
};
