import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { Ways } from "./blade-way.ts";
import { surfaceHeight } from "../data/terrain.ts";
import { uploadPrefix } from "./buffer-upload.ts";
import { join, paint, place, softBox } from "./forest/shapes.ts";
import { createCrystalGeometry, createShardGeometry } from "./fx-geometry.ts";
import { Bank } from "./fx-spike-bank.ts";
import { createToonMaterial } from "./fx-toon.ts";

const SHARD_RATIO = 1.6;

/** What breaks out of the ground. Each kind is one draw call. */
export type SpikeKind = "cap" | "crystal" | "flame" | "slab" | "tooth" | "vine";

const VINE = [
  [0, 0, 0.16],
  [0.13, 0.2, 0.14],
  [0.2, 0.42, 0.12],
  [0.15, 0.63, 0.1],
  [0, 0.8, 0.08],
  [-0.2, 0.9, 0.06],
  [-0.38, 0.84, 0.045],
  [-0.44, 0.7, 0.02],
] as const;

const UP = new THREE.Vector3(0, 1, 0);

/** A thorny shoot that curls over at the top. */
export const vineGeometry = () => {
  const parts: THREE.BufferGeometry[] = [];

  for (const [i, [x, y, r]] of VINE.entries()) {
    const next = VINE[i + 1];

    if (!next) {
      break;
    }

    const [nx, ny, nr] = next;
    const run = new THREE.Vector3(nx - x, ny - y, 0);
    const length = run.length();
    const turn = new THREE.Quaternion().setFromUnitVectors(UP, run.normalize());
    parts.push(
      new THREE.CylinderGeometry(nr, r, length * 1.12, 7)
        .applyQuaternion(turn)
        .translate((x + nx) / 2, (y + ny) / 2, 0),
    );

    if (i > 0 && i < 6) {
      const out = i % 2 === 0 ? 1 : -1;
      parts.push(
        new THREE.ConeGeometry(0.045, 0.17, 5)
          .rotateX((out * Math.PI) / 2)
          .translate(x, y, out * (r + 0.05)),
      );
    }
  }

  return paint(join(parts), 0x5a_78_48, 0xff_ff_ff, 0.8);
};

const capGeometry = () =>
  join([
    paint(
      new THREE.CylinderGeometry(0.13, 0.19, 0.6, 9).translate(0, 0.3, 0),
      0xd8_c4_a0,
      0xff_f4_dc,
    ),
    paint(
      place(
        new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2),
        [0, 0.5, 0],
        [0, 0, 0],
        [0.5, 0.5, 0.5],
      ),
      0x7a_2e_b4,
      0xc8_6c_f0,
    ),
    ...[0, 1, 2, 3, 4].map((k) =>
      paint(
        place(
          new THREE.IcosahedronGeometry(1, 1),
          k === 0 ? [0, 0.98, 0] : [Math.cos(k * 1.57) * 0.36, 0.82, Math.sin(k * 1.57) * 0.36],
          [0, 0, 0],
          [0.1, 0.05, 0.1],
        ),
        0xff_f6_e0,
      ),
    ),
  ]);

const FLAME_RING = [
  [0, 0.2],
  [0.12, 0.4],
  [0.28, 0.5],
  [0.46, 0.4],
  [0.66, 0.24],
  [0.84, 0.11],
  [1, 0.01],
] as const;

const tongue = (low: number, top: number) => {
  const geo = new THREE.LatheGeometry(
    FLAME_RING.map(([y, r]) => new THREE.Vector2(r, y)),
    14,
  );

  const at = geo.getAttribute("position");

  for (let i = 0; i < at.count; i += 1) {
    const up = at.getY(i);
    at.setX(i, at.getX(i) + Math.sin(up * 4.2) * 0.16 * up);
    at.setZ(i, at.getZ(i) + Math.sin(up * 5.4 + 1) * 0.08 * up);
  }

  geo.computeVertexNormals();

  return paint(geo, low, top, 1.25);
};

