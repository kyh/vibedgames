import * as THREE from "three";
import { surfaceHeight } from "../data/terrain.ts";

const POOL = 6;
const NODES = 48;
const STRANDS = 3;

const VERT = `
#define TAU 6.283185307179586
attribute float aStrand;
uniform vec3 uAt;
uniform float uR;
uniform float uH;
uniform float uT;
uniform float uSeed;
varying float vV;
varying float vS;

vec3 path(float s, float lane) {
  float angle = uSeed + (lane / ${STRANDS.toFixed(1)}) * TAU + s * TAU * 1.35;
  float r = uR * (0.55 + 0.6 * sin(s * 2.7)) * (1.0 + lane * 0.12);
  return uAt + vec3(cos(angle) * r, s * uH * (0.82 + lane * 0.14), sin(angle) * r);
}

void main() {
  float head = min(1.0, uT * 1.7);
  float tail = smoothstep(0.28, 1.0, uT);
  float s = mix(tail, head, position.x);
  vec3 p = path(s, aStrand);
  vec3 q = path(s + 0.01, aStrand);
  vec3 along = normalize(q - p);
  vec3 side = normalize(cross(along, normalize(cameraPosition - p)));
  float taper = sin(clamp(position.x, 0.0, 1.0) * 3.14159);
  float wide = 0.17 * sqrt(uR) * taper * (1.0 - 0.6 * uT);
  vV = position.y;
  vS = position.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * wide, 1.0);
}`;

const FRAG = `
uniform vec3 uColor;
varying float vV;
varying float vS;
void main() {
  float heart = smoothstep(0.75, 0.35, abs(vV));
  vec3 col = mix(uColor, vec3(1.25, 1.22, 1.08), heart * (0.35 + 0.5 * vS));
  gl_FragColor = vec4(col, 0.96);
}`;

const stripGeometry = () => {
  const positions: number[] = [];
  const index: number[] = [];

  for (let i = 0; i < NODES; i += 1) {
    const t = i / (NODES - 1);
    positions.push(t, -1, 0, t, 1, 0);

    if (i < NODES - 1) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("aStrand", new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 2]), 1));
  geo.setIndex(index);
  geo.instanceCount = STRANDS;

  return geo;
};

interface Swirl {
  mesh: THREE.Mesh;
  life: number;
  span: number;
  uni: {
    uAt: { value: THREE.Vector3 };
    uColor: { value: THREE.Color };
    uH: { value: number };
    uR: { value: number };
    uSeed: { value: number };
    uT: { value: number };
  };
}

/** Ribbons that swoop up around a hero: level-ups, revives, ultimates. */
export class SwirlPool {
  private readonly geo = stripGeometry();
  private readonly swirls: Swirl[] = [];
  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    for (let i = 0; i < POOL; i += 1) {
      const uni = {
        uAt: { value: new THREE.Vector3() },
        uColor: { value: new THREE.Color() },
        uH: { value: 3 },
        uR: { value: 1 },
        uSeed: { value: 0 },
        uT: { value: 0 },
      };

      const mesh = new THREE.Mesh(
        this.geo,
        new THREE.ShaderMaterial({
          depthWrite: false,
          fragmentShader: FRAG,
          side: THREE.DoubleSide,
          transparent: true,
          uniforms: uni,
          vertexShader: VERT,
        }),
      );

      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.renderOrder = 8;
      scene.add(mesh);
      this.swirls.push({ life: 0, mesh, span: 1, uni });
    }
  }

  rise(x: number, y: number, color: number, h = 3.4, r = 1, life = 0.9) {
    const s = this.swirls.find((e) => e.life <= 0);

    if (!s) {
      return;
    }

    s.life = life;
    s.span = life;
    s.uni.uAt.value.set(x, surfaceHeight(x, y) + 0.1, y);
    s.uni.uColor.value.setHex(color);
    s.uni.uH.value = h;
    s.uni.uR.value = r;
    s.uni.uSeed.value = Math.random() * 6;
    s.uni.uT.value = 0;
    s.mesh.visible = true;
  }

  update(dt: number) {
    for (const s of this.swirls) {
      if (s.life <= 0) {
        continue;
      }

      s.life -= dt;
      s.uni.uT.value = 1 - Math.max(0, s.life) / s.span;
      s.mesh.visible = s.life > 0;
    }
  }

  clear() {
    for (const s of this.swirls) {
      s.life = 0;
      s.mesh.visible = false;
    }
  }

  dispose() {
    for (const s of this.swirls) {
      this.scene.remove(s.mesh);

      if (s.mesh.material instanceof THREE.Material) {
        s.mesh.material.dispose();
      }
    }

    this.geo.dispose();
  }
}
