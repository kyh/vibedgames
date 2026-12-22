import * as THREE from "three";

import { uniforms } from "./materials.ts";

const STREAKS = 900;

const vertex = `
  attribute float tip;
  uniform float clock;
  uniform vec3 eye;
  varying float fade;
  void main() {
    vec3 box = vec3(300., 200., 300.);
    vec3 p = position * box - vec3(clock * 45., clock * 260., 0.);
    p = mod(p - eye + box * .5, box) + eye - box * .5;
    p += vec3(4.5, -30., 0.) * tip;
    fade = 1. - smoothstep(60., 150., distance(p, eye));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }
`;

const fragment = `
  uniform vec4 wx;
  varying float fade;
  void main() {
    gl_FragColor = vec4(.82, .9, .92, wx.z * .55 * fade);
  }
`;

/** Storm rain: streaks wrapped in a box that rides with the camera, faded in by the storm amount. */
export const createRain = () => {
  const seeds = new Float32Array(STREAKS * 6);
  const tips = new Float32Array(STREAKS * 2);

  for (let i = 0; i < STREAKS; i += 1) {
    const x = Math.random();
    const y = Math.random();
    const z = Math.random();
    seeds.set([x, y, z, x, y, z], i * 6);
    tips[i * 2 + 1] = 1;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
  geometry.setAttribute("tip", new THREE.BufferAttribute(tips, 1));
  const eye = { value: new THREE.Vector3() };

  const lines = new THREE.LineSegments(
    geometry,
    new THREE.ShaderMaterial({
      depthWrite: false,
      fragmentShader: fragment,
      transparent: true,
      uniforms: { clock: uniforms.clock, eye, wx: uniforms.climate },
      vertexShader: vertex,
    }),
  );

  lines.frustumCulled = false;
  lines.renderOrder = 5;

  return { eye, lines };
};
