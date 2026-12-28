import * as THREE from "three";
import type { Team } from "../data/config.ts";
import { surfaceHeight } from "../data/terrain.ts";
import type { GroundEffect } from "../sim/types.ts";
import { NOISE_GLSL } from "./fx-noise.ts";

/** Detonate-telegraph durations by effect (ms). Anything else falls back to 1200. */
export const TELEGRAPH_MS = new Map<string, number>([
  ["meteor", 1200],
  ["smite", 450],
  ["nova", 400],
  ["vines", 500],
  ["hexring", 500],
]);

const GROUND_COLORS = new Map<string, number>(
  Object.entries({
    brew: 0x7f_e0_8a,
    hexring: 0xb9_8a_e0,
    meteor: 0xff_44_22,
    nova: 0x7f_d4_ff,
    rain: 0xff_e0_8a,
    smite: 0xff_d7_6a,
    trap: 0x9a_ff_c0,
    vines: 0x6a_b0_4a,
    whirlwind: 0xff_ff_ff,
  } satisfies Record<string, number>),
);

/** Interior color for a ground-effect tag (shared with any zone-ambient fx). */
export const groundFxColor = (effect: string) => GROUND_COLORS.get(effect) ?? 0xff_aa_44;

const HOSTILE_RIM = 0xff_40_30;
const MAX_DECALS = 28;
const RINGS = 12;
const SPOKES = 48;
const LIFT = 0.1;
const LEAVE_MS = 170;

const VERT = `
varying vec2 vUv;
varying vec3 vAt;
void main() {
  vUv = uv;
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vec4 lifted = projectionMatrix * (mv + vec4(0.0, 0.0, 0.3, 0.0));
  gl_Position.z = lifted.z / lifted.w * gl_Position.w;
}`;

const FRAG = `
uniform vec3 uColor;
uniform vec3 uRim;
uniform float uFill;
uniform float uPulse;
uniform float uAlpha;
uniform float uSeed;
uniform float uStain;
uniform float uShow;
varying vec2 vUv;
varying vec3 vAt;
${NOISE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float d = length(p);
  if (d > 1.0) discard;

  // Paint lies on the ground, never up the face of a cliff.
  vec3 lie = normalize(cross(dFdx(vAt), dFdy(vAt)));
  if (abs(lie.y) < 0.6) discard;

  float aa = fwidth(d) * 1.2;

  // Zone marks: a hard painted band on the true radius, a white line inside it.
  float rim = smoothstep(0.925 - aa, 0.925, d) * (1.0 - smoothstep(1.0 - aa, 1.0, d)) * uPulse;
  float line = smoothstep(0.895 - aa, 0.895, d) * (1.0 - smoothstep(0.925 - aa, 0.925, d)) * uPulse * 0.9;

  // Stains keep a chewed edge; a fuse is a clean disc filling up.
  float edge = d + snoise(vec3(p * 1.5, uSeed)) * 0.14 * uStain;
  float interior = (1.0 - smoothstep(uFill - aa, uFill, edge)) * uAlpha * (1.0 - rim) * (1.0 - line);

  float base = 0.09 * uPulse * (1.0 - uStain) * (1.0 - rim) * (1.0 - line);
  float a = rim + line + interior + base;
  if (a <= 0.004) discard;
  vec3 col = (uRim * rim + vec3(1.0, 0.98, 0.9) * line + uColor * (interior + base)) / a;
  gl_FragColor = vec4(col, min(a, 1.0) * uShow);
}`;

type DecalUniforms = {
  uColor: THREE.IUniform<THREE.Color>;
  uRim: THREE.IUniform<THREE.Color>;
  uFill: THREE.IUniform<number>;
  uPulse: THREE.IUniform<number>;
  uAlpha: THREE.IUniform<number>;
  uSeed: THREE.IUniform<number>;
  uShow: THREE.IUniform<number>;
  uStain: THREE.IUniform<number>;
};

interface Decal {
  mesh: THREE.Mesh;
  at: THREE.BufferAttribute;
  x: number;
  y: number;
  radius: number;
  leftAt: number;
  uni: DecalUniforms;
  zoneId: string | null;
  residueBorn: number;
  residueLife: number;
  seenFrame: number;
}

const GRID: [number, number][] = [[0, 0]];
const GRID_INDEX: number[] = [];

for (let r = 1; r <= RINGS; r += 1) {
  for (let s = 0; s < SPOKES; s += 1) {
    const a = (s / SPOKES) * Math.PI * 2;
    const at = r / RINGS / (r === RINGS ? Math.cos(Math.PI / SPOKES) : 1);
    GRID.push([Math.cos(a) * at, Math.sin(a) * at]);
    const next = (s + 1) % SPOKES;
    const inner = r === 1 ? 0 : 1 + (r - 2) * SPOKES;
    const outer = 1 + (r - 1) * SPOKES;

    if (r === 1) {
      GRID_INDEX.push(0, outer + next, outer + s);
    } else {
      GRID_INDEX.push(inner + s, outer + next, outer + s, inner + s, inner + next, outer + next);
    }
  }
}

