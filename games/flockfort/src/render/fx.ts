import * as THREE from "three";

import { BRACE_RADIUS, BRACE_TIME } from "../shared/constants.ts";
import { PAINT } from "./palette.ts";

const MOTES = 420;
const WORDS = 18;
const RINGS = 14;

interface Mote {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  born: number;
  life: number;
  size: number;
  pull: number;
  color: string;
}

interface Burst {
  colors: string[];
  count: number;
  speed: number;
  size: number;
  life?: number;
  pull?: number;
  up?: number;
}

interface Fall {
  x: number;
  y: number;
  at: number;
  down: boolean;
}

const wordCanvas = (text: string, color: string) => {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 128;
  const g = canvas.getContext("2d");

  if (g) {
    g.font = "800 72px 'Baloo 2', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 18;
    g.strokeStyle = PAINT.ink;
    g.strokeText(text, 192, 70);
    g.fillStyle = color;
    g.fillText(text, 192, 70);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  return texture;
};

const dentTexture = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext("2d");

  if (g) {
    const soft = g.createRadialGradient(64, 64, 6, 64, 64, 63);
    soft.addColorStop(0, "rgba(74, 52, 40, 0.95)");
    soft.addColorStop(0.55, "rgba(98, 72, 52, 0.8)");
    soft.addColorStop(0.8, "rgba(150, 118, 78, 0.45)");
    soft.addColorStop(1, "rgba(150, 118, 78, 0)");
    g.fillStyle = soft;
    g.fillRect(0, 0, 128, 128);
  }

  return new THREE.CanvasTexture(canvas);
};

const DOME_VERT = `
varying vec3 vNormalAt;
varying vec3 vToEye;
varying float vHigh;
void main() {
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  vNormalAt = normalize(normalMatrix * normal);
  vToEye = normalize(-at.xyz);
  vHigh = position.y;
  gl_Position = projectionMatrix * at;
}`;

const DOME_FRAG = `
varying vec3 vNormalAt;
varying vec3 vToEye;
varying float vHigh;
uniform float uAge;
void main() {
  float rim = pow(1.0 - abs(dot(vNormalAt, vToEye)), 2.0);
  float foot = 1.0 - smoothstep(0.0, 0.55, vHigh);
  float band = smoothstep(0.93, 1.0, sin(vHigh * 5.0 - uAge * 6.0));
  float left = 1.0 - smoothstep(${(BRACE_TIME - 1).toFixed(1)}, ${BRACE_TIME.toFixed(1)}, uAge);
  float a = (0.13 + rim * 0.6 + foot * 0.75 + band * 0.22) * left;
  gl_FragColor = vec4(mix(vec3(1.0, 0.8, 0.28), vec3(1.0, 0.97, 0.8), rim + foot * 0.5), a);
  #include <colorspace_fragment>
}`;

/** Toy-box effects: painted motes, rings, floating words, honey, domes and falling boulders. */
export class Fx {
  readonly group = new THREE.Group();
  private readonly motes: Mote[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly words: {
    sprite: THREE.Sprite;
    born: number;
    x: number;
    y: number;
    z: number;
  }[] = [];
  private readonly prints = new Map<string, THREE.CanvasTexture>();
  private readonly rings: {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    born: number;
    life: number;
    to: number;
  }[] = [];
  private readonly domes: { mesh: THREE.Mesh; born: number }[] = [];
  private readonly blobs: {
    x0: number;
    z0: number;
    to: () => { x: number; y: number };
    born: number;
  }[] = [];
  private falls: Fall[] = [];
  private readonly scars: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; born: number }[] = [];
  private nextScar = 0;
  private readonly m = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly c = new THREE.Color();
  private nextWord = 0;
  private nextRing = 0;

  constructor() {
    const dent = dentTexture();
    dent.colorSpace = THREE.SRGBColorSpace;

    for (let i = 0; i < 6; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        depthWrite: false,
        map: dent,
        transparent: true,
      });

