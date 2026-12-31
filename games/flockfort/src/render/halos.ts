import * as THREE from "three";

import { lie } from "./lie.ts";

const MOST = 40;

/** A lamp's flame: where it hangs and how far its glow spreads. */
export interface Flame {
  x: number;
  y: number;
  z: number;
  size: number;
}

/** The soft burst of light round every flame at night, so a pool has a lamp to come from. */
export class Halos {
  readonly mesh: THREE.Points;
  private readonly at = new THREE.BufferAttribute(new Float32Array(MOST * 3), 3);
  private readonly wide = new THREE.BufferAttribute(new Float32Array(MOST), 1);
  private readonly lit = { value: 0 };
  private readonly tall = { value: 1 };

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", this.at);
    geometry.setAttribute("aSize", this.wide);
    this.mesh = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fragmentShader: `
          uniform float uLit;
          void main() {
            vec2 p = gl_PointCoord * 2.0 - 1.0;
            float d = length(p);
            float soft = pow(max(0.0, 1.0 - d), 2.6) * 0.62;
            float core = smoothstep(0.075, 0.05, d) * 0.55;
            gl_FragColor = vec4((vec3(1.0, 0.5, 0.16) * soft + vec3(0.5, 0.42, 0.2) * core) * uLit, 1.0);
          }`,
        transparent: true,
        uniforms: { uLit: this.lit, uTall: this.tall },
        vertexShader: `
          attribute float aSize;
          uniform float uTall;
          void main() {
            vec4 seen = viewMatrix * vec4(position, 1.0);
            seen.z += 0.5;
            gl_Position = projectionMatrix * seen;
            gl_PointSize = aSize * uTall * projectionMatrix[1][1] / gl_Position.w;
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** Light these flames, by how far night has fallen, on a canvas so many pixels tall. */
  light(flames: Flame[], night: number, tall: number) {
    const lit = flames.slice(0, MOST);

    for (const [i, { size, x, y, z }] of lit.entries()) {
      this.at.setXYZ(i, x, y + lie(x, z), z);
      this.wide.setX(i, size);
    }

    this.at.needsUpdate = true;
    this.wide.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, lit.length);
    this.mesh.visible = night > 0.02;
    this.lit.value = night;
    this.tall.value = tall;
  }
}
