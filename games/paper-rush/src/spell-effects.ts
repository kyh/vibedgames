import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector3,
} from "three";
import type { Actor, Hero, Point } from "./sim.ts";

import { gold, ink, jade, turn, white } from "./ink-effects.ts";
import type { InkBatch } from "./ink-effects.ts";

interface Spell {
  ability: number;
  shift: number;
  rays: number;
  skew: number;
  tint: number;
}

export const spells: Record<Hero, Spell> = {
  0: { ability: 1.7, rays: 28, shift: 2.4, skew: 0.04, tint: 0x33_56_ee },
  1: { ability: 7, rays: 16, shift: -2.7, skew: 0, tint: 0xf3_76_20 },
  2: { ability: 9, rays: 20, shift: 3, skew: 0.09, tint: jade },
  3: { ability: -8, rays: 32, shift: 2, skew: 0.04, tint: 0x8e_37_dc },
  4: { ability: -3.5, rays: 12, shift: 2.2, skew: 0, tint: 0xff_62_0a },
  5: { ability: 5, rays: 24, shift: 12, skew: -0.07, tint: 0x00_a8_d7 },
  6: { ability: -2, rays: 16, shift: 3, skew: 0, tint: 0xe7_27_86 },
  7: { ability: 4, rays: 32, shift: 3.5, skew: 0.125, tint: 0xf3_b6_00 },
  8: { ability: 8, rays: 20, shift: -10, skew: 0.2, tint: 0x00_9f_95 },
  9: { ability: 3, rays: 28, shift: 10, skew: 0, tint: 0xee_9d_04 },
};

export const speedLines = () => {
  const geo = new BufferGeometry();
  const vertices = new Float32BufferAttribute(new Float32Array(32 * 9), 3);
  geo.setAttribute("position", vertices);
  const shade = { value: new Color() };
  const opacity = { value: 0 };
  const extent = { value: 0 };

  const mesh = new Mesh(
    geo,
    new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      fragmentShader: `uniform vec3 shade;
      uniform float opacity;
      void main(){
        gl_FragColor=vec4(shade,opacity);
        #include <colorspace_fragment>
      }`,
      side: DoubleSide,
      transparent: true,
      uniforms: { extent, opacity, shade },
      vertexShader: `uniform float extent;
      void main(){gl_Position=vec4(position.xy*(extent+position.z),0.,1.);}`,
    }),
  );

  mesh.frustumCulled = false;
  mesh.renderOrder = 100;
  let life = 0;
  let inward = false;
  let focus = false;

  const cast = (actor: Actor, spell: Spell, slot: "shift" | "ability") => {
    const shift = slot === "shift";
    inward = spell[slot] < 0 || (actor.hero === 6 && shift);
    focus = actor.hero === 6 && !shift;
    life = 1;
    shade.value.setHex(spell.tint);
    const n = shift ? spell.rays : spell.rays / 2;
    geo.setDrawRange(0, n * 3);

    for (let i = 0; i < n; i += 1) {
      const angle = (i * Math.PI * 2) / n;
      const x = Math.cos(angle);
      const y = Math.sin(angle);
      const edge = Math.max(Math.abs(x), Math.abs(y));
      const w = (shift ? 0.48 : 0.56) / n;
      const len = i % 2 === 0 ? 0.38 : 0.21;
      const skew = actor.hero === 7 && i % 2 ? -spell.skew : spell.skew;
      vertices.setXYZ(i * 3, (x - skew * y) / edge, (y + skew * x) / edge, 0);
      vertices.setXYZ(i * 3 + 1, (x - w * y) / edge, (y + w * x) / edge, len);
      vertices.setXYZ(i * 3 + 2, (x + w * y) / edge, (y - w * x) / edge, len);
    }

    vertices.needsUpdate = true;
  };

  const update = (dt: number, reduced = false) => {
    if (reduced) {
      life = 0;
    }

    mesh.visible = life > 0;

    if (mesh.visible) {
      life = Math.max(0, life - dt / 0.38);
      extent.value = (focus ? 0.48 : 0.62) + 0.46 * (inward ? life : 1 - life);
      opacity.value = life * 0.6;
    }
  };

  const reset = () => {
    life = 0;
    mesh.visible = false;
  };

  return { cast, mesh, reset, update };
};

