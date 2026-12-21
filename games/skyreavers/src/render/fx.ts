import * as THREE from "three";

import { PI, TAU, V, clamp, mix, mod, seeded, smooth } from "../core/math.ts";
import type { FxSink, Shot } from "../sim/types.ts";
import { glowMap, puffMap } from "./materials.ts";
import { C } from "./parts.ts";

type Kind = "spark" | "fire" | "smoke" | "scrap" | "ring" | "pulse" | "flash";

interface Particle {
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  r: number;
  c: number;
  kind: Kind;
  age: number;
}

interface Trail {
  a: THREE.Vector3;
  b: THREE.Vector3;
  width: number;
  color: number;
  life: number;
  age: number;
}

const Y = new THREE.Vector3(0, 1, 0);

const DARK_SMOKE = 0x3e_35_45;
const HOT_SMOKE = 0xff_85_2d;
const PALE_SMOKE = 0xe8_e0_d4;

const lateSmoke = (c: number) => (c === DARK_SMOKE ? 0x5c_4e_5c : 0xa8_9e_a0);

const shotLook = (b: Shot) => {
  if (b.bad) {
    return { color: 0xef_28_11, length: 5.2, tip: 0xff_45_13, width: b.flak ? 0.9 : 0.56 };
  }

  if (b.rocket) {
    return { color: 0xff_77_17, length: 9.82, tip: 0xf3_5b_19, width: 0.448 };
  }

  return { color: b.color, length: 7.76, tip: b.tip, width: 0.205 * b.size };
};

const pyroVertex = `
attribute vec3 origin;
attribute vec3 life;
varying vec2 vUv;
varying float vAge;
varying float vSeed;
void main() {
  vAge = life.y;
  vSeed = life.z;
  vUv = position.xy;
  vec4 v = viewMatrix * vec4(origin, 1.0);
  float scale = (0.56 + 0.54 * sin(3.1416 * vAge)) * (1.0 - 0.44 * vAge);
  v.xy += position.xy * min(-0.19 * v.z, life.x * 1.39) * scale;
  gl_Position = projectionMatrix * v;
}`;

const pyroFragment = `
varying vec2 vUv;
varying float vAge;
varying float vSeed;
float hash(vec2 p) {
  vec3 n = fract(p.xyx * vec3(0.1031, 0.103, 0.0973));
  n += dot(n, n.yzx + 33.33);
  return fract((n.x + n.y) * n.z);
}
float noise(vec2 p) {
  vec2 k = floor(p);
  vec2 q = fract(p);
  q = q * q * (3.0 - 2.0 * q);
  return mix(mix(hash(k), hash(k + vec2(1.0, 0.0)), q.x), mix(hash(k + vec2(0.0, 1.0)), hash(k + 1.0), q.x), q.y);
}
void main() {
  vec2 p = vUv;
  float t = vAge;
  vec2 q = p * 3.3 + vec2(vSeed * 7.0, vSeed - 1.9 * t);
  float twist = 0.43 * (noise(q) - 0.5) + 0.18 * (noise(2.7 * q) - 0.5) + 0.1 * (noise(5.5 * q) - 0.5);
  float d = length(p) + twist;
  float a = (1.0 - smoothstep(0.69, 0.78, d)) * (1.0 - smoothstep(0.45, 0.97, t));
  if (a < 0.003) discard;
  float heat = 1.0 - d * 0.68 - t * 0.93 - 0.1 * p.y + 0.08 * sin(17.0 * twist);
  vec3 c = mix(vec3(0.13, 0.09, 0.17), vec3(0.39, 0.21, 0.24), smoothstep(-0.12, 0.21, heat));
  c = mix(c, vec3(0.93, 0.19, 0.04), smoothstep(0.19, 0.27, heat));
  c = mix(c, vec3(1.0, 0.49, 0.05), smoothstep(0.32, 0.37, heat));
  c = mix(c, vec3(1.0, 0.82, 0.15), smoothstep(0.5, 0.54, heat));
  c = mix(c, vec3(1.0, 1.0, 0.79), smoothstep(0.6, 0.68, heat));
  c += vec3(0.41, 0.13, 0.03) * (1.0 - smoothstep(0.02, 0.13, abs(heat - 0.23)));
  gl_FragColor = vec4(c, a * mix(0.53, 0.95, smoothstep(0.09, 0.41, heat)));
}`;

