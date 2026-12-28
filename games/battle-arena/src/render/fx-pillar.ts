import * as THREE from "three";

const POOL = 3;
const HEIGHT = 16;
const FALL = 0.035;
const HOLD = 0.26;
const LIFE = 0.62;
const NEAR = 0.5;
const BESIDE = 0.2;
const THIN = 0.3;

const VERT = `
uniform vec3 uCentre;
uniform float uRadius;
uniform float uHeight;
uniform float uSeat;
varying vec3 vNormalW;
varying vec3 vWorld;
varying float vClimb;
void main() {
  float t = uv.y;
  float skirt = 0.75 * pow(1.0 - t, 9.0) + 0.3 * t;
  vec3 world = uCentre + vec3(position.x, 0.0, position.z) * uRadius * (1.0 + skirt);
  world.y += mix(uSeat, 1.0, t) * uHeight;
  vNormalW = normal;
  vWorld = world;
  vClimb = t;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const FRAG = `
uniform vec3 uCore;
uniform vec3 uEdge;
varying vec3 vNormalW;
varying vec3 vWorld;
varying float vClimb;
void main() {
  vec3 toEye = cameraPosition - vWorld;
  float facing = abs(dot(normalize(vNormalW.xz), normalize(toEye.xz)));
  float aa = fwidth(facing) + 0.01;
  float core = smoothstep(0.62 - aa, 0.62 + aa, facing);
  float cap = 1.0 - smoothstep(0.55, 1.0, vClimb);
  if (cap < 0.02) discard;
  float turn = atan(vNormalW.z, vNormalW.x) * 7.0 + vWorld.y * 0.75;
  float groove = smoothstep(0.35, 0.9, sin(turn)) * 0.55;
  vec3 lit = mix(uEdge * 0.86, uEdge, smoothstep(0.1, 0.5, facing));
  gl_FragColor = vec4(mix(lit, uCore, core * (1.0 - groove)), cap);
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

const pose = (p: Pillar) => {
  const out = clamp01((p.t - HOLD) / (LIFE - HOLD));
  const punch = 1 + 0.5 * (1 - clamp01((p.t - FALL) / 0.12));
  p.seat.value = 1 - clamp01(p.t / FALL);
  p.radius.value = p.footprint * 0.26 * punch * (1 - out * out);
};

/** Solid shafts of light that slam down, stand for a beat and pinch shut. */
export class PillarPool {
  private readonly pillars: Pillar[] = [];
  private readonly geometry = new THREE.CylinderGeometry(1, 1, 1, 28, 12, true);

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

  /** Slam a column down on (x, groundY, z); its width follows the zone it marks. */
  strike(x: number, groundY: number, z: number, footprint: number) {
    const p = this.pillars.find((e) => !e.live);

    if (!p) {
      return;
    }

    p.live = true;
    p.t = 0;
    p.footprint = footprint;
    p.centre.set(x, groundY, z);
    p.mesh.visible = true;
    pose(p);
  }

  update(dt: number, real = dt) {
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

      pose(p);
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
