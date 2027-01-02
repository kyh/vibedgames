declare module "three/addons/libs/meshopt_simplifier.module.js" {
  export const MeshoptSimplifier: {
    supported: boolean;
    ready: Promise<void>;
    simplifyWithAttributes: (
      indices: Uint32Array,
      positions: Float32Array,
      stride: number,
      attributes: Float32Array,
      attributeStride: number,
      weights: number[],
      lock: null,
      target: number,
      error: number,
      flags: ("ErrorAbsolute" | "Permissive")[],
    ) => [Uint32Array, number];
  };
}
