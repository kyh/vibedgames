import * as THREE from "three";
import { SUN_GLSL } from "./sun.ts";

const POOL = 3;
const HEIGHT = 6.4;
const BELLY = 0.68;
const FALL = 0.035;
const HOLD = 0.26;
const LIFE = 0.62;
const NEAR = 0.5;
const BESIDE = 0.2;
const THIN = 0.3;
const WIDEST = 0.05;

const FINS = "4.0";
const TWIST = "1.05";
const RIDGE = "0.26";

const VERT = `
uniform vec3 uCentre;
uniform float uRadius;
uniform float uHeight;
uniform float uSeat;
varying vec3 vNormalW;
varying float vTurn;
varying float vClimb;
void main() {
  float t = uv.y;
  float belly = ${BELLY.toFixed(2)};
  float wide = t < belly
    ? mix(0.05, 1.0, pow(t / belly, 0.82))
    : pow(1.0 - (t - belly) / (1.0 - belly), 0.9);
  float high = t * uHeight;
  float turn = atan(position.z, position.x) * ${FINS} + high * ${TWIST};
  float lobe = sin(turn);
  vec3 world = uCentre + vec3(position.x, 0.0, position.z) * uRadius * wide * (1.0 + ${RIDGE} * lobe);
  world.y += high + uSeat * uHeight;
  vec3 across = vec3(-normal.z, 0.0, normal.x);
  float lean = t < belly ? -0.18 : 0.3;
  vNormalW = normal - across * (${FINS} * ${RIDGE} * cos(turn) / (1.0 + ${RIDGE} * lobe)) + vec3(0.0, lean, 0.0);
  vTurn = turn;
  vClimb = t;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const FRAG = `
uniform vec3 uCore;
uniform vec3 uEdge;
varying vec3 vNormalW;
varying float vTurn;
varying float vClimb;
void main() {
  float lobe = sin(vTurn);
  float aa = fwidth(lobe) + 0.02;
  float ridge = smoothstep(-0.1 - aa, -0.1 + aa, lobe);
  float spine = smoothstep(0.72 - aa, 0.72 + aa, lobe);
  float sun = smoothstep(-0.3, 0.8, dot(normalize(vNormalW), ${SUN_GLSL}));
  vec3 body = mix(uEdge, uCore, ridge);
  vec3 shade = mix(vec3(0.96, 0.8, 0.6), vec3(1.0), sun);
  gl_FragColor = vec4(body * shade + uCore * spine * 0.7, 1.0);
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
  const wide = Math.min(p.footprint * 0.22, WIDEST * eye.distanceTo(p.centre));
  p.radius.value = wide * punch * (1 - out * out);
};

/** Lances of light that slam down point first, stand for a beat and pinch shut. */
export class PillarPool {
  private readonly pillars: Pillar[] = [];
  private readonly geometry = new THREE.CylinderGeometry(1, 1, 1, 48, 40, true);

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < POOL; i += 1) {
      const centre = new THREE.Vector3();
      const radius = { value: 1 };
      const seat = { value: 1 };

      const mesh = new THREE.Mesh(
        this.geometry,
        new THREE.ShaderMaterial({
          fragmentShader: FRAG,
          uniforms: {
            uCentre: { value: centre },
            uCore: { value: new THREE.Color(1, 0.97, 0.82) },
            uEdge: { value: new THREE.Color(0xff_d4_52) },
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