export const ribbon = () => {
  const segments = 20;
  const start = new Vector3();
  const path = new Vector3();
  const prev = new Vector3();
  const side = new Vector3();
  const p = new Vector3();
  let lightning = false;
  let life = 0;
  let tint = ink;

  const emit = (hero: Hero, from: Point, to: Point, color: number) => {
    lightning = hero === 7;
    tint = color;
    start.copy(from);
    path.copy(to).sub(start);
    life = 1;
  };

  const update = (batch: InkBatch, dt: number, reduced = false) => {
    if (life <= 0) {
      return;
    }

    life = Math.max(0, life - dt / 0.42);
    const alpha = Math.min(reduced ? 0.54 : 0.94, life * 1.6);
    const { eye } = batch;
    let width = 0;
    prev.copy(start);
    side.subVectors(eye, start).cross(path).normalize();

    for (let i = 1; i <= segments; i += 1) {
      const t = i / segments;
      const envelope = Math.sin(t * Math.PI);
      const pulse = Math.max(0, 1 - 5 * Math.abs(1 - life - t));
      const phaseTime = reduced ? 0 : life * 6;
      const phase = lightning ? i * 67 + Math.floor(phaseTime) : t * 8 + phaseTime;
      p.copy(start).addScaledVector(path, t);

      if (lightning) {
        p.addScaledVector(side, envelope * 0.17 * Math.sin(phase * 2.4));
      }

      p.y += envelope * (lightning ? 0.33 : 0.19) * Math.sin(phase);
      const w = (0.023 + pulse * 0.055) * Math.min(1, p.distanceTo(eye) * 0.45);
      batch.stroke(prev, p, width * 1.45, w * 1.45, ink, alpha * 0.83);
      batch.stroke(prev, p, width, w, tint, alpha);
      batch.stroke(prev, p, width * 0.35, w * 0.35, white, alpha * (0.4 + pulse * 0.6));

      if (pulse > 0.94) {
        batch.star(p, w * 2.85, tint, alpha, phase);
      }

      width = w;
      prev.copy(p);
    }
  };

  const reset = () => {
    life = 0;
  };

  return { emit, reset, update };
};

const up = new Vector3(0, 1, 0);
export const ripple = () => ({ color: ink, p: new Vector3(), radius: 1, rays: 16, twist: 0 });

export const drawRipple = (
  batch: InkBatch,
  w: ReturnType<typeof ripple>,
  time: number,
  reduced: boolean,
) => {
  const alpha = (1 - time) * (reduced ? 0.32 : 0.88);
  const r = Math.abs(w.radius);
  const wave = w.radius < 0 ? 1 - time * time : 1 - (1 - time) ** 3;
  const size = r * (reduced ? 0.75 : 0.14 + 0.86 * wave);
  batch.surface(w.p, up, size, time * w.twist);
  const gap = turn / w.rays;
  const edge = Math.max(0.75, 1 - 0.22 / size);

  for (let i = 0; i < w.rays; i += 1) {
    const x = Math.cos(i * gap);
    const y = Math.sin(i * gap);
    const u = Math.cos((i + 0.97) * gap);
    const v = Math.sin((i + 0.97) * gap);
    batch.triangle(w.color, alpha, x, y, u, v, x * edge, y * edge);
    batch.triangle(ink, alpha * 0.73, u, v, x * edge, y * edge, u * edge, v * edge);

    if (i % 2 === 0) {
      const tip = w.radius < 0 ? 0.79 : 1 + Math.min(0.32, 0.76 / size);
      const a = (i + 0.42) * gap + w.twist * 0.6;
      batch.triangle(
        w.color,
        alpha,
        x * edge,
        y * edge,
        u,
        v,
        Math.cos(a) * tip,
        Math.sin(a) * tip,
      );
      batch.triangle(
        w.color === gold ? white : ink,
        alpha * 0.65,
        x * 0.88,
        y * 0.88,
        u * 0.88,
        v * 0.88,
        u * 0.857,
        v * 0.857,
      );
    }
  }
};
