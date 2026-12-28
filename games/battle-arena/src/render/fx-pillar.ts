import * as THREE from "three";
import { SUN_GLSL } from "./sun.ts";

const POOL = 3;
const HEIGHT = 16;
const FALL = 0.035;
const HOLD = 0.26;
const LIFE = 0.62;
const NEAR = 0.5;
const BESIDE = 0.2;
const THIN = 0.3;
const WIDEST = 0.052;

const VERT = `
uniform vec3 uCentre;
uniform float uRadius;
uniform float uHeight;
uniform float uSeat;
varying vec3 vNormalW;
varying vec3 vWorld;
varying float vClimb;
varying float vHigh;
void main() {
  float t = uv.y;
  float skirt = 0.75 * pow(1.0 - t, 9.0) + 0.3 * t;
  float high = mix(uSeat, 1.0, t) * uHeight;
  float strand = 0.5 + 0.5 * sin(atan(position.z, position.x) * 5.0 + high * 0.95);
  float swell = 0.1 * pow(strand, 0.6) + 0.04 * sin(high * 2.3);
  vec3 world = uCentre + vec3(position.x, 0.0, position.z) * uRadius * (1.0 + skirt + swell);
  world.y += high;
  vNormalW = normal;
  vWorld = world;
  vClimb = t;
  vHigh = high;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const FRAG = `
uniform vec3 uCore;
uniform vec3 uEdge;
varying vec3 vNormalW;
varying vec3 vWorld;
varying float vClimb;
varying float vHigh;
void main() {
  vec3 toEye = cameraPosition - vWorld;
  float facing = abs(dot(normalize(vNormalW.xz), normalize(toEye.xz)));
  float aa = fwidth(facing) + 0.01;
  float core = smoothstep(0.62 - aa, 0.62 + aa, facing);
  float cap = 1.0 - smoothstep(0.55, 1.0, vClimb);
  if (cap < 0.02) discard;
  vec3 out3 = normalize(vec3(vNormalW.x, 0.0, vNormalW.z));
  float turn = atan(out3.z, out3.x) * 5.0 + vHigh * 0.95;
  float strand = 0.5 + 0.5 * sin(turn);
  float groove = 1.0 - smoothstep(0.02, 0.34, strand);
  vec3 across = vec3(-out3.z, 0.35, out3.x);
  vec3 bent = normalize(out3 - across * cos(turn) * 0.75);
  float sun = smoothstep(-0.35, 0.75, dot(bent, ${SUN_GLSL}));
  float heart = smoothstep(0.35, 0.95, facing);
  vec3 body = mix(uEdge, uCore, max(core * (1.0 - groove * 0.45), heart * 0.8));
  vec3 shade = mix(vec3(0.86, 0.6, 0.36), vec3(1.0), sun);
  gl_FragColor = vec4(body * shade * mix(1.0, 0.84, groove), cap);
}`;

interface Pillar {
  mesh: THREE.Mesh;
  centre: THREE.Vector3;
  radius: { value: number };
  seat: { value: number };
  footprint: number;
  t: number;
  live: boolean;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

const pose = (p: Pillar, eye: THREE.Vector3) => {
  const out = clamp01((p.t - HOLD) / (LIFE - HOLD));
  const punch = 1 + 0.5 * (1 - clamp01((p.t - FALL) / 0.12));
  p.seat.value = 1 - clamp01(p.t / FALL);
  const wide = Math.min(p.footprint * 0.2, WIDEST * eye.distanceTo(p.centre));
  p.radius.value = wide * punch * (1 - out * out);
};

/** Solid shafts of light that slam down, stand for a beat and pinch shut. */
export class PillarPool {
  private readonly pillars: Pillar[] = [];
  private readonly geometry = new THREE.CylinderGeometry(1, 1, 1, 40, 30, true);

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < POOL; i += 1) {
      const centre = new THREE.Vector3();
      const radius = { value: 1 };
      const seat = { value: 1 };

      const mesh = new THREE.Mesh(
        this.geometry,
        new THREE.ShaderMaterial({
          fragmentShader: FRAG,
          transparent: true,
          uniforms: {
            uCentre: { value: centre },
            uCore: { value: new THREE.Color(1, 0.97, 0.82) },
            uEdge: { value: new THREE.Color(0xff_c8_3a) },
            uHeight: { value: HEIGHT },
            uRadius: radius,
            uSeat: seat,
          },
          vertexShader: VERT,
        }),
      );

      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.renderOrder = 6;
      scene.add(mesh);
      this.pillars.push({ centre, footprint: 1, live: false, mesh, radius, seat, t: 0 });
    }
  }

  /** Slam a column down at a spot. Its width follows the zone it marks, but
   *  one close to the eye stays narrow, so it never fills the view. */
  strike(at: THREE.Vector3, footprint: number, eye: THREE.Vector3) {
    const p = this.pillars.find((e) => !e.live);

    if (!p) {
      return;
    }

    p.live = true;
    p.t = 0;
    p.footprint = footprint;
    p.centre.copy(at);
    p.mesh.visible = true;
    pose(p, eye);
  }

  update(dt: number, real: number, eye: THREE.Vector3) {
    for (const p of this.pillars) {
      if (!p.live) {
        continue;
      }

      p.t += p.t < FALL ? real : dt;

      if (p.t >= LIFE) {
        p.live = false;
        p.mesh.visible = false;
        continue;
      }

      pose(p, eye);
    }
  }

  /** Is someone at sim (x, y) inside a standing shaft, or anywhere behind it as
   *  seen from `eye`? */
  hides(x: number, y: number, eye: THREE.Vector3) {
    const far = Math.hypot(eye.x - x, eye.z - y) || 1;
    const dx = (eye.x - x) / far;
    const dz = (eye.z - y) / far;

    return this.pillars.some(({ centre, live, radius }) => {
      const wide = radius.value;

      if (!live || wide <= THIN) {
        return false;
      }

      const rx = centre.x - x;
      const rz = centre.z - y;
      const along = rx * dx + rz * dz;
      const aside = Math.abs(rz * dx - rx * dz);

      return (
        Math.hypot(rx, rz) < wide + NEAR || (along > 0 && along < far && aside < wide + BESIDE)
      );
    });
  }

  clear() {
    for (const p of this.pillars) {
      p.live = false;
      p.mesh.visible = false;
    }
  }

  dispose() {
    for (const p of this.pillars) {
      p.mesh.removeFromParent();

      if (p.mesh.material instanceof THREE.Material) {
        p.mesh.material.dispose();
      }
    }

    this.pillars.length = 0;
    this.geometry.dispose();
  }
}
