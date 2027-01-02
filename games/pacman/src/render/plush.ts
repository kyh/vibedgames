import * as THREE from "three";

/** Brightens a material's silhouette in its own colour: light caught in felt, or bled through gummy. */
export const addRim = (mat: THREE.MeshStandardMaterial, strength: number, power = 2.5) => {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: new THREE.Vector2(strength, power) };
    shader.fragmentShader = `uniform vec2 uRim;\n${shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
      float rim = pow(max(1e-4, 1.0 - saturate(dot(normalize(vNormal), normalize(vViewPosition)))), uRim.y);
      totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(1.0), 0.35) * rim * uRim.x;`,
    )}`;
  };

  mat.customProgramCacheKey = () => "plush-rim";

  return mat;
};

/** Felted toy cloth, shared by everyone who walks the maze. */
export const plushMaterial = (color: THREE.ColorRepresentation, rim = 0.2) =>
  addRim(new THREE.MeshStandardMaterial({ color, roughness: 0.6 }), rim);
