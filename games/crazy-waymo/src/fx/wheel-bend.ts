import * as THREE from "three";

const left = { value: new THREE.Vector4(0, 0, 0, 0) };
const right = { value: new THREE.Vector4(0, 0, 0, 0) };
const sweep = { value: new THREE.Vector3() };

export const setWheelBend = (
  leftPoint: THREE.Vector3,
  rightPoint: THREE.Vector3,
  leftGrass: boolean,
  rightGrass: boolean,
  vx: number,
  vz: number,
) => {
  const speed = Math.hypot(vx, vz);
  const strength = THREE.MathUtils.smoothstep(speed, 0.2, 4);
  const scale = Math.min(0.13, 3.5 / Math.max(speed, 0.01));
  const dx = vx * scale;
  const dz = vz * scale;
  sweep.value.set(dx, dz, 1 / Math.max(dx * dx + dz * dz, 0.001));
  left.value.set(leftPoint.x, leftPoint.y, leftPoint.z, leftGrass ? strength : 0);
  right.value.set(rightPoint.x, rightPoint.y, rightPoint.z, rightGrass ? strength : 0);
};

export const applyWheelBend = (shader: Parameters<THREE.Material["onBeforeCompile"]>[0]) => {
  shader.uniforms.uWheelLeft = left;
  shader.uniforms.uWheelRight = right;
  shader.uniforms.uWheelSweep = sweep;
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `
#include <common>
uniform vec4 uWheelLeft;
uniform vec4 uWheelRight;
uniform vec3 uWheelSweep;
float wheelBend(vec3 root, vec4 contact) {
  vec2 d = root.xz - contact.xz;
  float t = clamp(-dot(d, uWheelSweep.xy) * uWheelSweep.z, 0.0, 1.0);
  d += t * uWheelSweep.xy;
  // Park tiles sit above their suspension floor. The vertical gate still
  // keeps a taxi on an overpass from flattening plants beneath the deck.
  float reach = 1.0 - smoothstep(0.03, 0.37, dot(d,d));
  float vertical = 1.0 - smoothstep(0.75, 1.6, abs(root.y - contact.y));
  return contact.w * reach * vertical * (1.0 - t*t);
}
`,
    )
    .replace(
      "#include <project_vertex>",
      `
if (uWheelLeft.w + uWheelRight.w > 0.0) {
  float bend = max(wheelBend(anchor, uWheelLeft), wheelBend(anchor, uWheelRight));
  transformed.y *= 1.0 - 0.83 * bend;
  transformed.x += bend * max(0.0, position.y) * 0.58;
}
#include <project_vertex>
`,
    );
};