/** A fat clay flame: one tall tongue and two small ones at its foot. */
export const flameGeometry = () =>
  join([
    tongue(0xff_d8_4a, 0xf0_38_1c),
    place(tongue(0xff_e8_7a, 0xff_6a_1c), [0.34, 0, 0.1], [0, 2, -0.24], [0.5, 0.52, 0.5]),
    place(tongue(0xff_e8_7a, 0xff_6a_1c), [-0.3, 0, -0.14], [0, 4, 0.26], [0.44, 0.44, 0.44]),
  ]);

const slabGeometry = () => {
  const box = mergeVertices(
    softBox(5, 9).scale(1, 1, 0.56).deleteAttribute("normal").deleteAttribute("uv"),
  );

  const at = box.getAttribute("position");

  for (let i = 0; i < at.count; i += 1) {
    const x = at.getX(i);
    const up = at.getY(i) + 0.5;
    const z = at.getZ(i);
    const slim = 1 - 0.42 * up;
    const rough = Math.sin(x * 9.1 + 0.7) * Math.cos(z * 13 + x * 4);
    at.setXYZ(
      i,
      x * slim + 0.06 * rough * up,
      up * (0.86 + 0.3 * rough + 0.22 * x) - 0.14,
      z * (1 - 0.55 * up) + 0.05 * Math.sin(x * 17 + up * 5),
    );
  }

  box.computeVertexNormals();

  return paint(box, 0x6a_3e_20, 0xf0_b4_70, 1.3);
};

export interface SpikeOpts {
  kind?: SpikeKind;
  h?: number;
  w?: number;
  riseMs?: number;
  holdMs?: number;
  exitMs?: number;
  tiltOut?: number;
  jitter?: number;
  /** Lean this way instead of out from the ring's centre. */
  aim?: number;
  /** How far the blow got in each direction. No spike stands past it. */
  ways?: Ways;
}

interface Spike {
  bank: Bank;
  idx: number;
  x: number;
  z: number;
  gy: number;
  outward: number;
  yaw: number;
  tilt: number;
  h: number;
  wx: number;
  wz: number;
  rise: number;
  hold: number;
  exit: number;
  t: number;
}

const toonBank = (shade: number, lit: { fire?: boolean; gem?: boolean } = {}) => {
  const mat = createToonMaterial({
    clear: true,
    grain: lit.fire !== true,
    rim: 0.22,
    shade,
    step: 0.55,
    ...lit,
  });

  mat.vertexColors = true;

  return mat;
};

const YOUNG_MS = 320;

export class SpikePool {
  private readonly blades: Bank;
  private readonly shards: Bank;
  private readonly vines: Bank;
  private readonly caps: Bank;
  private readonly slabs: Bank;
  private readonly flames: Bank;
  private readonly teeth: Bank;
  private readonly banks: readonly Bank[];
  private readonly material = toonBank(0.6);
  private readonly fire = toonBank(0.86, { fire: true });
  private readonly gem = toonBank(0.66, { gem: true });
  private active: Spike[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly lean = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();

  constructor(scene: THREE.Scene) {
    const bank = (geo: THREE.BufferGeometry, mat = this.material) => new Bank(scene, geo, mat);
    this.blades = bank(
      paint(
        createCrystalGeometry({ bend: 0.26, roughness: 0.38, seed: 7, sides: 6, taper: 0.2 }),
        0x86_96_b4,
        0xff_ff_ff,
        0.7,
      ),
      this.gem,
    );
    this.shards = bank(paint(createShardGeometry(3, 5), 0x92_a0_ba, 0xff_ff_ff), this.gem);
    this.vines = bank(vineGeometry());
    this.caps = bank(capGeometry());
    this.slabs = bank(slabGeometry());
    this.teeth = bank(
      paint(
        createCrystalGeometry({ bend: 0.3, roughness: 0.08, seed: 3, sides: 4, taper: 0.12 }),
        0x7a_48_1c,
        0xff_dc_74,
        1.2,
      ),
    );
    this.flames = new Bank(scene, flameGeometry(), this.fire);
    this.flames.mesh.castShadow = false;
    this.banks = [
      this.blades,
      this.shards,
      this.vines,
      this.caps,
      this.slabs,
      this.flames,
      this.teeth,
    ];
  }

  private bankFor(kind: SpikeKind, h: number, w: number) {
    if (kind === "crystal") {
      return h / w <= SHARD_RATIO ? this.shards : this.blades;
    }

    return {
      cap: this.caps,
      flame: this.flames,
      slab: this.slabs,
      tooth: this.teeth,
      vine: this.vines,
    }[kind];
  }

  /** Send whatever stands within `r` back into the ground. */
  settle(x: number, z: number, r: number) {
    this.yieldTo(x, z, r);
  }

  private yieldTo(x: number, z: number, r: number) {
    for (const s of this.active) {
      const standing = s.rise + s.hold;

      if (s.t > YOUNG_MS && s.t < standing && (s.x - x) ** 2 + (s.z - z) ** 2 < r * r) {
        s.hold = Math.max(0, s.t - s.rise);
        s.exit = Math.min(s.exit, 220);
      }
    }
  }

  /** A ring of `n` spikes at radius `r` around (x,z). */
  ring(x: number, z: number, r: number, n: number, color: number, opts: SpikeOpts = {}) {
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.25;

      if (opts.ways && opts.ways(a) < r) {
        continue;
      }

      this.one(x + Math.cos(a) * r, z + Math.sin(a) * r, opts.aim ?? a, color, opts);
    }
  }