const GRID_UV = new THREE.Float32BufferAttribute(
  GRID.flatMap(([x, y]) => [x / 2 + 0.5, y / 2 + 0.5]),
  2,
);

const placeDecal = (d: Decal, x: number, y: number, radius: number) => {
  d.mesh.visible = true;
  d.leftAt = 0;
  d.uni.uShow.value = 1;

  if (d.x === x && d.y === y && d.radius === radius) {
    return;
  }

  d.x = x;
  d.y = y;
  d.radius = radius;
  d.mesh.position.set(x, 0, y);

  for (const [i, [px, py]] of GRID.entries()) {
    d.at.setXYZ(
      i,
      px * radius,
      surfaceHeight(x + px * radius, y + py * radius) + LIFT,
      py * radius,
    );
  }

  d.at.needsUpdate = true;
};

const styleZone = (d: Decal, g: GroundEffect, localTeam: Team, now: number) => {
  const color = groundFxColor(g.effect);
  const hostile = g.team !== localTeam;
  d.uni.uStain.value = 0;
  d.uni.uColor.value.setHex(color);

  if (hostile) {
    d.uni.uRim.value.setHex(HOSTILE_RIM);
  } else {
    d.uni.uRim.value.setHex(color).multiplyScalar(0.8);
  }

  if (g.effect === "whirlwind") {
    d.uni.uFill.value = 0;
    d.uni.uAlpha.value = 0;
    d.uni.uPulse.value = hostile ? 0.8 : 0;
  } else if (g.detonateAt !== undefined) {
    const total = TELEGRAPH_MS.get(g.effect) ?? 1200;
    const remaining = g.detonateAt - now;
    d.uni.uFill.value = Math.min(1, Math.max(0, 1 - remaining / total));
    d.uni.uAlpha.value = 0.28;
    d.uni.uPulse.value = remaining < 400 ? 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.0377)) : 0.8;
  } else if (
    (g.enemyDps !== undefined && g.enemyDps !== 0) ||
    (g.allyHps !== undefined && g.allyHps !== 0)
  ) {
    d.uni.uFill.value = 1;
    d.uni.uAlpha.value = 0.26 + 0.04 * Math.sin(now * 0.004);
    d.uni.uPulse.value = 0.7;
  } else if (g.telegraph === true) {
    d.uni.uFill.value = 0;
    d.uni.uAlpha.value = 0;
    d.uni.uPulse.value = hostile
      ? 0.12 * (0.7 + 0.3 * Math.sin(now * 0.003))
      : 0.4 * (0.65 + 0.35 * Math.sin(now * 0.00942));
  } else {
    d.uni.uFill.value = 1;
    d.uni.uAlpha.value = 0.26 + 0.04 * Math.sin(now * 0.004);
    d.uni.uPulse.value = 0.7;
  }
};

