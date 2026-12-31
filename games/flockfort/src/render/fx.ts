import * as THREE from "three";

import { BRACE_RADIUS, BRACE_TIME } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import { FIELD, finish } from "./paint.ts";
import { PAINT } from "./palette.ts";
import { lie } from "./lie.ts";
import { block, crag } from "./shapes.ts";
import { Strokes } from "./strokes.ts";
import type { Stroke, StrokeKind } from "./strokes.ts";

const CHIPS = 260;
const WORDS = 18;

const SIT = 0.42;
const CRUMBLE = 0.07;
const TAU = Math.PI * 2;
const FLAT = new Set<StrokeKind>(["bloom", "claw", "crack", "crown", "dent", "ring"]);
const RISE = 0.7;
const EYE = { y: Math.sin(0.873), z: Math.cos(0.873) };

/** A light side and a shaded side. */
export type Wash = readonly [tint: string, shade: string];

export const DUST: Wash = ["#fff6dc", "#e3cfa6"];
export const WOOL: Wash = ["#ffffff", "#cdd0f0"];
const LEAF: Wash = ["#eaf59a", "#a5cf4a"];
const BRUSH: Wash = ["#a9d85a", "#5f9f45"];
const PINE: Wash = ["#4fae5f", "#2f7f63"];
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
  round: boolean;
  flat: number;
}

interface Fall {
  x: number;
  y: number;
  at: number;
  /** Whether it has picked a spot beside whoever stands below. */
  clear: boolean;
  down: boolean;
  split: boolean;
}

const CUTS = { bit: [1, 1.6], plank: [3, 5.5], rock: [0.9, 1.3], tile: [1.5, 2] } as const;

export type Stuff = "hay" | "leaf" | "roof" | "stone" | "wood";

const STUFF: Record<PieceKind, Stuff> = {
  bale: "hay",
  barn: "roof",
  chime: "wood",
  clover: "leaf",
  cobble: "stone",
  hollow: "hay",
  honey: "wood",
  lantern: "wood",
  post: "wood",
  timber: "wood",
};

