import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";
import type { BufferGeometry } from "three";

if (MeshoptSimplifier.supported) {
  await MeshoptSimplifier.ready;
}

/**
 * Takes triangles out of a mesh without touching its vertices. `map` names its texture coordinates,
 * `size` is one metre in its own units. Call the result with indices and how far the surface may
 * stray in metres. It weighs normals and texture too, so shading does not smear. `torn` lets
 * go of the seams in the texture as well, for shadows and the far distance.
 */
export const simplifier = (geometry: BufferGeometry, map: string, size: number, weight: number) => {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const coords = geometry.getAttribute(map);
  const points = new Float32Array(position.count * 3);
  const surface = new Float32Array(position.count * 5);

  for (let i = 0; i < position.count; i += 1) {
    points.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
    surface.set([normal.getX(i), normal.getY(i), normal.getZ(i)], i * 5);
    surface.set([coords.getX(i), coords.getY(i)], i * 5 + 3);
  }

  const weights = [0.02, 0.02, 0.02, weight, weight].map((w) => w * size);

  return (indices: Uint32Array, stray: number, torn = false) => {
    if (!MeshoptSimplifier.supported) {
      return indices;
    }

    const [kept] = MeshoptSimplifier.simplifyWithAttributes(
      indices,
      points,
      3,
      surface,
      5,
      weights,
      null,
      0,
      stray * size,
      torn ? ["ErrorAbsolute", "Permissive"] : ["ErrorAbsolute"],
    );

    return kept;
  };
};