const pyro = (parent: THREE.Object3D, capacity: number) => {
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(2, 2);
  g.index = quad.index;
  g.setAttribute("position", quad.getAttribute("position"));

  const origin = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
    THREE.DynamicDrawUsage,
  );

  const life = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
    THREE.DynamicDrawUsage,
  );

  g.setAttribute("origin", origin);
  g.setAttribute("life", life);
  g.instanceCount = 0;

  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      depthWrite: false,
      fragmentShader: pyroFragment,
      transparent: true,
      vertexShader: pyroVertex,
    }),
  );

  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  parent.add(mesh);

  return { capacity, g, life, origin };
};

const batch = (
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  max: number,
  opacity = 1,
  additive = false,
) => {
  const material = new THREE.MeshBasicMaterial({
    depthWrite: opacity === 1 && !additive,
    fog: false,
    opacity,
    transparent: opacity !== 1 || additive,
  });

  if (additive) {
    material.blending = THREE.AdditiveBlending;
    material.map = glowMap();
  }

  const m = new THREE.InstancedMesh(geometry, material, max);
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.setColorAt(0, new THREE.Color());
  m.count = 0;
  m.renderOrder = additive ? 3 : 1;
  parent.add(m);

  return m;
};

/** Every short-lived effect in one place, drawn as a handful of instanced batches each frame. */
export class Fx implements FxSink {
  private readonly parts: Particle[] = [];
  private readonly trails: Trail[] = [];
  private readonly rand = seeded(1724);
  private readonly o = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private readonly camera: THREE.Camera;
  private readonly embers: ReturnType<typeof pyro>;
  private readonly shards: THREE.InstancedMesh;
  private readonly chunks: THREE.InstancedMesh;
  private readonly vapor: THREE.InstancedMesh;
  private readonly rays: THREE.InstancedMesh;
  private readonly comets: THREE.InstancedMesh;
  private readonly bursts: THREE.InstancedMesh;
  private readonly rods: THREE.InstancedMesh;
  private readonly flashes: THREE.InstancedMesh;
  private readonly all: THREE.InstancedMesh[];
  eye = new THREE.Vector3();
  clock = 0;
  reduced = false;

  constructor(parent: THREE.Object3D, camera: THREE.Camera) {
    this.camera = camera;
    this.embers = pyro(parent, 360);
    this.shards = batch(parent, new THREE.OctahedronGeometry(1), 320);
    this.chunks = batch(parent, new THREE.BoxGeometry(1.7, 0.28, 1.1), 360);
    this.vapor = batch(parent, new THREE.PlaneGeometry(2.4, 2.4), 460, 0.9);

    if (this.vapor.material instanceof THREE.MeshBasicMaterial) {
      this.vapor.material.map = puffMap();
      this.vapor.material.alphaTest = 0.02;
    }

    this.rays = batch(parent, new THREE.CylinderGeometry(0.092, 0.903, 1, 5), 900, 0.82);
    this.comets = batch(parent, new THREE.SphereGeometry(1, 8, 6), 320);
    this.bursts = batch(parent, new THREE.TorusGeometry(1, 0.021, 4, 48), 48, 0.448);
    this.rods = batch(parent, new THREE.CylinderGeometry(1, 1, 1, 5), 700);
    this.flashes = batch(parent, new THREE.PlaneGeometry(1, 1), 120, 0.77, true);
    this.all = [
      this.shards,
      this.chunks,
      this.vapor,
      this.rays,
      this.comets,
      this.bursts,
      this.rods,
      this.flashes,
    ];
  }

  private dice(lo: number, hi: number) {
    return mix(lo, hi, this.rand());
  }

  clear() {
    this.parts.length = 0;
    this.trails.length = 0;
  }

  particle(p: THREE.Vector3, v: THREE.Vector3, life: number, r: number, c: number, kind: Kind) {
    if (this.parts.length < 720) {
      this.parts.push({ age: 0, c, kind, life, p: p.clone(), r, v });
    }
  }

  smoke(p: THREE.Vector3, r: number, hot = false) {
    this.particle(
      p,
      V(this.dice(-1, 1), this.dice(1, 6), this.dice(-1, 1)),
      this.dice(0.45, 0.937),
      r,
      hot ? HOT_SMOKE : DARK_SMOKE,
      "smoke",
    );
  }