const STRAW: Wash = ["#fff0a8", "#e0a63c"];
const SOOT: Wash = ["#efe6dc", "#b9adb4"];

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
uniform float uFaint;
void main() {
  float rim = smoothstep(0.7, 0.77, 1.0 - abs(dot(vNormalAt, vToEye)));
  float foot = 1.0 - smoothstep(0.16, 0.22, vHigh);
  float left = 1.0 - smoothstep(${(BRACE_TIME - 1).toFixed(1)}, ${BRACE_TIME.toFixed(1)}, uAge);
  float band = step(0.72, fract(vHigh * 0.8 - uAge * 0.45));
  float haze = smoothstep(0.2, 0.62, 1.0 - abs(dot(vNormalAt, vToEye))) * 0.2;
  float a = max(max(rim * 0.62, foot * 0.8), 0.05 + haze + 0.05 * band) * left * uFaint;
  gl_FragColor = vec4(mix(vec3(1.0, 0.92, 0.58), vec3(1.0, 0.66, 0.12), max(foot, rim * 0.7)), a);
  #include <colorspace_fragment>
}`;

interface Spot {
  x: number;
  y: number;
  z: number;
}

/** Everything that happens for a moment: painted strokes, chips, words, domes, falling boulders. */
export class Fx {
  readonly group = new THREE.Group();
  private readonly strokes = new Strokes();
  private readonly chips: Chip[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly rubble: THREE.InstancedMesh;
  private readonly words: {
    text: string;
    sprite: THREE.Sprite;
    born: number;
    size: number;
    x: number;
    y: number;
    z: number;
    half: number;
    right: number;
    up: number;
  }[] = [];
  private readonly prints = new Map<string, THREE.CanvasTexture>();
  private readonly domes: { mesh: THREE.Mesh; born: number; wait: number }[] = [];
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
  private bloom = { at: -9, x: 0, z: 0 };

  constructor() {
    const paint = finish(new THREE.MeshLambertMaterial(), { ...FIELD, brush: 0 });
    this.mesh = new THREE.InstancedMesh(block(1, 1, 1), paint, CHIPS);
    this.rubble = new THREE.InstancedMesh(crag(0.62, 3, 0), paint, CHIPS);

    for (const mesh of [this.mesh, this.rubble]) {
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      mesh.setColorAt(0, this.c.set("#fff"));
    }

    this.group.add(this.mesh, this.rubble, this.strokes.mesh);

    for (let i = 0; i < WORDS; i += 1) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ depthTest: false, transparent: true }),
      );

      sprite.visible = false;
      sprite.renderOrder = 9;
      this.words.push({
        born: -9,
        half: 1,
        right: 0,
        size: 1,
        sprite,
        text: "",
        up: 0,
        x: 0,
        y: 0,
        z: 0,
      });
      this.group.add(sprite);
    }
  }

  /** Names over heads, which words keep off. */
  names: { x: number; y: number; z: number; half: number }[] = [];
  /** Whose faces nothing may fly across. */
  faces: { x: number; y: number; z: number; r: number }[] = [];

  /** Where braces stand now. */
  get shields() {
    return this.domes.flatMap(({ mesh }) =>
      mesh.visible ? { x: mesh.position.x, z: mesh.position.z } : [],
    );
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
    const y = rest.on ? rest.y : rest.y + lie(rest.x, rest.z);
    this.strokes.add({ kind, shade, tint, ...rest, y }, now);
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

  private flash(x: number, y: number, z: number, now: number, size: number, back = 0) {
    this.stroke("star", FLASH, now, {
      grow: 1.25,
      life: 0.18,
      size,
      turn: some(0, TAU),
      x,
      y,
      z: z - back,
    });
  }

  /** Solid bits of what broke. */
  chip(
    x: number,
    y: number,
    z: number,
    now: number,
    colors: string[],
    count: number,
    big: number,
    cut: keyof typeof CUTS = "bit",
  ) {
    const [short, long] = CUTS[cut];

    for (let i = 0; i < count && this.chips.length < CHIPS; i += 1) {
      const a = Math.random() * TAU;
      const speed = some(1.6, 4.4) * (0.7 + big);
      this.chips.push({
        born: now,
        color: colors[i % colors.length] ?? "#fff",
        life: some(0.55, 0.95),
        long: some(short, long),
        flat: cut === "tile" ? 0.32 : 1,
        round: cut === "rock",
        size: some(0.1, 0.2) * (0.7 + big) * (cut === "rock" ? 1.1 : 1),
        turn: some(0, TAU),
        vx: Math.cos(a) * speed,
        vy: some(4, 8) * (0.6 + big * 0.5),
        vz: Math.sin(a) * speed,
        x: x + Math.cos(a) * big * 0.6,
        y: lie(x, z) + y * some(0.4, 1.3),
        z: z + Math.sin(a) * big * 0.6,
      });
    }
  }

  /** A wall gives a step: bits jump off it and dust falls round its foot. */
  crumble(kind: PieceKind, x: number, z: number, now: number, colors: string[]) {
    if (STUFF[kind] === "hay") {
      this.straw(x, z, now, 9);
      this.toss("puff", STRAW, now, { x, y: 0.8, z }, 3, 0.26, 2);

      return;
    }

    this.roll(x, z, now, 5, 0.7, SOOT);
    this.chip(x, 1, z, now, colors, 5, 0.4, STUFF[kind] === "stone" ? "rock" : "plank");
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
      vy: some(0.3, 0.7),
      vz: some(-0.5, 0.5),
      x: x + some(-0.15, 0.15),
      y: 0.16,
      z: z + some(-0.15, 0.15),
    });
  }

  private crown(x: number, z: number, now: number, size: number, life: number) {
    this.stroke("crown", ["#fff6dc", "#c98f5c"], now, {
      grow: 1.7,
      life,
      size,
      turn: some(0, TAU),
      x,
      y: 0.09,
      z,
    });
  }

  /** Taking off: a splash of dust and long blades flung up behind the feet. */
  spring(x: number, z: number, now: number, wide = 0.9) {
    this.crown(x, z, now, wide * 1.25, 0.32);

    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * TAU + some(-0.2, 0.2);
      this.stroke("streak", ["#fffdf0", "#f3d68f"], now, {
        drag: 3,
        life: some(0.26, 0.4),
        size: some(0.5, 0.8) * wide,
        turn: -Math.cos(a) * 0.5,
        vx: Math.cos(a) * 1.6,
        vy: some(3.4, 5.4),
        vz: Math.sin(a) * 1.6,
        x: x + Math.cos(a) * wide * 0.75,
        y: 0.35,
        z: z + Math.sin(a) * wide * 0.75,
      });
    }

    this.toss("leaf", LEAF, now, { x, y: 0.2, z }, 7, 0.2, 3.2);
  }

  /** Landing: a flat star of dust and a rolling collar of it. */
  thump(x: number, z: number, now: number, wide = 0.8) {
    this.crown(x, z, now, wide * 1.5, 0.36);
    this.roll(x, z, now, 9, wide * 1.1, DUST);
    this.toss("leaf", LEAF, now, { x, y: 0.2, z }, 7, 0.18, 2.6);
  }

  /** A piece pops up out of the ground. */
  raise(x: number, z: number, now: number, wide: number) {
    this.roll(x, z, now, 6 + wide * 3, wide * 0.7, DUST);
    this.toss("leaf", LEAF, now, { x, y: 0.3, z }, 3 + wide * 2, 0.14, 3);
    this.toss("spark", GOLD, now, { x, y: 0.9, z }, 3, 0.26, 2.4);
  }

  /** Teeth on a wall. */
  gnaw(x: number, y: number, z: number, now: number, colors: string[]) {
    this.chip(x, y, z, now, colors, 9, 0.5);
    this.roll(x, z, now, 5, 0.5, DUST);
  }

  /** Jaws snapping shut on the end of a muzzle. */
  chomp(on: () => THREE.Vector3, now: number) {
    const { x, y, z } = on();
    this.stroke("bite", CLAW, now, {
      bold: true,
      life: 0.21,
      on,
      size: 0.78,
      turn: some(-0.2, 0.2),
      x,
      y,
      z,
    });
  }

  /** A piece bursts the way what it is made of bursts. */
  smash(kind: PieceKind, x: number, z: number, now: number, colors: string[], wide: number) {
    const at = { x, y: 0.7, z };

    switch (STUFF[kind]) {
      case "hay": {
        this.toss("puff", STRAW, now, at, 13, 0.46, 3.4);
        this.straw(x, z, now, 34);
        break;
      }

      case "stone": {
        this.flash(x, 0.7, z, now, 1.2);
        this.roll(x, z, now, 11, 1, SOOT);
        this.chip(x, 1.1, z, now, colors, 15, 1.1, "rock");
        break;
      }

      case "roof": {
        this.roll(x, z, now, 20, 2.4, DUST);
        this.toss("puff", DUST, now, { ...at, y: 1.6 }, 12, 0.6, 3.4);
        this.chip(x, 1.9, z, now, [PAINT.red, PAINT.redLight], 20, 1.5, "tile");
        this.chip(x, 1.2, z, now, [PAINT.wood, PAINT.cream], 9, 1.4, "plank");
        this.ring(x, z, now, 4.4, "#fff3d2", 0.45);
        break;
      }

      case "leaf": {
        this.toss("leaf", LEAF, now, at, 22, 0.24, 3.6);
        this.chip(x, 0.5, z, now, colors, 8, 0.6);
        break;
      }

      default: {
        this.flash(x, 0.9, z, now, 0.9);
        this.roll(x, z, now, 5, wide * 0.5, DUST);
        this.chip(x, 1, z, now, colors, 9 + wide * 2, 0.8, "plank");
      }
    }
  }

  private straw(x: number, z: number, now: number, count: number) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * TAU;
      const speed = some(1.2, 5.4);
      this.stroke("streak", i % 3 ? STRAW : ["#f3c04c", "#d79a35"], now, {
        drag: 2.6,
        life: some(0.6, 1.05),
        pull: 6,
        size: some(0.26, 0.5),
        spin: some(-1.1, 1.1),
        turn: some(0, TAU),
        vx: Math.cos(a) * speed,
        vy: some(2.5, 7),
        vz: Math.sin(a) * speed,
        x: x + Math.cos(a) * 0.5,
        y: some(0.4, 1.4),
        z: z + Math.sin(a) * 0.5,
      });
    }
  }

  /** Leaves off a bitten tree. */
  rustle(x: number, z: number, now: number, felled: boolean) {
    const at = { x, y: felled ? 1.2 : 1.8, z };

    this.toss("leaf", LEAF, now, at, felled ? 14 : 8, 0.24, felled ? 4.4 : 3);

    if (felled) {
      this.roll(x, z, now, 9, 0.8, DUST);
      this.chip(x, 0.8, z, now, [PAINT.bark, PAINT.woodLight], 9, 0.5);
    }
  }

  /** Someone slips out of sight, or into it, in a burst of leaves. */
  whisk(x: number, z: number, now: number) {
    this.roll(x, z, now, 9, 0.8, DUST);
  }

  burrow(x: number, z: number, now: number) {
    this.roll(x, z, now, 11, 0.9, BRUSH);

    for (const wash of [LEAF, BRUSH, PINE]) {
      this.toss("leaf", wash, now, { x, y: 0.5, z: z + 0.3 }, 9, 0.34, 3.6);
    }

    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * TAU + some(-0.2, 0.2);
      this.stroke("leaf", i % 2 ? BRUSH : PINE, now, {
        drag: 4,
        grow: 2.1,
        life: some(0.4, 0.62),
        size: some(0.26, 0.4),
        turn: a - Math.PI / 2,
        vx: Math.cos(a) * 3.2,
        vy: Math.sin(a) * 2.6,
        x: x + Math.cos(a) * 0.55,
        y: 0.9 + Math.sin(a) * 0.5,
        z: z + 0.2,
      });
    }
  }

  /** The wool comes off. */
  shear(x: number, z: number, now: number) {
    for (const [i, wait] of [0, 0.05, 0.1].entries()) {
      this.stroke("claw", ["#fffdf0", "#ff6b4a"], now, {
        life: 0.42,
        size: 1.9 - Math.abs(i - 1) * 0.35,
        turn: -0.7,
        wait,
        x: x + (i - 1) * 0.75,
        y: 0.1,
        z: z + (i - 1) * 0.5,
      });
    }

    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * TAU + some(-0.2, 0.2);
      const speed = some(3.4, 6);
      this.stroke("puff", WOOL, now, {
        drag: 2.6,
        grow: 0.8,
        life: some(0.6, 1),
        pull: 6,
        size: some(0.22, 0.42),
        spin: some(-0.5, 0.5),
        turn: some(0, TAU),
        vx: Math.cos(a) * speed,
        vy: some(1, 3.4),
        vz: Math.sin(a) * speed,
        x: x + Math.cos(a) * 0.9,
        y: 0.4,
        z: z + Math.sin(a) * 0.9,
      });
    }
  }

  /** A tuft shed on the way through the air. */
  shed(x: number, y: number, z: number, now: number) {
    this.stroke("puff", WOOL, now, {
      drag: 2,
      grow: 0.4,
      life: some(0.35, 0.6),
      size: some(0.2, 0.42),
      turn: some(0, TAU),
      vx: some(-0.6, 0.6),
      vy: some(-0.4, 0.6),
      x: x + some(-0.4, 0.4),
      y: y + some(-0.4, 0.2),
      z: z - 0.3,
    });
  }

  /** Out of the pen. */
  free(x: number, z: number, now: number, color: string) {
    if (now - this.bloom.at > 0.8 || Math.hypot(this.bloom.x - x, this.bloom.z - z) > 3.2) {
      this.bloom = { at: now, x, z };
      this.stroke("bloom", ["#fff7c9", "#ff9fc0"], now, {
        grow: 1.7,
        life: 0.7,
        size: 1.75,
        spin: 0.12,
        turn: some(0, TAU),
        x,
        y: 0.1,
        z,
      });
    }

    for (let i = 0; i < 12; i += 1) {
      const side = i % 2 ? 1 : -1;
      this.stroke(i < 6 ? "heart" : "spark", i < 6 ? HEART : GOLD, now, {
        drag: 1.4,
        life: some(0.7, 1),
        pull: 1.5,
        size: i < 6 ? some(0.24, 0.36) : some(0.2, 0.34),
        turn: some(-0.3, 0.3),
        vx: side * some(0.9, 2.4),
        vy: some(2, 4.4),
        wait: some(0, 0.18),
        x: x + side * some(1, 1.5),
        y: some(0.3, 1.2),
        z: z - 0.3,
      });
    }

    this.stroke("heart", HEART, now, {
      drag: 2.6,
      grow: 1.3,
      life: 0.9,
      size: 0.5,
      vy: 1.9,
      wait: 0.08,
      x: x + 0.95,
      y: 1.9,
      z: z - 0.4,
    });
    this.toss("puff", WOOL, now, { x, y: 0.3, z: z - 0.9 }, 7, 0.24, 2.4);
    this.ring(x, z, now, 2.6, "#fffbe6", 0.5);
    this.ring(x, z, now, 3.4, color, 0.6, 0.08);
  }

  /** Something bought: a twinkle. */
  twinkle(x: number, z: number, now: number) {
    this.ring(x, z, now, 2.4, "#ffd45e", 0.45);

    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * TAU;
      this.stroke("spark", GOLD, now, {
        drag: 1,
        life: 0.55,
        size: some(0.26, 0.38),
        turn: 0,
        vy: 4.2,
        wait: i * 0.022,
        x: x + Math.cos(a) * 1.35,
        y: 0.3,
        z: z + Math.sin(a) * 1.35,
      });
    }
  }

  /** Jaws clapped on empty air, which whistles past. */
  whiff(x: number, z: number, now: number) {
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU + some(-0.2, 0.2);
      this.stroke("streak", ["#d8f0ff", "#8fc6ee"], now, {
        drag: 4,
        life: some(0.3, 0.42),
        size: some(0.5, 0.8),
        turn: a - Math.PI / 2,
        vx: Math.cos(a) * 4,
        vy: Math.sin(a) * 3,
        x: x + Math.cos(a) * 1.1,
        y: 1.2 + Math.sin(a) * 0.9,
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
    if (
      this.words.some(
        (w) => w.text === text && now - w.born < 0.5 && Math.hypot(w.x - x, w.z - z) < 4,
      )
    ) {
      return;
    }

    for (const w of this.words) {
      if (text === "Caught!" && w.text === "Miss!" && Math.hypot(w.x - x, w.z - z) < 7) {
        w.born = Math.min(w.born, now - 0.7);
      }
    }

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
    const half = (0.12 + text.length * 0.17) * size;
    Object.assign(word, { born: now, half, right: 0, size, text, up: 0, x, y: y + lie(x, z), z });
    Object.assign(word, this.room(word));
  }

  private room(word: Spot & { half: number; right: number; size: number; up: number }) {
    const tall = 0.42 * word.size;
    let best = { right: word.right, up: word.up };
    let least = Infinity;

    for (const up of [0, 0.7, 1.4, 2.1, 2.8, -0.8, -1.6]) {
      for (const right of [0, -0.8, 0.8, -1.6, 1.6, -2.4, 2.4, -3.2, 3.2]) {
        let cost = Math.hypot(right, up) + Math.hypot(right - word.right, up - word.up) * 0.5;

        for (const b of [...this.faces, ...this.names]) {
          const wide = "half" in b ? b.half : b.r;
          const high = "half" in b ? 0.25 : b.r;
          const dx = Math.abs(word.x + right - b.x);
          const dy = (word.y - b.y) * EYE.z - (word.z - b.z) * EYE.y + up;
          const x = Math.max(0, wide + word.half - dx);
          const y = Math.max(0, high + tall - Math.max(0, -dy - RISE, dy));
          cost += x > 0 && y > 0 ? 3 + x * y * 4 : 0;
        }

        if (cost < least) {
          least = cost;
          best = { right, up };
        }
      }
    }

    return best;
  }

  /** A boulder comes down: the ground gives under it. */
  crater(x: number, z: number, now: number) {
    this.stroke("dent", ["#a58358", "#6f5546"], now, { life: 3.2, size: 2.6, x, y: 0.05, z });
    this.stroke("crack", ["#6f5546", "#4d3a3c"], now, {
      grow: 1.25,
      life: 1.9,
      size: 4,
      turn: some(0, TAU),
      x,
      y: 0.13,
      z,
    });
    this.roll(x, z, now, 12, 2, ["#e8cfa6", "#a98766"]);
    this.chip(x, 0.3, z, now, ["#8a6a4c", "#6f5546"], 12, 1);
    this.ring(x, z, now, 5, "#fff3d2", 0.45);
  }

  private split(x: number, z: number, now: number) {
    const stuff = [PAINT.stone, PAINT.stoneLight, PAINT.stoneDark, PAINT.moss];
    this.chip(x, 0.8, z, now, stuff, 20, 1, "rock");

    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU + some(-0.2, 0.2);
      const high = i % 2;
      this.chips.push({
        born: now,
        color: stuff[i % 3] ?? PAINT.stone,
        flat: 1,
        life: some(0.5, 0.66),
        long: some(0.95, 1.25),
        round: true,
        size: some(0.6, 0.86),
        turn: some(0, TAU),
        vx: Math.cos(a) * some(4.5, 6.5),
        vy: 3.4 + high * 3,
        vz: Math.sin(a) * some(4.5, 6.5),
        x: x + Math.cos(a) * 0.8,
        y: lie(x, z) + 0.5 + high * 0.8,
        z: z + Math.sin(a) * 0.8,
      });
    }

    this.roll(x, z, now, 6, 0.8, ["#e8cfa6", "#a98766"]);
  }

  /** A brace goes up, `wait` after it was called: when the feet that raise it strike. */
  dome(x: number, z: number, now: number, wait: number) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(BRACE_RADIUS, 64, 28, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        fragmentShader: DOME_FRAG,
        stencilFunc: THREE.NotEqualStencilFunc,
        stencilFuncMask: 1,
        stencilRef: 1,
        stencilWrite: true,
        transparent: true,
        uniforms: { uAge: { value: 0 }, uFaint: { value: 1 } },
        vertexShader: DOME_VERT,
      }),
    );

    mesh.position.set(x, lie(x, z), z);
    mesh.visible = false;
    this.group.add(mesh);
    this.domes.push({ born: now, mesh, wait });
    this.ring(x, z, now, 6, "#ffe9a0", 0.6, wait);
  }

  /** Dust rolls out where a pup is about to spring up. */
  arrive(x: number, z: number, now: number) {
    this.roll(x, z, now, 9, 0.5, DUST);
    this.ring(x, z, now, 1.5, "#fff3c4", 0.35);
    this.flash(x, 0.6, z, now, 1.6);
  }

  fall(x: number, y: number, at: number, now: number) {
    this.falls.push({ at, clear: false, down: false, split: false, x, y });
    this.ring(x, y, now, 3.2, "#ff5d4a", 0.9);
  }

  /** Bring boulders down beside a body, never through it. */
  sidestep(bodies: { x: number; z: number; wide: number }[], now: number) {
    for (const f of this.falls) {
      if (f.clear || f.at - now > 0.6) {
        continue;
      }

      f.clear = true;
      const from = f.x;
      let left = 0;
      let right = 0;

      for (const b of bodies) {
        const room = 1.9 + b.wide;
        const deep = (b.z - f.y) * 0.6;

        if (Math.abs(deep) < room) {
          const half = Math.sqrt(room ** 2 - deep ** 2);

          if (Math.abs(b.x - from) < half) {
            left = Math.min(left, b.x - half - from);
            right = Math.max(right, b.x + half - from);
          }
        }
      }

      const way = -left < right ? left : right;
      f.x = from + Math.max(-2.2, Math.min(2.2, way));
    }
  }

  /** Rocks about to land, or just landed. */
  overhead(now: number) {
    return this.falls.filter((f) => f.at - now < 0.42 && f.at - now > -SIT - CRUMBLE);
  }

  sling(x: number, z: number, to: () => { x: number; y: number }, now: number) {
    this.blobs.push({ born: now, to, x0: x, z0: z });
  }

  update(now: number, dt: number, rocks: THREE.InstancedMesh, landed: (f: Fall) => void) {
    this.updateChips(now, dt);
    this.updateBlobs(now);
    this.strokes.update(now, dt, (s) =>
      s.bold === true || FLAT.has(s.kind)
        ? 1
        : this.clear(s.x, s.y, s.z, s.kind === "bite" ? 0.6 : s.size * 0.7),
    );

    for (const w of this.words) {
      const age = (now - w.born) / 0.95;
      w.sprite.visible = age >= 0 && age < 1;

      if (!w.sprite.visible) {
        continue;
      }

      const spot = this.room(w);
      const pull = 1 - Math.exp(-dt * 7);
      w.right += (spot.right - w.right) * pull;
      w.up += (spot.up - w.up) * pull;
      const up = w.up + Math.min(1, age * 2.2) * RISE;
      w.sprite.position.set(w.x + w.right, w.y + up * EYE.z, w.z - up * EYE.y);

      const pop =
        w.size * 0.86 * (1 + 0.45 * Math.max(0, 1 - age * 6) - 0.5 * Math.max(0, 1 - age * 16));

      w.sprite.scale.set(3.6 * pop, 1.2 * pop, 1);
      w.sprite.material.opacity = age > 0.7 ? (1 - age) / 0.3 : 1;
    }

    this.updateDomes(now);
    this.updateFalls(now, rocks, landed);
  }

  /** How much of something at a spot may show without crossing a face: 1 all, 0 none. */
  clear(x: number, y: number, z: number, wide = 0) {
    let least = 1;

    for (const face of this.faces) {
      const dx = x - face.x;
      const dy = y - face.y;
      const dz = z - face.z;
      const toward = dy * EYE.y + dz * EYE.z;

      if (toward > -0.3 && Math.abs(dx) < face.r * 1.5 + wide) {
        const off = Math.hypot(dx, dy - toward * EYE.y, dz - toward * EYE.z) - wide;
        least = Math.min(least, THREE.MathUtils.smoothstep(off, face.r, face.r * 1.45));
      }
    }

    return least;
  }

  private updateChips(now: number, dt: number) {
    let bits = 0;
    let rocks = 0;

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

      const floor = lie(p.x, p.z) + p.size * 0.5;

      if (p.y < floor) {
        p.y = floor;
        p.vy = Math.abs(p.vy) * 0.35;
        p.vx *= 0.55;
        p.vz *= 0.55;
      }

      const size = p.size * Math.min(1, (1 - age) * 3.4) * this.clear(p.x, p.y, p.z);
      const spin = p.turn + age * (3 + p.turn);
      this.v.set(p.x, p.y, p.z);
      this.q.setFromEuler(this.e.set(spin, p.turn, spin * 0.7));
      this.m.compose(
        this.v,
        this.q,
        this.s.set(size * p.long, size * p.flat, size * (p.round ? 1.1 : 0.8 + (1 - p.flat) * 0.6)),
      );
      const mesh = p.round ? this.rubble : this.mesh;
      const n = p.round ? rocks : bits;
      mesh.setMatrixAt(n, this.m);
      mesh.setColorAt(n, this.c.set(p.color));
      rocks += p.round ? 1 : 0;
      bits += p.round ? 0 : 1;
    }

    this.mesh.count = bits;
    this.rubble.count = rocks;

    for (const mesh of [this.mesh, this.rubble]) {
      mesh.instanceMatrix.needsUpdate = true;

      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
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
        dome.mesh.visible = age >= dome.wait;
        const swell = Math.min(1, 0.25 + Math.max(0, age - dome.wait) * 7);
        dome.mesh.scale.set(swell, swell * 0.74, swell);

        if (dome.mesh.material instanceof THREE.ShaderMaterial) {
          const { uAge, uFaint } = dome.mesh.material.uniforms;
          const { x, z } = dome.mesh.position;

          const under = this.domes.some(
            ({ born, mesh }) =>
              born > dome.born &&
              mesh.visible &&
              Math.hypot(mesh.position.x - x, mesh.position.z - z) < BRACE_RADIUS * 1.8,
          );

          if (uAge && uFaint) {
            uAge.value = age;
            uFaint.value += ((under ? 0.25 : 1) - uFaint.value) * 0.2;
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

      if (left < -SIT && !f.split) {
        f.split = true;
        this.split(f.x, f.y, now);
      }

      if (left > -SIT - CRUMBLE && n < 12) {
        const high = left > 0 ? left * 30 : 0;
        const flat = left > 0 ? 0 : Math.exp(left * 14) * Math.cos(left * 30);
        const gone = Math.max(0, (-left - SIT) / CRUMBLE) ** 1.6;
        const y = (left > 0 ? 1.2 : 0.95) + high * EYE.z - gone * 0.8;
        this.v.set(f.x, y + lie(f.x, f.y), f.y - high * EYE.y);
        this.q.setFromAxisAngle(this.s.set(1, 0, 0), Math.max(0, left) * 5);
        const wide = (1 + flat * 0.24) * (1 - gone * 0.55);
        this.s.set(wide, (1 - flat * 0.34) * (1 - gone), wide);
        this.m.compose(this.v, this.q, this.s);
        rocks.setMatrixAt(n, this.m);
        n += 1;
      }
    }

    rocks.count = n;
    rocks.instanceMatrix.needsUpdate = true;
    this.falls = this.falls.filter((f) => f.at - now > -SIT - CRUMBLE - 0.1);
  }
}
