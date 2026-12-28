import * as THREE from "three";
import { uploadPrefix } from "./buffer-upload.ts";

export type ParticlePriority = "ambient" | "impact" | "major";

const PRIORITY = { ambient: 0, impact: 1, major: 2 } satisfies Readonly<
  Record<ParticlePriority, number>
>;

const RANKED: readonly ParticlePriority[] = ["ambient", "impact", "major"];
const emptyList: () => number[] = () => [];

export interface SpawnOptions {
  /** Ambient leaves impact headroom; major may replace less important particles. */
  priority?: ParticlePriority;
  /** World position (y is up; sim-plane callers pass (x, height, simY)). */
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  /** Base color as hex. */
  color?: number;
  /** Start scale (fx.ts `s0`). */
  size: number;
  /** Lifetime in seconds (callers bake their own jitter, as fx.ts does). */
  life: number;
  /** Vertical acceleration per second (fx.ts convention; default 0). */
  gravity?: number;
  /** Velocity decay per second (default 0). */
  drag?: number;
  /** Elongate along the velocity direction (energy/sparks). */
  stretch?: boolean;
  /** Color multiplier for hot cores. Default 1. */
  bright?: number;
  /** Colour the particle turns into over its life. Omit to keep one colour. */
  to?: number;
  /** Colour passed through halfway to `to`, so yellow fire cools through red and not through olive. */
  via?: number;
  /** Fire: its folds glow while it is young. */
  burns?: boolean;
}

const scratchPos = new THREE.Vector3();
const scratchQuat = new THREE.Quaternion();
const scratchScale = new THREE.Vector3();
const scratchMat = new THREE.Matrix4();
const scratchDir = new THREE.Vector3();
const scratchCol = new THREE.Color();
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const ZERO_MAT = new THREE.Matrix4().makeScale(0, 0, 0);

interface Slot {
  priority: ParticlePriority;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  s0: number;
  gravity: number;
  drag: number;
  stretch: boolean;
  r: number;
  g: number;
  b: number;
  r1: number;
  g1: number;
  b1: number;
  via: THREE.Color;
  burns: boolean;
}

const makeSlot: () => Slot = () => ({
  b: 1,
  b1: 1,
  burns: false,
  drag: 0,
  g: 1,
  g1: 1,
  gravity: 0,
  life: 0,
  maxLife: 1,
  priority: "impact",
  px: 0,
  py: 0,
  pz: 0,
  r: 1,
  r1: 1,
  s0: 1,
  stretch: false,
  via: new THREE.Color(),
  vx: 0,
  vy: 0,
  vz: 0,
});

const fillSlot = (s: Slot, o: SpawnOptions) => {
  s.px = o.x;
  s.py = o.y;
  s.pz = o.z;
  s.vx = o.vx ?? 0;
  s.vy = o.vy ?? 0;
  s.vz = o.vz ?? 0;
  s.maxLife = Math.max(0.016, o.life);
  s.life = s.maxLife;
  s.s0 = o.size;
  s.gravity = o.gravity ?? 0;
  s.drag = o.drag ?? 0;
  s.stretch = o.stretch ?? false;
  s.burns = o.burns ?? false;
  const bright = o.bright ?? 1;

  scratchCol.setHex(o.color ?? 0xff_ff_ff);

  s.r = scratchCol.r * bright;
  s.g = scratchCol.g * bright;
  s.b = scratchCol.b * bright;

  if (o.to !== undefined) {
    scratchCol.setHex(o.to);
  }

  s.r1 = o.to === undefined ? s.r : scratchCol.r;
  s.g1 = o.to === undefined ? s.g : scratchCol.g;
  s.b1 = o.to === undefined ? s.b : scratchCol.b;

  if (o.via === undefined) {
    s.via.setRGB((s.r + s.r1) / 2, (s.g + s.g1) / 2, (s.b + s.b1) / 2);
  } else {
    s.via.setHex(o.via);
  }
};

const NEWBORN = 0.05;

const swell = (left: number, puff: boolean) => {
  if (!puff) {
    return Math.min(1, left * 1.6);
  }

  const age = 1 - left;
  const open = Math.min(1, 0.45 + age * 5);

  const shut = Math.min(1, left * 1.6);

  return open * shut * (2 - shut);
};

const WHOLE = 0.3;

const torn = (left: number) => Math.max(0, 1 - left / WHOLE);

export class Pool {
  readonly mesh: THREE.InstancedMesh;
  private readonly slots: Slot[] = [];
  private readonly live = {
    ambient: emptyList(),
    impact: emptyList(),
    major: emptyList(),
  } satisfies Record<ParticlePriority, number[]>;
  private readonly livePos: number[] = [];
  private readonly free: number[] = [];
  private readonly colorAttr: THREE.InstancedBufferAttribute;
  private readonly heat: THREE.InstancedBufferAttribute;
  private highWater = 0;
  private dirty = false;

  private readonly cap: number;
  private readonly reserve: number;
  private readonly puff: boolean;

  constructor(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    cap: number,
    reserve: number,
    puff: boolean,
  ) {
    this.cap = cap;
    this.reserve = reserve;
    this.puff = puff;
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.colorAttr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = this.colorAttr;
    this.heat = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2);
    this.heat.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aHeat", this.heat);

    for (let i = cap - 1; i >= 0; i -= 1) {
      this.free.push(i);
    }