  /** A pale vapour puff for rocket contrails: reads as a trail, not as debris. */
  vapour(p: THREE.Vector3, r: number) {
    this.particle(
      p,
      V(this.dice(-1, 1), this.dice(0, 2), this.dice(-1, 1)),
      0.42,
      r,
      PALE_SMOKE,
      "smoke",
    );
  }

  spark(p: THREE.Vector3, v: THREE.Vector3, color: number) {
    this.particle(p, v, 0.51, 0.278, color, "spark");
  }

  ring(p: THREE.Vector3, r: number, color: number) {
    this.particle(p, V(), 0.31, r, color, "ring");
  }

  trail(a: THREE.Vector3, b: THREE.Vector3, width: number, color: number, life = 0.31) {
    if (a.distanceToSquared(b) < 80 && this.trails.length < 420) {
      this.trails.push({ a: a.clone(), age: 0, b: b.clone(), color, life, width });
    }
  }

  arc(a: THREE.Vector3, b: THREE.Vector3) {
    const n = 4;

    for (let i = 0; i < n; i += 1) {
      this.particle(
        a.clone().lerp(b, (i + 0.5) / n),
        V(this.dice(-20, 20), this.dice(-20, 20), this.dice(-20, 20)),
        0.2,
        1.4,
        0x6c_de_ff,
        "flash",
      );
    }
  }

  flame(p: THREE.Vector3, v: THREE.Vector3) {
    if (this.rand() < 0.55) {
      this.particle(
        p.clone().addScaledVector(v, 0.02),
        v
          .clone()
          .multiplyScalar(this.dice(0.75, 1.05))
          .add(V(this.dice(-9, 9), this.dice(-4, 12), this.dice(-9, 9))),
        this.dice(0.32, 0.55),
        this.dice(1.7, 3.1),
        0xff_6a_14,
        "fire",
      );
    }
  }

  blast(p: THREE.Vector3, size = 1, minor = false) {
    const s = size * mix(0.475, 1, smooth(12, 104, p.distanceTo(this.eye)));
    const n = minor ? 5 : 19;
    const linger = size > 3 ? 1.9 : 1;

    for (let i = 0; i < n; i += 1) {
      const v = V(this.dice(-1, 1), this.dice(-1, 1), this.dice(-1, 1))
        .normalize()
        .multiplyScalar(this.dice(9, 51) * Math.sqrt(s));

      this.particle(
        p,
        v,
        this.dice(0.24, 0.625),
        this.dice(0.267, 0.534) * s,
        i % 2 ? C.lemon : C.ivory,
        "spark",
      );

      if (minor || i > 10) {
        continue;
      }

      const u = p.clone().addScaledVector(v, 0.093 * Math.sqrt(s));
      this.particle(
        u,
        v.clone().multiplyScalar(0.221),
        this.dice(0.29, 0.705) * linger,
        this.dice(1.39, 3.669) * s,
        i % 3 ? 0xff_57_14 : 0xff_ad_17,
        "fire",
      );

      this.smoke(u, (i % 2 ? 1.43 : 1.1) * s);

      this.particle(
        p,
        v.clone().multiplyScalar(0.577),
        this.dice(0.517, 1.226),
        this.dice(0.288, 0.884) * s,
        i % 2 ? C.steel : C.blood,
        "scrap",
      );
    }

    this.particle(p, V(), minor ? 0.14 : 0.354, (minor ? 1.74 : 8.1) * s, 0xff_f4_9f, "ring");
    this.particle(
      p,
      V(),
      minor ? 0.14 : 0.334,
      (minor ? 7 : 39) * s,
      minor ? 0xff_91_2a : 0xff_bf_47,
      "pulse",
    );

    if (!minor) {
      for (let i = 0; i < 8; i += 1) {
        const a = (TAU * i) / 8 + this.dice(-0.34, 0.34);

        const v = V(Math.cos(a), Math.sin(a), this.dice(-0.65, 0.65)).multiplyScalar(
          this.dice(23, 43) * s,
        );

        this.particle(
          p,
          v,
          this.dice(0.15, 0.389),
          s * 1.38,
          i % 2 ? 0xff_61_21 : 0xff_dd_63,
          "flash",
        );
      }
    }
  }