export class Telegraphs {
  private readonly decals: Decal[] = [];
  private readonly free: number[] = [];
  private readonly zoneById = new Map<string, number>();
  private frame = 0;
  private lastNow = 0;

  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    for (let i = 0; i < MAX_DECALS; i += 1) {
      const uni: DecalUniforms = {
        uAlpha: { value: 0 },
        uColor: { value: new THREE.Color(0xff_aa_44) },
        uFill: { value: 0 },
        uPulse: { value: 0 },
        uRim: { value: new THREE.Color(HOSTILE_RIM) },
        uSeed: { value: i * 13.77 },
        uShow: { value: 1 },
        uStain: { value: 0 },
      };

      const mat = new THREE.ShaderMaterial({
        blending: THREE.NormalBlending,
        depthWrite: false,
        fragmentShader: FRAG,
        side: THREE.DoubleSide,
        transparent: true,
        uniforms: uni,
        vertexShader: VERT,
      });

      const at = new THREE.Float32BufferAttribute(new Float32Array(GRID.length * 3), 3);
      at.setUsage(THREE.DynamicDrawUsage);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", at);
      geo.setAttribute("uv", GRID_UV);
      geo.setIndex(GRID_INDEX);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      mesh.visible = false;
      scene.add(mesh);
      this.decals.push({
        at,
        leftAt: 0,
        mesh,
        radius: 0,
        residueBorn: 0,
        residueLife: 0,
        seenFrame: 0,
        uni,
        x: 0,
        y: 0,
        zoneId: null,
      });
      this.free.push(MAX_DECALS - 1 - i);
    }
  }

  /** Drive one decal per live GroundEffect. Call every frame with `w.grounds`,
   *  the local player's team (FFA: their playerId), and `w.now` (ms). */
  sync(grounds: GroundEffect[], localTeam: Team, now: number) {
    this.lastNow = now;

    for (const g of grounds) {
      let idx = this.zoneById.get(g.id);

      if (idx === undefined) {
        idx = this.acquire();

        if (idx === -1) {
          continue;
        }

        this.zoneById.set(g.id, idx);
      }

      const d = this.decals[idx];

      if (!d) {
        continue;
      }

      d.zoneId = g.id;
      d.residueLife = 0;
      d.seenFrame = this.frame;
      placeDecal(d, g.x, g.y, g.radius);
      styleZone(d, g, localTeam, now);
    }

    for (const [id, idx] of this.zoneById) {
      const d = this.decals[idx];

      if (!d) {
        this.zoneById.delete(id);
        continue;
      }

      if (d.seenFrame !== this.frame) {
        this.zoneById.delete(id);
        d.zoneId = null;
        d.leftAt = Math.max(1, now);
      }
    }

    this.frame += 1;
  }

  /** A caller-driven marker decal (coin landing sweep, golem slam). Re-mark every
   *  frame to keep it alive, before or after `sync`: anything not marked since the
   *  last sync is let go by the next one.
   *  `fill` 0..1 drives the interior sweep; rim pulses hard when nearly full. */
  mark(id: string, x: number, y: number, radius: number, color: number, fill: number) {
    let idx = this.zoneById.get(id);

    if (idx === undefined) {
      idx = this.acquire();

      if (idx === -1) {
        return;
      }

      this.zoneById.set(id, idx);
    }

    const d = this.decals[idx];

    if (!d) {
      return;
    }

    d.zoneId = id;
    d.residueLife = 0;
    d.seenFrame = this.frame;
    placeDecal(d, x, y, radius);
    d.uni.uColor.value.setHex(color);
    d.uni.uRim.value.setHex(color);
    d.uni.uStain.value = 0;
    d.uni.uFill.value = Math.min(1, Math.max(0, fill));
    d.uni.uAlpha.value = 0.24;
    d.uni.uPulse.value =
      fill > 0.8 ? 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(this.lastNow * 0.0377)) : 0.8;
  }

  /** A caller-driven red danger ring that fills up to the blow. */
  threat(id: string, x: number, y: number, radius: number, fill: number) {
    this.mark(id, x, y, radius, HOSTILE_RIM, fill);
  }

  /** One-shot rimless stain (meteor scorch 0x1a0f0a 4s, frost floor 0x7fd4ff
   *  1.2s, rogue smoke pool 0x201830 2s). `life` in seconds. */
  spawnResidue(x: number, y: number, r: number, color: number, life: number) {
    const idx = this.free.pop();
    const d = this.decals[idx ?? -1];

    if (!d) {
      return;
    }

    d.zoneId = null;
    d.residueBorn = this.lastNow;
    d.residueLife = life * 1000;
    placeDecal(d, x, y, r);
    d.uni.uColor.value.setHex(color);
    d.uni.uFill.value = 0;
    d.uni.uPulse.value = 0;
    d.uni.uAlpha.value = 0.3;
    d.uni.uStain.value = 1;
    d.uni.uSeed.value = Math.random() * 50;
  }

  /** Step residue fades. `now` = the same ms clock passed to sync (w.now). */
  update(now: number) {
    this.lastNow = now;

    for (let i = 0; i < this.decals.length; i += 1) {
      const d = this.decals[i];

      if (!d) {
        continue;
      }

      if (d.leftAt > 0) {
        d.uni.uShow.value = Math.max(0, 1 - (now - d.leftAt) / LEAVE_MS);

        if (d.uni.uShow.value === 0) {
          this.release(i);
        }

        continue;
      }

      if (d.residueLife <= 0) {
        continue;
      }

      const k = (now - d.residueBorn) / d.residueLife;

      if (k >= 1) {
        this.release(i);
        continue;
      }

      d.uni.uFill.value = Math.min(1, k / 0.18);
      d.uni.uAlpha.value = 0.3 * (1 - k);
    }
  }

  clear() {
    this.zoneById.clear();
    this.free.length = 0;
    this.lastNow = 0;
    this.frame = 0;

    for (const [index, decal] of this.decals.entries()) {
      decal.mesh.visible = false;
      decal.zoneId = null;
      decal.residueLife = 0;
      decal.leftAt = 0;
      decal.seenFrame = 0;
      this.free.push(index);
    }
  }

  dispose() {
    for (const d of this.decals) {
      this.scene.remove(d.mesh);
      d.mesh.geometry.dispose();
      const m = d.mesh.material;

      if (Array.isArray(m)) {
        for (const mm of m) {
          mm.dispose();
        }
      } else {
        m.dispose();
      }
    }

    this.decals.length = 0;
    this.zoneById.clear();
    this.free.length = 0;
  }

  private acquire() {
    if (this.free.length === 0) {
      const spare = this.decals.findIndex((d) => d.residueLife > 0 || d.leftAt > 0);

      if (spare !== -1) {
        this.release(spare);
      }
    }

    return this.free.pop() ?? -1;
  }

  private release(idx: number) {
    const d = this.decals[idx];

    if (!d) {
      return;
    }

    d.mesh.visible = false;
    d.zoneId = null;
    d.residueLife = 0;
    d.leftAt = 0;
    this.free.push(idx);
  }
}
