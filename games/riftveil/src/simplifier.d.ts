declare module "three/addons/libs/meshopt_simplifier.module.js" {
  export const MeshoptSimplifier: {
    supported: boolean;
    ready: Promise<void>;
    simplify: (
      indices: Uint16Array,
      positions: Float32Array,
      stride: number,
      target: number,
      error: number,
      flags: ("Permissive" | "Regularize")[],
    ) => [Uint16Array, number];
  };
}
