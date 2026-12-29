import * as THREE from "three";

import { BRACE_RADIUS, BRACE_TIME } from "../shared/constants.ts";
import { finish } from "./paint.ts";
import { PAINT } from "./palette.ts";
import { block } from "./shapes.ts";
import { Strokes } from "./strokes.ts";
import type { Stroke, StrokeKind } from "./strokes.ts";

const CHIPS = 260;
const WORDS = 18;
const TAU = Math.PI * 2;

/** A light side and a shaded side. */
export type Wash = readonly [tint: string, shade: string];

export const DUST: Wash = ["#fff6dc", "#e3cfa6"];
export const WOOL: Wash = ["#ffffff", "#cdd0f0"];
const GRASS: Wash = ["#b7dd52", "#5da84a"];
const FLASH: Wash = ["#fffdf0", "#ffcf4a"];
const GOLD: Wash = ["#fff3b0", "#f7b733"];
const HEART: Wash = ["#ff9db8", "#ec5f8a"];
const CLAW: Wash = ["#fffdf0", "#ff8a4c"];

interface Chip {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  born: number;
  life: number;
  size: number;
  long: number;
  turn: number;
  color: string;
}

interface Fall {
  x: number;
  y: number;
  at: number;
  down: boolean;
}

const some = (from: number, to: number) => from + Math.random() * (to - from);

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
  float light = rim * 0.6 + foot * 0.75 + band * 0.3;
  float a = (light > 0.62 ? 0.8 : light > 0.24 ? 0.36 : 0.14) * left;
  gl_FragColor = vec4(mix(vec3(1.0, 0.74, 0.22), vec3(1.0, 0.95, 0.7), step(0.24, light)), a);
  #include <colorspace_fragment>
}`;

/** Everything that happens for a moment: painted strokes, chips, words, domes, falling boulders. */
export class Fx {
  readonly group = new THREE.Group();
  private readonly strokes = new Strokes();
  private readonly chips: Chip[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly words: {
    sprite: THREE.Sprite;
    born: number;
    size: number;
    x: number;
    y: number;
    z: number;
  }[] = [];
  private readonly prints = new Map<string, THREE.CanvasTexture>();
  private readonly domes: { mesh: THREE.Mesh; born: number }[] = [];
  private readonly blobs: {
    x0: number;
    z0: number;
    to: () => { x: number; y: number };
    born: number;
  }[] = [];
  private falls: Fall[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly c = new THREE.Color();
  private nextWord = 0;

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      block(1, 1, 1),
      finish(new THREE.MeshLambertMaterial(), { brush: 0 }),
      CHIPS,
    );
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, this.c.set("#fff"));
    this.group.add(this.mesh, this.strokes.mesh);

    for (let i = 0; i < WORDS; i += 1) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ depthTest: false, transparent: true }),
      );

      sprite.visible = false;
      sprite.renderOrder = 9;
      this.words.push({ born: -9, size: 1, sprite, x: 0, y: 0, z: 0 });
      this.group.add(sprite);
    }
  }

  /** Where braces stand now. */
  get shields() {
    return this.domes.map((d) => ({ x: d.mesh.position.x, z: d.mesh.position.z }));
  }

  reset() {
    this.chips.length = 0;
    this.strokes.clear();
    this.falls = [];
    this.blobs.length = 0;

    for (const dome of this.domes) {
      dome.mesh.removeFromParent();
    }

    this.domes.length = 0;
  }

  private stroke(
    kind: StrokeKind,
    [tint, shade]: Wash,
    now: number,
    rest: Omit<Stroke, "kind" | "tint" | "shade">,
  ) {
    this.strokes.add({ kind, shade, tint, ...rest }, now);
  }

  private roll(x: number, z: number, now: number, count: number, wide: number, wash: Wash) {
    const start = Math.random() * TAU;

    for (let i = 0; i < count; i += 1) {
      const a = start + (i / count) * TAU + some(-0.2, 0.2);
      const speed = some(2.4, 4) * (0.7 + wide * 0.35);
      this.stroke("puff", wash, now, {
        drag: 5,
        grow: 1.7,
        life: some(0.45, 0.75),
        size: some(0.26, 0.42) * (0.8 + wide * 0.25),
        turn: some(0, TAU),
        vx: Math.cos(a) * speed,
        vy: some(0.6, 1.6),
        vz: Math.sin(a) * speed,
        x: x + Math.cos(a) * wide * 0.7,
        y: 0.25,
        z: z + Math.sin(a) * wide * 0.7,
      });
    }
  }

  private toss(
    kind: StrokeKind,
    wash: Wash,
    now: number,
    at: { x: number; y: number; z: number },
    count: number,
    size: number,
    speed: number,
  ) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * TAU;
      const out = speed * some(0.4, 1.1);
      this.stroke(kind, wash, now, {
        ...at,
        drag: 1.8,
        life: some(0.6, 1),
        pull: 9,
        size: size * some(0.7, 1.2),
        spin: some(-1.4, 1.4),
        turn: some(0, TAU),
        vx: Math.cos(a) * out,
        vy: speed * some(0.8, 1.5),
        vz: Math.sin(a) * out,
      });
    }
  }

  private flash(x: number, y: number, z: number, now: number, size: number, wash = FLASH) {
    this.stroke("star", wash, now, { grow: 1.25, life: 0.2, size, turn: some(0, TAU), x, y, z });
  }

  /** Solid bits of what broke. */
  chip(x: number, y: number, z: number, now: number, colors: string[], count: number, big: number) {
    for (let i = 0; i < count && this.chips.length < CHIPS; i += 1) {
      const a = Math.random() * TAU;
      const speed = some(1.6, 4.4) * (0.7 + big);
      this.chips.push({
        born: now,
        color: colors[i % colors.length] ?? "#fff",
        life: some(0.55, 0.95),
        long: some(1, 2.6),
        size: some(0.1, 0.2) * (0.7 + big),
        turn: some(0, TAU),
        vx: Math.cos(a) * speed,
        vy: some(4, 8) * (0.6 + big * 0.5),
        vz: Math.sin(a) * speed,
        x: x + Math.cos(a) * big * 0.6,
        y: y * some(0.4, 1.3),
        z: z + Math.sin(a) * big * 0.6,
      });
    }
  }

  /** A little dust at running feet. */
  scuff(x: number, z: number, now: number) {
    this.stroke("puff", DUST, now, {
      drag: 3,
      grow: 1.9,
      life: some(0.3, 0.45),
      size: some(0.13, 0.2),
      turn: some(0, TAU),
      vx: some(-0.5, 0.5),
      vy: some(0.7, 1.3),
      vz: some(-0.5, 0.5),
      x: x + some(-0.15, 0.15),
      y: 0.16,
      z: z + some(-0.15, 0.15),
    });
  }

  /** Taking off or landing. */
  thump(x: number, z: number, now: number, wide = 0.6) {
    this.roll(x, z, now, 7, wide, DUST);
    this.toss("leaf", GRASS, now, { x, y: 0.2, z }, 5, 0.13, 2.6);
  }

  /** A piece pops up out of the ground. */
  raise(x: number, z: number, now: number, wide: number) {
    this.roll(x, z, now, 6 + wide * 3, wide * 0.7, DUST);
    this.toss("leaf", GRASS, now, { x, y: 0.3, z }, 3 + wide * 2, 0.14, 3);
    this.toss("spark", GOLD, now, { x, y: 0.9, z }, 3, 0.26, 2.4);
  }

  /** Teeth on a wall. */
  gnaw(x: number, y: number, z: number, now: number, colors: string[]) {
    this.flash(x, y, z, now, 0.75);
    this.claw(x, y, z, now, 0.95);
    this.chip(x, y, z, now, colors, 6, 0.4);
  }

  claw(x: number, y: number, z: number, now: number, size: number) {
    this.stroke("claw", CLAW, now, { life: 0.28, size, turn: some(-0.7, 0.7), x, y, z });
  }

  /** A piece bursts. */
  smash(x: number, z: number, now: number, colors: string[], wide: number) {
    this.flash(x, 0.9, z, now, 0.9 + wide * 0.45);
    this.roll(x, z, now, 7 + wide * 3, wide * 0.6, DUST);
    this.chip(x, 0.9, z, now, colors, 10 + wide * 7, 0.45 + wide * 0.22);
    this.ring(x, z, now, 1.3 + wide * 0.8, "#fff3d2", 0.4);
  }

  /** Leaves off a bitten tree. */
  rustle(x: number, z: number, now: number, felled: boolean) {
    const at = { x, y: felled ? 1.2 : 1.8, z };
    this.toss("leaf", ["#c9e85a", "#4fae4d"], now, at, felled ? 26 : 8, 0.24, felled ? 4.4 : 3);
    this.claw(x, 1.2, z, now, 0.9);

    if (felled) {
      this.roll(x, z, now, 9, 0.8, DUST);
      this.chip(x, 0.8, z, now, [PAINT.bark, PAINT.woodLight], 9, 0.5);
    }
  }

  /** The wool comes off. */
  shear(x: number, z: number, now: number) {
    this.flash(x, 1, z, now, 1.7);
    this.claw(x, 1.1, z, now, 1.5);

    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * TAU + some(-0.2, 0.2);
      const speed = some(2.4, 5.4);
      this.stroke("puff", WOOL, now, {
        drag: 2.6,
        grow: 0.8,
        life: some(0.6, 1),
        pull: 5,
        size: some(0.2, 0.42),
        spin: some(-0.5, 0.5),
        turn: some(0, TAU),
        vx: Math.cos(a) * speed,
        vy: some(2, 6),
        vz: Math.sin(a) * speed,
        x,
        y: 0.9,
        z,
      });
    }
  }

  /** Gone in a ball of wool. */
  poof(x: number, z: number, now: number) {
    this.toss("puff", WOOL, now, { x, y: 0.8, z }, 8, 0.36, 2.2);
  }

  /** Out of the pen. */
  free(x: number, z: number, now: number, color: string) {
    this.flash(x, 1, z, now, 1.5);
    this.toss("heart", HEART, now, { x, y: 2, z }, 6, 0.3, 4.2);
    this.toss("spark", GOLD, now, { x, y: 1.4, z }, 8, 0.32, 5);
    this.toss("puff", WOOL, now, { x, y: 0.8, z }, 7, 0.24, 3.6);
    this.ring(x, z, now, 2.6, "#fffbe6", 0.5);
    this.ring(x, z, now, 3.4, color, 0.6, 0.08);
  }

  /** Something bought: a twinkle. */
  twinkle(x: number, z: number, now: number) {
    this.toss("spark", GOLD, now, { x, y: 1.7, z }, 9, 0.32, 2.6);
  }

  /** Lines of speed where a bite met only air. */
  whiff(x: number, z: number, now: number) {
    for (let i = 0; i < 5; i += 1) {
      const a = some(0, TAU);
      this.stroke("streak", ["#ffffff", "#ffffff"], now, {
        life: 0.25,
        size: some(0.4, 0.7),
        turn: a,
        x: x - Math.sin(a) * 0.7,
        y: 1 + Math.cos(a) * 0.6,
        z,
      });
    }
  }

  ring(x: number, z: number, now: number, to: number, color: string, life = 0.5, wait = 0) {
    this.stroke("ring", [color, color], now, {
      grow: 5,
      life,
      size: to / 4,
      turn: some(0, TAU),
      wait,
      x,
      y: 0.08,
      z,
    });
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
    Object.assign(word, { born: now, size, x, y, z });
  }

  /** A boulder comes down. */
  crater(x: number, z: number, now: number) {
    this.stroke("dent", ["#a58358", "#6f5546"], now, { life: 7, size: 2.6, x, y: 0.05, z });
    this.flash(x, 0.8, z, now, 2.6);
    this.roll(x, z, now, 18, 1.6, DUST);
    this.chip(x, 0.6, z, now, [PAINT.stone, PAINT.stoneLight, PAINT.path], 26, 1.2);
    this.ring(x, z, now, 4.4, "#fff3d2", 0.5);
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
    this.updateChips(now, dt);
    this.updateBlobs(now);
    this.strokes.update(now, dt);

    for (const w of this.words) {
      const age = (now - w.born) / 0.95;
      w.sprite.visible = age >= 0 && age < 1;
      w.sprite.position.set(w.x, w.y + Math.min(1, age * 2.2) * 1.1, w.z);
      const pop = w.size * (1 + 0.45 * Math.max(0, 1 - age * 6) - 0.5 * Math.max(0, 1 - age * 16));
      w.sprite.scale.set(3.6 * pop, 1.2 * pop, 1);
      w.sprite.material.opacity = age > 0.7 ? (1 - age) / 0.3 : 1;
    }

    this.updateDomes(now);
    this.updateFalls(now, rocks, landed);
  }

  private updateChips(now: number, dt: number) {
    let n = 0;

    for (let i = this.chips.length - 1; i >= 0; i -= 1) {
      const p = this.chips[i];
      const age = p ? (now - p.born) / p.life : 1;

      if (!p || age >= 1 || age < 0) {
        this.chips.splice(i, 1);
        continue;
      }

      p.vy -= 19 * dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y += p.vy * dt;

      if (p.y < p.size * 0.5) {
        p.y = p.size * 0.5;
        p.vy = Math.abs(p.vy) * 0.35;
        p.vx *= 0.55;
        p.vz *= 0.55;
      }

      const size = p.size * Math.min(1, (1 - age) * 3.4);
      const spin = p.turn + age * (3 + p.turn);
      this.v.set(p.x, p.y, p.z);
      this.q.setFromEuler(this.e.set(spin, p.turn, spin * 0.7));
      this.m.compose(this.v, this.q, this.s.set(size * p.long, size, size * 0.8));
      this.mesh.setMatrixAt(n, this.m);
      this.mesh.setColorAt(n, this.c.set(p.color));
      n += 1;
    }

    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;

    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  private updateBlobs(now: number) {
    for (let i = this.blobs.length - 1; i >= 0; i -= 1) {
      const b = this.blobs[i];
      const k = b ? (now - b.born) / 0.4 : 2;

      if (!b || k >= 1 || k < 0) {
        this.blobs.splice(i, 1);

        if (b) {
          const to = b.to();
          this.toss("puff", GOLD, now, { x: to.x, y: 0.8, z: to.y }, 7, 0.2, 2.6);
        }

        continue;
      }

      const to = b.to();
      this.stroke("puff", GOLD, now, {
        grow: 0.4,
        life: 0.22,
        pull: 3,
        size: 0.42,
        turn: k * 9,
        x: b.x0 + (to.x - b.x0) * k,
        y: 1.6 + Math.sin(k * Math.PI) * 2.2,
        z: b.z0 + (to.y - b.z0) * k,
      });
    }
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
