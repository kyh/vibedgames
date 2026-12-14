import * as THREE from "three";

export const PARTICLE_MASK = { blade: 2, chip: 1, drop: 3, round: 0, streak: 4, glint: 5 } as const;

export interface EmitOpts {
  count: number;
  color: THREE.Color;
  speed: number;
  spread: number;
  up: number;
  size: number;
  life: number;
  gravity: number;
  drag: number;
  dir?: { x: number; y: number; z: number };
  dirSpeed?: number;
  intensity?: number;
  channel?: boolean | "promotion";
  mask?: keyof typeof PARTICLE_MASK;
}

const VERT = `
  attribute float aLife;
  attribute float aMax;
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aChannel;
  attribute float aGrain;
  attribute vec3 aVelocity;
  uniform float uScale;
  uniform float uGrow;
  uniform vec3 uTierCol;
  varying float vAlpha;
  varying vec3 vColor;
  varying float vGrain;
  varying vec2 vAxis;
  void main() {
    // Point sizes below one pixel may clamp to one on mobile GPUs.
    // Clip retired slots outright so they cannot leave pinholes in depth.
    if (aLife <= 0.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 1.0;
      return;
    }
    vGrain = aGrain;
    vColor = aColor * mix(vec3(1.0), uTierCol, min(aChannel, 1.0));
    vAlpha = clamp(aLife / max(aMax, 0.0001), 0.0, 1.0);
    float shrinkRamp = mix(0.6, 1.4, vAlpha);
    float growRamp = mix(1.5, 0.7, vAlpha);
    float ramp = mix(shrinkRamp, growRamp, uGrow * (1.0 - step(0.5, aGrain)));
    // gl_PointCoord has a downward Y axis. Keep a safe fallback for a drop
    // at the top of its arc or a spark travelling directly at the camera.
    vec2 projected = (mat3(modelViewMatrix) * aVelocity).xy * vec2(1.0,-1.0);
    float speedSq = dot(projected,projected);
    vAxis = speedSq > 0.001 ? projected * inversesqrt(speedSq) : vec2(0.0,1.0);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    if (aGrain == ${PARTICLE_MASK.streak}.0) {
      mv.z += min(0.15, 0.17*aSize);
      mv.y += 0.13*aSize;
    }
    if (aChannel > 1.5) {
      vAlpha *= smoothstep(0.0, 0.085, aMax - aLife);
    }
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * ramp * uScale / max(-mv.z, 0.1);
  }
`;

const mark = (attr: THREE.BufferAttribute, first: number, count: number) => {
  attr.addUpdateRange(first * attr.itemSize, count * attr.itemSize);
  attr.needsUpdate = true;
};

export class ParticleField {
  readonly points: THREE.Points;
  private readonly n: number;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private life: Float32Array;
  private max: Float32Array;
  private chan: Float32Array;
  private grain: Float32Array;
  private vel: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private cursor = 0;
  private readonly mat: THREE.ShaderMaterial;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly velocityAttr: THREE.BufferAttribute;
  private readonly lifeAttr: THREE.BufferAttribute;
  private readonly emitAttrs: readonly THREE.BufferAttribute[];
  private readonly scaleUniform = { value: typeof window === "undefined" ? 1 : window.innerHeight };