  update(dt: number) {
    this.clock += dt;

    for (let i = this.parts.length - 1; i >= 0; i -= 1) {
      const a = this.parts[i];

      if (!a) {
        continue;
      }

      a.age += dt;

      if (a.age > a.life) {
        this.parts.splice(i, 1);
        continue;
      }

      if (a.kind === "scrap" || a.kind === "spark") {
        a.v.y -= dt * 33;
      }

      a.p.addScaledVector(a.v, dt);
    }

    for (let i = this.trails.length - 1; i >= 0; i -= 1) {
      const t = this.trails[i];

      if (!t) {
        continue;
      }

      t.age += dt;

      if (t.age > t.life) {
        this.trails.splice(i, 1);
      }
    }
  }

  private stamp(m: THREE.InstancedMesh, c: number) {
    if (m.count >= m.instanceMatrix.count) {
      return;
    }

    this.o.updateMatrix();
    m.setMatrixAt(m.count, this.o.matrix);
    m.setColorAt(m.count, this.tint.setHex(c));
    m.count += 1;
  }

  shine(p: THREE.Vector3, size: number, c: number) {
    this.o.position.copy(p);
    this.o.quaternion.copy(this.camera.quaternion);
    this.o.scale.setScalar(size);
    this.stamp(this.flashes, c);
  }

  shaft(a: THREE.Vector3, b: THREE.Vector3, r: number, c: number) {
    const d = b.clone().sub(a);

    if (d.lengthSq() < 0.0001) {
      return;
    }

    this.o.position.copy(a).lerp(b, 0.5);
    this.o.scale.set(r, d.length(), r);
    this.o.quaternion.setFromUnitVectors(Y, d.normalize());
    this.stamp(this.rods, c);
  }

  beam(a: THREE.Vector3, b: THREE.Vector3, r: number, c: number) {
    const d = b.clone().sub(a);

    if (d.lengthSq() < 0.0001) {
      return;
    }

    this.o.position.copy(a).lerp(b, 0.5);
    this.o.scale.set(r, d.length(), r);
    this.o.quaternion.setFromUnitVectors(Y, d.normalize());
    this.stamp(this.rays, c);
  }

  comet(p: THREE.Vector3, r: number, c: number) {
    this.o.position.copy(p);
    this.o.quaternion.identity();
    this.o.scale.setScalar(r);
    this.stamp(this.comets, c);
  }

  halo(p: THREE.Vector3, r: number, c: number) {
    this.o.position.copy(p);
    this.o.quaternion.copy(this.camera.quaternion);
    this.o.scale.set(r, r, r * 0.4);
    this.stamp(this.bursts, c);
  }

  bolt(a: THREE.Vector3, b: THREE.Vector3, scale: number, seed: number) {
    let prev = a;
    const count = clamp(Math.ceil(a.distanceTo(b) * 0.115), 5, 24);
    const tick = Math.floor(this.clock * 37);

    for (let j = 1; j <= count; j += 1) {
      const t = j / count;

      const d = V(
        Math.sin(tick + j * 79 + seed),
        Math.cos(tick * 1.19 + j * 14 + seed),
        Math.cos(j * 27),
      ).multiplyScalar(Math.sin(PI * t) * 4.11 * scale);

      const next = a.clone().lerp(b, t).add(d);
      this.shaft(prev, next, 0.364 * scale, 0xdf_ff_ff);
      this.beam(prev, next, 1.194 * scale, 0x29_8e_ff);

      if (j % 5 === 2) {
        this.beam(next, next.clone().addScaledVector(d, 2.69), 1.39 * scale, 0x6c_de_ff);
        this.shine(next, 14 * scale, 0x52_dd_ff);
      }

      prev = next;
    }

    this.shine(b, 29 * scale, 0x69_ee_ff);
  }

  private ember(p: THREE.Vector3, u: number, r: number, seed: number) {
    const e = this.embers;
    const i = e.g.instanceCount;

    if (i >= e.capacity) {
      return;
    }

    e.origin.setXYZ(i, p.x, p.y, p.z);
    e.life.setXYZ(i, r, u, seed);
    e.g.instanceCount += 1;
  }

  /** Fire puffs for a hurt plane: a burning wing that streams back. */
  burning(root: THREE.Object3D, side: number, wing: number, clock: number) {
    for (let i = 0; i < 5; i += 1) {
      const u = mod(clock * 2.19 + i * 0.2, 1);

      const point = V(
        side * (wing + u * 0.373),
        0.376 + u * (1.08 + 0.21 * Math.cos(clock * 19)),
        2.01 + u * 2.13,
      );

      point.applyQuaternion(root.quaternion).add(root.position);
      this.ember(
        point,
        0.171 + 0.686 * u,
        (1.051 - 0.41 * u) * (0.91 + 0.148 * Math.sin(i + clock * 28)),
        i * 3.7 + side,
      );

      if (i === 2) {
        this.shine(point, 3.92, 0xff_51_21);
      }
    }
  }

