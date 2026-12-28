import * as THREE from "three";

const CAP = 28;

const VERT = `
attribute vec4 aAt;     // world centre, radius
attribute vec4 aShape;  // life 0..1, turn, spikes, seed
attribute vec4 aTint;   // colour, how far it floats toward the eye
varying vec2 vP;
varying vec4 vShape;
varying vec3 vTint;
void main() {
  vP = position.xy * 2.0;
  vShape = aShape;
  vTint = aTint.rgb;
  vec4 mv = viewMatrix * vec4(aAt.xyz, 1.0);
  mv.xy += vP * aAt.w;
  mv.z += aTint.w;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
#define TAU 6.283185307179586
varying vec2 vP;
varying vec4 vShape;
varying vec3 vTint;

float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }

float star(vec2 p, float grow) {
  float r = length(p);
  float turn = (atan(p.y, p.x) + vShape.y) / TAU + 1.0;
  float at = turn * vShape.z;
  float id = mod(floor(at), vShape.z);
  float off = abs(fract(at) - 0.5) * 2.0;
  float reach = mix(0.5, 1.0, hash(id + vShape.w)) * grow;
  float edge = mix(reach, 0.22 * grow, pow(off, 0.42));
  return edge - r;
}

void main() {
  float t = vShape.x;
  float grow = min(1.0, 0.72 + t * 2.4) * (1.0 - smoothstep(0.32, 1.0, t));
  float body = star(vP, grow);
  float aa = fwidth(body) + 0.004;
  float a = smoothstep(0.0, aa, body);
  if (a < 0.02) discard;
  float core = smoothstep(0.0, aa, star(vP * 1.6, grow) );
  vec3 col = mix(mix(vTint, vec3(1.0, 0.95, 0.72), 0.12), vec3(1.9, 1.75, 1.35), core);
  gl_FragColor = vec4(col, a);
}`;

export interface StarOpts {
  spikes?: number;
  life?: number;
  turn?: number;
  /** How far it floats toward the eye, clear of the body it marks. */
  pull?: number;
}

const CROWDED = 3.2;

/** Solid spiked flashes: white heart, tinted edge, gone in a few frames. */
export class StarPool {
  private readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly rays = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly tint = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly life = new Float32Array(CAP);
  private readonly span = new Float32Array(CAP);
  private readonly color = new THREE.Color();
  private readonly scene: THREE.Scene;
  private next = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geo.setIndex(quad.getIndex());
    this.geo.setAttribute("position", quad.getAttribute("position"));

    for (const [name, attr] of [
      ["aAt", this.at],
      ["aShape", this.rays],
      ["aTint", this.tint],
    ] as const) {
      attr.setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(name, attr);
    }

    this.geo.instanceCount = CAP;

    this.mesh = new THREE.Mesh(
      this.geo,
      new THREE.ShaderMaterial({
        depthWrite: false,
        fragmentShader: FRAG,
        transparent: true,
        vertexShader: VERT,
      }),
    );

    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 13;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  pop(x: number, y: number, z: number, radius: number, color: number, opts: StarOpts = {}) {
    const { life = 0.16, pull = 0.9, spikes = 9, turn = Math.random() * 6 } = opts;
    const i = this.next;
    this.next = (i + 1) % CAP;
    this.life[i] = life;
    this.span[i] = life;
    this.at.setXYZW(i, x, y, z, radius * this.elbowRoom(i, x, z));
    this.rays.setXYZW(i, 0, turn, spikes, Math.floor(Math.random() * 60));
    this.color.setHex(color);
    this.tint.setXYZW(i, this.color.r, this.color.g, this.color.b, pull);
    this.at.needsUpdate = true;
    this.rays.needsUpdate = true;
    this.tint.needsUpdate = true;
    this.mesh.visible = true;
  }

  private elbowRoom(self: number, x: number, z: number) {
    let near = 0;

    for (let i = 0; i < CAP; i += 1) {
      const lit = i !== self && (this.life[i] ?? 0) > 0;

      if (lit && Math.hypot(this.at.getX(i) - x, this.at.getZ(i) - z) < CROWDED) {
        near += 1;
      }
    }

    return near === 0 ? 1 : Math.max(0.4, 0.8 - near * 0.15);
  }

  update(dt: number, real = dt) {
    if (!this.mesh.visible) {
      return;
    }

    let live = 0;

    for (let i = 0; i < CAP; i += 1) {
      const left = this.life[i] ?? 0;

      if (left <= 0) {
        continue;
      }

      const span = this.span[i] ?? 1;
      const now = left - (span - left < span * 0.25 ? real : dt);
      this.life[i] = now;

      if (now <= 0) {
        this.at.setW(i, 0);
        this.at.needsUpdate = true;
        continue;
      }

      live += 1;
      this.rays.setX(i, 1 - now / span);
    }

    this.rays.needsUpdate = true;
    this.mesh.visible = live > 0;
  }

  clear() {
    this.life.fill(0);

    for (let i = 0; i < CAP; i += 1) {
      this.at.setW(i, 0);
    }

    this.at.needsUpdate = true;
    this.mesh.visible = false;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.geo.dispose();

    if (this.mesh.material instanceof THREE.Material) {
      this.mesh.material.dispose();
    }
  }
}