      const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 40), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.scars.push({ born: -99, mat, mesh });
      this.group.add(mesh);
    }

    this.mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      MOTES,
    );
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, this.c.set("#fff"));
    this.group.add(this.mesh);

    for (let i = 0; i < WORDS; i += 1) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ depthTest: false, toneMapped: false, transparent: true }),
      );

      sprite.visible = false;
      sprite.renderOrder = 9;
      this.words.push({ born: -9, sprite, x: 0, y: 0, z: 0 });
      this.group.add(sprite);
    }

    for (let i = 0; i < RINGS; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ depthWrite: false, transparent: true });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.rings.push({ born: -9, life: 1, mat, mesh, to: 1 });
      this.group.add(mesh);
    }
  }

  /** Where braces stand now. */
  get shields() {
    return this.domes.map((d) => ({ x: d.mesh.position.x, z: d.mesh.position.z }));
  }

  reset() {
    this.motes.length = 0;
    this.falls = [];
    this.blobs.length = 0;

    for (const dome of this.domes) {
      dome.mesh.removeFromParent();
    }

    this.domes.length = 0;
  }

  burst(x: number, y: number, z: number, now: number, b: Burst) {
    for (let i = 0; i < b.count && this.motes.length < MOTES; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = b.speed * (0.4 + Math.random() * 0.8);
      this.motes.push({
        born: now,
        color: b.colors[i % b.colors.length] ?? "#fff",
        life: (b.life ?? 0.6) * (0.7 + Math.random() * 0.6),
        pull: b.pull ?? 13,
        size: b.size * (0.6 + Math.random() * 0.8),
        vx: Math.cos(a) * v,
        vy: (b.up ?? 5) * (0.4 + Math.random() * 0.8),
        vz: Math.sin(a) * v,
        x,
        y,
        z,
      });
    }
  }

  dust(x: number, z: number, now: number, count = 3) {
    this.burst(x, 0.15, z, now, {
      colors: ["#fff3d2", "#e9dcae"],
      count,
      life: 0.4,
      pull: 1,
      size: 0.16,
      speed: 1.1,
      up: 0.9,
    });
  }

  ring(x: number, z: number, now: number, to: number, color: string, life = 0.5) {
    const ring = this.rings[this.nextRing % RINGS];
    this.nextRing += 1;

    if (ring) {
      Object.assign(ring, { born: now, life, to });
      ring.mat.color.set(color);
      ring.mesh.position.set(x, 0.09, z);
      ring.mesh.visible = true;
    }
  }

  word(text: string, x: number, y: number, z: number, now: number, color = "#ffffff", size = 1) {
    const word = this.words[this.nextWord % WORDS];
    this.nextWord += 1;

    if (!word) {
      return;
    }

    const key = `${text}|${color}`;
    let print = this.prints.get(key);

    if (!print) {
      print = wordCanvas(text, color);
      this.prints.set(key, print);
    }

    word.sprite.material.map = print;
    word.sprite.material.needsUpdate = true;
    word.sprite.scale.set(3.6 * size, 1.2 * size, 1);
    word.sprite.visible = true;
    Object.assign(word, { born: now, x, y, z });
  }

  /** The dent a boulder leaves. */
  scar(x: number, z: number, now: number, size: number) {
    const scar = this.scars[this.nextScar % this.scars.length];
    this.nextScar += 1;

    if (scar) {
      scar.born = now;
      scar.mesh.position.set(x, 0.045, z);
      scar.mesh.rotation.z = now % 6;
      scar.mesh.scale.setScalar(size);
    }
  }

  dome(x: number, z: number, now: number) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(BRACE_RADIUS, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.ShaderMaterial({
        depthWrite: false,
        fragmentShader: DOME_FRAG,
        side: THREE.DoubleSide,
        transparent: true,
        uniforms: { uAge: { value: 0 } },
        vertexShader: DOME_VERT,
      }),
    );

    mesh.position.set(x, 0, z);
    this.group.add(mesh);
    this.domes.push({ born: now, mesh });
  }

  fall(x: number, y: number, at: number, now: number) {
    this.falls.push({ at, down: false, x, y });
    this.ring(x, y, now, 3.2, "#ff5d4a", 0.9);
  }

  sling(x: number, z: number, to: () => { x: number; y: number }, now: number) {
    this.blobs.push({ born: now, to, x0: x, z0: z });
  }

  update(now: number, dt: number, rocks: THREE.InstancedMesh, landed: (f: Fall) => void) {
    this.mesh.count = 0;
    let n = 0;

    for (let i = this.motes.length - 1; i >= 0; i -= 1) {
      const p = this.motes[i];

      if (!p) {
        continue;
      }

      const age = (now - p.born) / p.life;

      if (age >= 1 || age < 0) {
        this.motes.splice(i, 1);
        continue;
      }

      p.vy -= p.pull * dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y = Math.max(p.size * 0.4, p.y + p.vy * dt);
      const size = p.size * (1 - age * age);
      this.m.makeScale(size, size, size).setPosition(p.x, p.y, p.z);
      this.mesh.setMatrixAt(n, this.m);
      this.mesh.setColorAt(n, this.c.set(p.color));
      n += 1;
    }

    this.mesh.count = this.updateBlobs(now, n);
    this.mesh.instanceMatrix.needsUpdate = true;

    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }

    for (const w of this.words) {
      const age = (now - w.born) / 0.95;
      w.sprite.visible = age >= 0 && age < 1;
      w.sprite.position.set(w.x, w.y + Math.min(1, age * 2.2) * 1.1, w.z);
      w.sprite.material.opacity = age > 0.7 ? (1 - age) / 0.3 : 1;
    }

    for (const r of this.rings) {
      const age = (now - r.born) / r.life;
      r.mesh.visible = age >= 0 && age < 1;
      r.mesh.scale.setScalar(Math.max(0.05, r.to * (1 - (1 - age) ** 3)));
      r.mat.opacity = Math.max(0, 0.9 * (1 - age));
    }

    for (const scar of this.scars) {
      const age = (now - scar.born) / 7;
      scar.mesh.visible = age >= 0 && age < 1;
      scar.mat.opacity = 0.8 * Math.min(1, (1 - age) * 2.5);
    }

    this.updateDomes(now);
    this.updateFalls(now, rocks, landed);
  }

  private updateBlobs(now: number, from: number) {
    let n = from;

    for (let i = this.blobs.length - 1; i >= 0; i -= 1) {
      const b = this.blobs[i];
      const k = b ? (now - b.born) / 0.4 : 2;

      if (!b || k >= 1 || k < 0) {
        this.blobs.splice(i, 1);
        continue;
      }

      const to = b.to();
      this.m
        .makeScale(0.3, 0.3, 0.3)
        .setPosition(
          b.x0 + (to.x - b.x0) * k,
          1.6 + Math.sin(k * Math.PI) * 2.2,
          b.z0 + (to.y - b.z0) * k,
        );

      if (n < MOTES) {
        this.mesh.setMatrixAt(n, this.m);
        this.mesh.setColorAt(n, this.c.set(PAINT.gold));
        n += 1;
      }
    }

    return n;
  }

  private updateDomes(now: number) {
    for (let i = this.domes.length - 1; i >= 0; i -= 1) {
      const dome = this.domes[i];

      if (!dome) {
        continue;
      }

      const age = now - dome.born;

      if (age > BRACE_TIME || age < 0) {
        dome.mesh.removeFromParent();
        this.domes.splice(i, 1);
      } else {
        const swell = Math.min(1, age * 5);
        dome.mesh.scale.set(swell, swell * 0.6, swell);

        if (dome.mesh.material instanceof THREE.ShaderMaterial) {
          const { uAge } = dome.mesh.material.uniforms;

          if (uAge) {
            uAge.value = age;
          }
        }
      }
    }
  }

  private updateFalls(now: number, rocks: THREE.InstancedMesh, landed: (f: Fall) => void) {
    let n = 0;

    for (const f of this.falls) {
      const left = f.at - now;

      if (left <= 0 && !f.down) {
        f.down = true;
        landed(f);
      }

      if (left > -0.7 && n < 12) {
        const y = left > 0 ? 1.4 + left * left * 34 : 1.1;
        const flat = left > 0 ? 0 : Math.max(0, 1 + left / 0.18);
        const gone = left > -0.4 ? 1 : Math.max(0.01, 1 + (left + 0.4) / 0.3);
        this.v.set(f.x, y * gone, f.y);
        this.q.setFromAxisAngle(this.s.set(1, 0, 0), Math.max(0, left) * 5);
        this.s.set(gone * (1 + flat * 0.2), gone * (1 - flat * 0.28), gone * (1 + flat * 0.2));
        this.m.compose(this.v, this.q, this.s);
        rocks.setMatrixAt(n, this.m);
        n += 1;
      }
    }

    rocks.count = n;
    rocks.instanceMatrix.needsUpdate = true;
    this.falls = this.falls.filter((f) => f.at - now > -0.7);
  }
}