  /** Reset the batches and draw particles, trails and every shot in flight. Specials stamp after this. */
  begin(shots: readonly Shot[]) {
    this.embers.g.instanceCount = 0;

    for (const m of this.all) {
      m.count = 0;
    }

    const { o } = this;

    for (const e of this.parts) {
      const u = e.age / e.life;
      const { r } = e;
      o.position.copy(e.p);
      o.rotation.set(u * 6.1, u * 11, r);

      if (e.kind === "pulse") {
        this.shine(e.p, r * (1.2 - u), e.c);
      } else if (e.kind === "flash") {
        this.beam(e.p, e.p.clone().addScaledVector(e.v, -e.age * 0.83), r * (1 - u), e.c);
      } else if (e.kind === "ring") {
        o.quaternion.copy(this.camera.quaternion);
        o.scale.set(r * (u + 0.23), r * (u + 0.23), r * (1.01 - u));
        this.stamp(this.bursts, e.c);
      } else if (e.kind === "spark") {
        o.scale.set(r * (1 - u), r * 5 * (1 - u), r * (1 - u));
        o.quaternion.setFromUnitVectors(Y, e.v.clone().normalize());
        this.stamp(this.shards, e.c);
      } else if (e.kind === "smoke") {
        o.quaternion.copy(this.camera.quaternion);
        o.rotateZ(r * 7 + e.life * 13);
        o.scale.setScalar(r * (0.45 + u * 2.67) * (1 - u * u));
        this.stamp(this.vapor, u > 0.32 && e.c !== PALE_SMOKE ? lateSmoke(e.c) : e.c);
      } else if (e.kind === "scrap") {
        o.scale.set(r * (1 - u), r * 2 * (1 - u), r * (1 - u));
        this.stamp(this.chunks, e.c);
      } else {
        this.ember(e.p, u, r, e.r * 9.011 + e.life * 22.1);
      }
    }

    for (const t of this.trails) {
      const dist = t.a.distanceTo(this.camera.position);

      if (dist < 14.48) {
        continue;
      }

      const width = t.width * (1 - t.age / t.life) * clamp((dist - 14.7) / 77, 0.248, 1.51);
      this.shaft(t.a, t.b, width * 0.588, t.color);
    }

    this.drawShots(shots);
  }

  private drawShots(shots: readonly Shot[]) {
    const { o } = this;

    for (const b of shots) {
      const vec = b.v.clone().normalize();
      const dist = b.p.distanceTo(this.camera.position);
      const look = shotLook(b);
      const r = look.width * clamp(dist / 95, b.bad ? 0.5 : 0.68, b.bad ? 2.3 : 3.17);
      const end = b.p.clone().addScaledVector(vec, -look.length);
      this.beam(b.p, end, r * 1.517, look.color);

      if (b.rocket) {
        this.shaft(b.p, b.p.clone().addScaledVector(vec, r * 2.96), r * 0.93, 0x34_21_31);
        this.shine(b.p, r * 11.37, 0xff_76_27);
        this.shaft(b.p, b.p.clone().addScaledVector(vec, -r * 5.22), 0.58 * r, 0xff_ed_78);
      } else if (!b.bad) {
        this.shine(b.p, 9.37 * r, b.color);
      }

      o.position.copy(b.p);
      o.quaternion.setFromUnitVectors(Y, vec);
      o.scale.set(r, r * (b.bad ? 1.24 : 3.64), r);
      this.stamp(this.comets, look.tip);

      if (b.bad || b.rocket) {
        o.position.addScaledVector(vec, r * 0.17);
        o.scale.multiplyScalar(0.638);
        o.position.addScaledVector(
          this.camera.position.clone().sub(o.position).normalize(),
          r * 0.557,
        );
        this.stamp(this.comets, b.bad ? 0xff_df_54 : C.ivory);
      }
    }
  }

  end() {
    if (this.embers.g.instanceCount) {
      this.embers.origin.needsUpdate = true;
      this.embers.life.needsUpdate = true;
    }

    for (const m of this.all) {
      m.instanceMatrix.needsUpdate = true;

      if (m.instanceColor) {
        m.instanceColor.needsUpdate = true;
      }
    }
  }
}