    for (let i = 0; i < cap; i += 1) {
      this.slots.push(makeSlot());
      this.livePos.push(0);
    }
  }

  spawn(o: SpawnOptions) {
    const priority = o.priority ?? "impact";

    if (priority === "ambient" && this.free.length <= this.reserve) {
      return;
    }

    const freeIndex = this.free.pop();
    const idx = freeIndex ?? this.replaceable(priority);

    if (idx === null) {
      return;
    }

    const s = this.slots[idx];

    if (!s) {
      return;
    }

    if (freeIndex === undefined) {
      this.unlink(idx, s.priority);
    }

    this.link(idx, priority);
    s.priority = priority;
    fillSlot(s, o);

    if (idx >= this.highWater) {
      this.highWater = idx + 1;
      this.mesh.count = this.highWater;
    }

    this.writeInstance(idx, s, 1);
    this.dirty = true;
  }

  private replaceable(priority: ParticlePriority) {
    for (const rank of RANKED) {
      if (PRIORITY[rank] >= PRIORITY[priority]) {
        return null;
      }

      let candidate: number | undefined;
      let fraction = Infinity;

      for (const idx of this.live[rank]) {
        const slot = this.slots[idx];

        if (!slot) {
          continue;
        }

        const remaining = slot.life / slot.maxLife;

        if (remaining < fraction) {
          candidate = idx;
          fraction = remaining;
        }
      }

      if (candidate !== undefined) {
        return candidate;
      }
    }

    return null;
  }

  private link(idx: number, priority: ParticlePriority) {
    const list = this.live[priority];
    this.livePos[idx] = list.length;
    list.push(idx);
  }

  private unlink(idx: number, priority: ParticlePriority) {
    const list = this.live[priority];
    const at = this.livePos[idx] ?? 0;
    const last = list.pop();

    if (last !== undefined && last !== idx) {
      list[at] = last;
      this.livePos[last] = at;
    }
  }

  /** How many are in the air. */
  liveCount() {
    return this.live.ambient.length + this.live.impact.length + this.live.major.length;
  }

  counts() {
    return {
      active: this.liveCount(),
      ambient: this.live.ambient.length,
      capacity: this.cap,
      impact: this.live.impact.length,
      major: this.live.major.length,
    };
  }

  update(dt: number, real = dt) {
    for (const rank of RANKED) {
      const list = this.live[rank];

      for (let i = list.length - 1; i >= 0; i -= 1) {
        const idx = list[i];
        const s = idx === undefined ? undefined : this.slots[idx];

        if (idx === undefined || !s) {
          continue;
        }

        const step = s.maxLife - s.life < NEWBORN ? real : dt;
        s.life -= step;

        if (s.life <= 0) {
          this.mesh.setMatrixAt(idx, ZERO_MAT);
          this.unlink(idx, rank);
          this.release(idx);
          this.dirty = true;
          continue;
        }

        s.vy += s.gravity * step;

        if (s.drag > 0) {
          const d = Math.max(0, 1 - s.drag * step);
          s.vx *= d;
          s.vy *= d;
          s.vz *= d;
        }

        s.px += s.vx * step;
        s.py += s.vy * step;
        s.pz += s.vz * step;
        this.writeInstance(idx, s, s.life / s.maxLife);
        this.dirty = true;
      }
    }

    if (this.dirty) {
      const n = this.highWater;
      this.mesh.count = n;
      uploadPrefix(this.mesh.instanceMatrix, n * 16);
      uploadPrefix(this.colorAttr, n * 3);
      uploadPrefix(this.heat, n * 2);

      this.dirty = this.liveCount() > 0;
    }
  }

  private release(idx: number) {
    const { free } = this;
    let lo = 0;
    let hi = free.length;

    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);

      if ((free[mid] ?? -1) > idx) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    free.splice(lo, 0, idx);

    while (this.highWater > 0 && (this.slots[this.highWater - 1]?.life ?? 0) <= 0) {
      this.highWater -= 1;
    }
  }

  private writeInstance(idx: number, s: Slot, t: number) {
    const sc = Math.max(0.01, s.s0 * swell(t, this.puff));
    scratchPos.set(s.px, s.py, s.pz);

    if (s.stretch) {
      const speed = Math.hypot(s.vx, s.vy, s.vz);

      if (speed > 1e-4) {
        scratchDir.set(s.vx / speed, s.vy / speed, s.vz / speed);
        scratchQuat.setFromUnitVectors(Z_AXIS, scratchDir);
      } else {
        scratchQuat.identity();
      }

      scratchScale.set(sc, sc, sc * (1 + Math.min(1.3, speed * 0.12)));
    } else {
      scratchQuat.setFromAxisAngle(Y_AXIS, idx * 2.4);
      scratchScale.set(sc, sc, sc);
    }

    scratchMat.compose(scratchPos, scratchQuat, scratchScale);
    this.mesh.setMatrixAt(idx, scratchMat);

    this.heat.setXY(idx, s.burns ? Math.max(0, 1 - (1 - t) * 1.15) : 0, torn(t));
    const k = Math.min(1, (1 - t) * 1.6);
    const early = Math.min(1, k * 2);
    const late = Math.max(0, k * 2 - 1);
    this.colorAttr.setXYZ(
      idx,
      s.r + (s.via.r - s.r) * early + (s.r1 - s.via.r) * late,
      s.g + (s.via.g - s.g) * early + (s.g1 - s.via.g) * late,
      s.b + (s.via.b - s.b) * early + (s.b1 - s.via.b) * late,
    );
  }

  clear() {
    for (const slot of this.slots) {
      slot.life = 0;
    }

    this.update(0);
    this.mesh.count = 0;
    this.highWater = 0;
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    const m = this.mesh.material;

    if (Array.isArray(m)) {
      for (const mm of m) {
        mm.dispose();
      }
    } else {
      m.dispose();
    }

    this.mesh.dispose();
  }
}