  /** Spikes scattered inside a disc (vine patches, mushroom sprouts). */
  scatter(x: number, z: number, r: number, n: number, color: number, opts: SpikeOpts = {}) {
    if (opts.kind !== "flame") {
      this.yieldTo(x, z, r);
    }

    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * r;

      if (opts.ways && opts.ways(a) < rr) {
        continue;
      }

      this.one(x + Math.cos(a) * rr, z + Math.sin(a) * rr, a, color, opts);
    }
  }

  /** Clay slabs heaved up in a broken ring, leaning away from the blow. */
  heave(x: number, z: number, r: number, n: number, h: number, holdMs = 900, ways?: Ways) {
    this.yieldTo(x, z, r);

    this.ring(x, z, r, n, 0xff_ff_ff, {
      exitMs: 420,
      h,
      holdMs,
      jitter: 0.6,
      kind: "slab",
      riseMs: 90,
      tiltOut: 0.75,
      w: ((r * Math.PI * 2) / n) * 0.72,
      ways,
    });
  }

  /** Two slabs shoved apart either side of a line through (x, z). */
  split(x: number, z: number, dx: number, dz: number, gap: number, h: number) {
    for (const side of [1, -1]) {
      const ox = -dz * side;
      const oz = dx * side;
      this.one(x + ox * gap, z + oz * gap, Math.atan2(oz, ox), 0xff_ff_ff, {
        exitMs: 380,
        h,
        holdMs: 650,
        jitter: 0.4,
        kind: "slab",
        riseMs: 80,
        tiltOut: 0.7,
        w: 1.05,
      });
    }
  }

  /**
   * A full eruption: a ring of blades with a skirt of rubble packed in around
   * their feet. The rubble is what makes a field read as ground being torn open
   * rather than as N props being scaled up out of it, so it is the default
   * shape for every "matter erupts" beat.
   */
  erupt(x: number, z: number, r: number, n: number, color: number, opts: SpikeOpts = {}) {
    this.yieldTo(x, z, r);

    this.ring(x, z, r, n, color, opts);
    const h = opts.h ?? 1.2;
    const w = opts.w ?? 0.4;
    const riseMs = (opts.riseMs ?? 130) * 1.5;
    const exitMs = (opts.exitMs ?? 260) * 1.3;
    this.scatter(x, z, r * 1.12, Math.round(n * 1.4), color, {
      ...opts,
      exitMs,
      h: h * 0.32,
      jitter: 0.7,
      riseMs,
      tiltOut: 0.5,
      w: w * 1.5,
    });
  }

  private one(x: number, z: number, outward: number, color: number, opts: SpikeOpts) {
    const {
      h = 1.2,
      w = 0.4,
      riseMs = 130,
      holdMs = 700,
      exitMs = 260,
      tiltOut = 0.18,
      jitter = 0.35,
      kind = "crystal",
    } = opts;

    const bank = this.bankFor(kind, h, w);
    const idx = bank.free.pop();

    if (idx === undefined) {
      return;
    }

    if (idx >= bank.highWater) {
      bank.highWater = idx + 1;
    }

    const j = 1 - jitter / 2 + Math.random() * jitter;
    const yaw = kind === "slab" ? Math.PI / 2 - outward : Math.random() * Math.PI * 2;
    const tilt = tiltOut * (0.5 + Math.random());
    const wx = w * (0.75 + Math.random() * 0.55);
    const wz = kind === "crystal" ? w * (0.75 + Math.random() * 0.55) : wx;
    this.active.push({
      bank,
      exit: exitMs,
      gy: surfaceHeight(x, z),
      h: h * j,
      hold: holdMs,
      idx,
      outward,
      rise: riseMs,
      t: 0,
      tilt,
      wx,
      wz,
      x,
      yaw,
      z,
    });
    bank.live += 1;
    const v = 0.8 + Math.random() * 0.35;
    bank.mesh.setColorAt(idx, this.color.setHex(color).multiplyScalar(v));

    if (bank.mesh.instanceColor) {
      uploadPrefix(bank.mesh.instanceColor, bank.highWater * 3);
    }
  }

  /** `dt` holds still during hit-stop; `real` does not, so a spike born on the
   *  blow still finishes breaking the ground. */
  update(dt: number, real = dt) {
    if (this.active.length === 0 && this.banks.every((b) => b.mesh.count === 0)) {
      return;
    }

    const ms = dt * 1000;
    const youngMs = real * 1000;

    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const s = this.active[i];

      if (!s) {
        continue;
      }

      s.t += s.t < s.rise ? youngMs : ms;
      const total = s.rise + s.hold + s.exit;

      if (s.t >= total) {
        s.bank.free.push(s.idx);
        s.bank.live -= 1;
        this.dummy.position.set(0, -100, 0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        s.bank.mesh.setMatrixAt(s.idx, this.dummy.matrix);
        const last = this.active.at(-1);

        if (last) {
          this.active[i] = last;
        }

        this.active.pop();
        continue;
      }

      let k: number;
      let girth = 1;

      if (s.t < s.rise) {
        const u = s.t / s.rise;
        k = 1.12 * (1 - (1 - u) ** 3);
      } else if (s.t < s.rise + s.hold) {
        const u = (s.t - s.rise) / s.hold;
        k = 1.12 - 0.12 * Math.min(1, u * 3);
      } else {
        const u = (s.t - s.rise - s.hold) / s.exit;
        k = 1 - u * u * (3 - 2 * u);
        girth = k ** 0.7;
      }

      if (s.bank === this.flames) {
        k *= 1 + 0.16 * Math.sin(s.t * 0.021 + s.x * 5) + 0.08 * Math.sin(s.t * 0.047 + s.z * 7);
      }

      this.dummy.position.set(s.x, s.gy, s.z);
      this.lean.set(Math.sin(s.outward), 0, -Math.cos(s.outward));
      this.dummy.quaternion
        .setFromAxisAngle(this.lean, s.tilt)
        .multiply(this.turn.setFromAxisAngle(UP, s.yaw));
      this.dummy.scale.set(s.wx * girth, Math.max(0.001, s.h * k), s.wz * girth);
      this.dummy.updateMatrix();
      s.bank.mesh.setMatrixAt(s.idx, this.dummy.matrix);
    }

    for (const bank of this.banks) {
      if (bank.live === 0 && bank.mesh.count === 0) {
        continue;
      }

      const n = bank.highWater;
      bank.mesh.count = bank.live > 0 ? n : 0;
      uploadPrefix(bank.mesh.instanceMatrix, n * 16);

      if (bank.live === 0) {
        bank.highWater = 0;
      }
    }
  }

  clear() {
    for (const spike of this.active) {
      spike.t = spike.rise + spike.hold + spike.exit;
    }

    this.update(0);
  }

  dispose() {
    for (const bank of this.banks) {
      bank.dispose();
    }

    this.material.dispose();
    this.fire.dispose();
    this.gem.dispose();
  }
}