  constructor(
    n: number,
    blending: THREE.Blending,
    grow: boolean,
    frag: string,
    extraUniforms: Record<string, THREE.IUniform>,
  ) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.chan = new Float32Array(n);
    this.grain = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);

    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3);
    this.velocityAttr = new THREE.BufferAttribute(this.vel, 3);
    this.lifeAttr = new THREE.BufferAttribute(this.life, 1);
    const colAttr = new THREE.BufferAttribute(this.col, 3);
    const sizeAttr = new THREE.BufferAttribute(this.size, 1);
    const maxAttr = new THREE.BufferAttribute(this.max, 1);
    const chanAttr = new THREE.BufferAttribute(this.chan, 1);
    const grainAttr = new THREE.BufferAttribute(this.grain, 1);
    this.emitAttrs = [colAttr, sizeAttr, maxAttr, chanAttr, grainAttr];

    for (const a of [this.posAttr, this.lifeAttr, this.velocityAttr, ...this.emitAttrs]) {
      a.setUsage(THREE.DynamicDrawUsage);
    }

    geo.setAttribute("position", this.posAttr);
    geo.setAttribute("aColor", colAttr);
    geo.setAttribute("aSize", sizeAttr);
    geo.setAttribute("aLife", this.lifeAttr);
    geo.setAttribute("aMax", maxAttr);
    geo.setAttribute("aChannel", chanAttr);
    geo.setAttribute("aGrain", grainAttr);
    geo.setAttribute("aVelocity", this.velocityAttr);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    this.mat = new THREE.ShaderMaterial({
      blending,
      depthWrite: false,
      fragmentShader: frag,
      transparent: true,
      uniforms: { uGrow: { value: grow ? 1 : 0 }, uScale: this.scaleUniform, ...extraUniforms },
      vertexShader: VERT,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  setScale(px: number) {
    this.scaleUniform.value = px;
  }

  emit(x: number, y: number, z: number, o: EmitOpts) {
    const { dir } = o;
    const ds = o.dirSpeed ?? 0;
    const dx = dir ? dir.x * ds : 0;
    const dy = dir ? dir.y * ds : 0;
    const dz = dir ? dir.z * ds : 0;
    const intensity = o.intensity ?? 1;
    const first = this.cursor;
    const mask = PARTICLE_MASK[o.mask ?? "round"];

    for (let k = 0; k < o.count; k += 1) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.n;
      this.pos[i * 3] = x;
      this.pos[i * 3 + 1] = y;
      this.pos[i * 3 + 2] = z;
      const ang = Math.random() * Math.PI * 2;
      const sp = o.speed * (0.4 + Math.random() * 0.6);
      this.vel[i * 3] = Math.cos(ang) * o.spread + Math.cos(ang) * sp + dx;
      this.vel[i * 3 + 1] = o.up * (0.5 + Math.random()) + dy;
      this.vel[i * 3 + 2] = Math.sin(ang) * o.spread + Math.sin(ang) * sp + dz;
      this.col[i * 3] = o.color.r * intensity;
      this.col[i * 3 + 1] = o.color.g * intensity;
      this.col[i * 3 + 2] = o.color.b * intensity;
      this.size[i] = o.size * (0.7 + Math.random() * 0.6);
      this.life[i] = o.life;
      this.max[i] = o.life;
      this.chan[i] = o.channel === "promotion" ? 2 : Number(o.channel === true);
      this.grain[i] = mask;
      this.grav[i] = o.gravity;
      this.drag[i] = o.drag;
    }

    const wrapped = first + o.count > this.n;
    const start = wrapped ? 0 : first;
    const count = wrapped ? this.n : o.count;

    if (count === 0) {
      return;
    }

    this.points.visible = true;
    mark(this.velocityAttr, start, count);
    mark(this.posAttr, start, count);
    mark(this.lifeAttr, start, count);

    for (const a of this.emitAttrs) {
      mark(a, start, count);
    }
  }

  update(dt: number) {
    if (!this.points.visible) {
      return;
    }

    let lo = this.n;
    let hi = -1;

    for (let i = 0; i < this.n; i += 1) {
      const life = this.life[i] ?? 0;

      if (life <= 0) {
        continue;
      }

      lo = Math.min(lo, i);
      hi = i;
      this.life[i] = life - dt;
      const dragF = Math.exp(-(this.drag[i] ?? 0) * dt);
      const b = i * 3;
      const vx = (this.vel[b] ?? 0) * dragF;
      const vy = (this.vel[b + 1] ?? 0) * dragF - (this.grav[i] ?? 0) * dt;
      const vz = (this.vel[b + 2] ?? 0) * dragF;
      this.vel[b] = vx;
      this.vel[b + 1] = vy;
      this.vel[b + 2] = vz;
      this.pos[b] = (this.pos[b] ?? 0) + vx * dt;
      this.pos[b + 1] = (this.pos[b + 1] ?? 0) + vy * dt;
      this.pos[b + 2] = (this.pos[b + 2] ?? 0) + vz * dt;
    }

    if (hi < lo) {
      this.points.visible = false;

      return;
    }

    mark(this.velocityAttr, lo, hi - lo + 1);
    mark(this.posAttr, lo, hi - lo + 1);
    mark(this.lifeAttr, lo, hi - lo + 1);
  }
}
