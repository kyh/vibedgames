import * as THREE from "three";
import { HOP_HEIGHT } from "../data/config.ts";
import { surfaceHeight } from "../data/terrain.ts";
import { firstCover } from "../sim/cover.ts";
import type { FxEvent, GroundEffect, World } from "../sim/types.ts";
import { Audio } from "./audio.ts";
import { StuckArrows } from "./fx-arrow.ts";
import { ChunkPool } from "./fx-chunks.ts";
import { DamageNumbers } from "./damage-numbers.ts";
import {
  makeBubbleMaterial,
  makeCrackMaterial,
  makeRingMaterial,
  makeRuneMaterial,
  makeSlashMaterial,
  makeVortexMaterial,
  fxClock,
  tickFxShaders,
} from "./fx-shaders.ts";
import type { BubbleMaterial, CrackMaterial } from "./fx-shaders.ts";
import { createRockGeometry } from "./fx-geometry.ts";
import { createBurningRockMaterial } from "./fx-rock.ts";
import { StarPool } from "./fx-star.ts";
import type { StarOpts } from "./fx-star.ts";
import { SwirlPool } from "./fx-swirl.ts";
import { SpikePool } from "./fx-spikes.ts";
import { BoltPool } from "./fx-bolt.ts";
import { PillarPool } from "./fx-pillar.ts";
import { VoidPool } from "./fx-void.ts";
import { RibbonPool } from "./fx-ribbon.ts";
import { createBrewPoolMaterial } from "./fx-pool.ts";
import type { BrewPoolMaterial } from "./fx-pool.ts";
import { ParticlePools } from "./fx-particles.ts";
import type { ParticlePriority, SpawnOptions } from "./fx-particles.ts";
import { Telegraphs, groundFxColor } from "./telegraph.ts";
import type { View } from "./view.ts";

type FxOf<T extends FxEvent["t"]> = Extract<FxEvent, { t: T }>;

const uniform = (mat: THREE.ShaderMaterial, name: string) => {
  const u = mat.uniforms[name];

  if (!u) {
    throw new Error(`fx: shader material has no uniform ${name}`);
  }

  return u;
};

const uniformColor = (mat: THREE.ShaderMaterial, name: string) => {
  const v: unknown = uniform(mat, name).value;

  if (!(v instanceof THREE.Color)) {
    throw new TypeError(`fx: uniform ${name} is not a Color`);
  }

  return v;
};

const compileQuietly = async (
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
) => {
  await renderer.compileAsync(scene, camera).catch(() => null);
};

const localHitFreezeMs = (hits: number, melee: boolean) => {
  if (hits >= 3) {
    return 85;
  }

  if (hits === 2) {
    return 65;
  }

  return melee ? 40 : 25;
};

const FIZZLE_COLOR = new Map<string, number>([
  ["arrow", 0xff_e6_a0],
  ["fireball", 0xff_7a_2c],
  ["hexbolt", 0x7f_e0_8a],
]);

const EXPLOSION_COLOR = new Map<string, number>([
  ["hexring", 0x7f_e0_8a],
  ["keg", 0xff_b0_50],
  ["meteor", 0xff_5a_2c],
  ["nova", 0x7f_d4_ff],
  ["smite", 0xff_d7_6a],
  ["trap", 0x9a_ff_c0],
  ["vines", 0x4a_7a_3a],
]);

const RUNE_COLOR = new Map<string, number>([
  ["hexring", 0xb9_8a_e0],
  ["smite", 0xff_d7_6a],
]);

const STONE_LOOK = { bits: [0xc8_c2_b2, 0x8a_84_7a, 0xe6_e0_d0], puff: 0xf0_ea_dc } as const;

const COVER_LOOK = new Map<string, { bits: readonly number[]; puff: number }>([
  ["earth", { bits: [0xb0_74_40, 0x8a_54_2c, 0x7a_bf_3c], puff: 0xe0_b8_84 }],
  ["leaf", { bits: [0x8a_d0_44, 0x5a_a8_34, 0xc0_ea_62], puff: 0xc4_ec_8a }],
  ["stone", STONE_LOOK],
]);

const propWoodColor = (model: string) => {
  if (model.includes("keg")) {
    return 0x6a_4a_2a;
  }

  return model.includes("barrel") ? 0x7a_5a_34 : 0x8a_6a_40;
};

const streakStingerTier: (streak: number) => 0 | 1 | 2 | 3 = (streak) => {
  if (streak >= 9) {
    return 3;
  }

  if (streak >= 7) {
    return 2;
  }

  return streak >= 5 ? 1 : 0;
};

const hitColor = (dtype: string, primary: number | undefined) => {
  if (dtype === "magic") {
    return primary ?? 0xc0_70_ff;
  }

  return dtype === "pure" ? 0xff_ff_ff : 0xff_d0_6a;
};

export interface FxPalette {
  primary: number;
  secondary: number;
  accent: number;
}

export const CHAMP_FX = new Map<string, FxPalette>(
  Object.entries({
    blackknight: { accent: 0xff_e6_a0, primary: 0xff_d7_6a, secondary: 0xff_f2_c0 },
    knight: { accent: 0xff_d2_4a, primary: 0x8f_d0_ff, secondary: 0xea_f2_ff },
    mage: { accent: 0x9a_7b_ff, primary: 0xff_80_40, secondary: 0xff_d0_60 },
    ranger: { accent: 0x2c_8f_5e, primary: 0x7d_ff_b0, secondary: 0xff_e6_a0 },
    rogue: { accent: 0x7f_ff_8e, primary: 0xff_30_60, secondary: 0x6a_5a_9a },
    witch: { accent: 0x4a_7a_3a, primary: 0x7f_e0_8a, secondary: 0xb9_8a_e0 },
  } satisfies Record<string, FxPalette>),
);

const RING_POOL = 16;
const CONE_POOL = 8;
const DOME_POOL = 4;
const SLASH_POOL = 10;

const CLOUD = 0xff_fc_f4;
const EARTH = 0xf0_dc_b0;
const FLAME = { ash: 0x4a_20_26, hot: 0xff_f0_8a, red: 0xf0_4a_24 } as const;

const CRACK_POOL = 6;

interface Ring {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  life: number;
  maxLife: number;
  maxR: number;
  opacity: number;
}

interface ZonePiece {
  obj: THREE.Object3D;
  ownMat: THREE.Material | null;
  seenAt: number;
}

interface ConeDecal {
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  opacity: number;
  grow: number;
  s0: number;
}

interface Dome {
  mesh: THREE.Mesh;
  mat: BubbleMaterial;
  life: number;
  maxLife: number;
  r: number;
}

interface Slash {
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  life: number;
  maxLife: number;
}

interface Crack {
  mesh: THREE.Mesh;
  mat: CrackMaterial;
  life: number;
  maxLife: number;
}

interface Delayed {
  at: number;
  run: () => void;
}

interface ZoneAnim {
  next: number;
  next2: number;
  phase: number;
  seenAt: number;
  bornAt: number;
  born: boolean;
}

const scratch: SpawnOptions = { life: 0.3, size: 0.5, x: 0, y: 0, z: 0 };

const sp = (x: number, h: number, z: number) => {
  scratch.x = x;
  scratch.y = surfaceHeight(x, z) + h;
  scratch.z = z;
  scratch.vx = 0;
  scratch.vy = 0;
  scratch.vz = 0;
  scratch.color = 0xff_ff_ff;
  scratch.size = 0.5;
  scratch.life = 0.3;
  scratch.gravity = 0;
  scratch.drag = 0;
  scratch.stretch = false;
  scratch.bright = 1;
  scratch.to = undefined;
  scratch.priority = "impact";

  return scratch;
};

const STAR_GAP_MS = 220;
const SMALL_HEAL = 15;

export class Fx {
  readonly pools: ParticlePools;
  readonly telegraphs: Telegraphs;
  readonly chunks: ChunkPool;
  readonly spikes: SpikePool;
  readonly bolts: BoltPool;
  readonly pillars: PillarPool;
  readonly voids: VoidPool;
  readonly ribbons: RibbonPool;
  readonly stars: StarPool;
  private readonly stuck: StuckArrows;
  private readonly swirls: SwirlPool;
  private readonly rings: Ring[] = [];
  private readonly cones: ConeDecal[] = [];
  private readonly domes: Dome[] = [];
  private readonly slashes: Slash[] = [];
  private readonly starAt = new Map<string, number>();
  private readonly cracks: Crack[] = [];
  private readonly coneGeoCache = new Map<number, THREE.CircleGeometry>();
  private readonly rimGeoCache = new Map<number, THREE.RingGeometry>();
  private readonly ringPlane = new THREE.PlaneGeometry(2, 2);
  private readonly zonePieces = new Map<string, ZonePiece>();
  private readonly brewPools = new Map<string, BrewPoolMaterial>();
  private readonly vortexGeo = new THREE.CylinderGeometry(1, 0.72, 1, 20, 1, true);
  private readonly cometGeo = createRockGeometry({ craters: 6, cuts: 8, detail: 2, seed: 4 });
  private readonly rockMat = createBurningRockMaterial(fxClock);
  private pendingWarm: { renderer: THREE.WebGLRenderer; camera: THREE.Camera } | null = null;
  private readonly warmParked: { mesh: THREE.Mesh; ownMat: boolean }[] = [];
  private readonly boltFrom = new THREE.Vector3();
  private readonly boltTo = new THREE.Vector3();
  private delayed: Delayed[] = [];
  private clock = 0;
  private nowMs = 0;
  private readonly numbers: DamageNumbers;
  readonly audio = new Audio();
  private readonly zoneAnim = new Map<string, ZoneAnim>();
  private zoneSweepAt = 0;
  readonly feed: {
    killerName: string;
    victimName: string;
    leader?: boolean;
    killer: string;
    victim: string;
  }[] = [];
  readonly toasts: { text: string; kind: string }[] = [];
  localId = "";
  localOwnerId = "";
  /** Set when the local player dies — the death screen reads the killer. */
  lastDeath: { killerName: string; at: number } | null = null;
  /** Drained by the reticle: one entry per landed local hit. */
  readonly localHits: { crit: boolean }[] = [];
  /** Best kill streak this match (end-card stat). */
  bestStreak = 0;
  private lx = 0;
  private ly = 0;
  private localTeam = "";
  private localMelee = true;
  private hitsThisFrame = 0;
  private heavyThisFrame = false;

  private readonly scene: THREE.Scene;
  private readonly view: View;

  constructor(scene: THREE.Scene, view: View) {
    this.scene = scene;
    this.view = view;
    this.pools = new ParticlePools(scene);
    this.telegraphs = new Telegraphs(scene);
    this.chunks = new ChunkPool(scene);
    this.spikes = new SpikePool(scene);
    this.bolts = new BoltPool(scene, fxClock);
    this.pillars = new PillarPool(scene);
    this.voids = new VoidPool(scene, fxClock);
    this.ribbons = new RibbonPool(scene, fxClock);
    this.stars = new StarPool(scene);
    this.stuck = new StuckArrows(scene);
    this.swirls = new SwirlPool(scene);

    for (let i = 0; i < RING_POOL; i += 1) {
      const mat = makeRingMaterial();
      const mesh = new THREE.Mesh(this.ringPlane, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({ life: 0, mat, maxLife: 1, maxR: 1, mesh, opacity: 1 });
    }

    for (let i = 0; i < CONE_POOL; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        blending: THREE.NormalBlending,
        color: 0xff_ff_ff,
        depthWrite: false,
        side: THREE.DoubleSide,
        transparent: true,
      });

      const pivot = new THREE.Group();
      const mesh = new THREE.Mesh(this.coneGeo(0.61), mat);
      pivot.add(mesh);
      pivot.visible = false;
      scene.add(pivot);
      this.cones.push({ grow: 1, life: 0, mat, maxLife: 1, mesh, opacity: 1, pivot, s0: 1 });
    }

    for (let i = 0; i < SLASH_POOL; i += 1) {
      const mat = makeSlashMaterial();
      const mesh = new THREE.Mesh(this.ringPlane, mat);
      const pivot = new THREE.Group();
      pivot.add(mesh);
      pivot.visible = false;
      scene.add(pivot);
      this.slashes.push({ life: 0, mat, maxLife: 1, mesh, pivot });
    }

    this.warmRig(scene);

    for (let i = 0; i < CRACK_POOL; i += 1) {
      const mat = makeCrackMaterial();
      const mesh = new THREE.Mesh(this.ringPlane, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.cracks.push({ life: 0, mat, maxLife: 1, mesh });
    }

    const domeGeo = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);

    for (let i = 0; i < DOME_POOL; i += 1) {
      const mat = makeBubbleMaterial(0xff_ff_ff);
      const mesh = new THREE.Mesh(domeGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.domes.push({ life: 0, mat, maxLife: 1, mesh, r: 1 });
    }

    this.numbers = new DamageNumbers(view);
  }

  /**
   * Compile every pooled FX program before a match starts.
   *
   * Three's `compile()` walks the whole graph, not just what is visible, so one
   * call warms all of these pools while they sit parked. Without it the first
   * frost nova of a match cost a 416ms hard freeze on this machine (measured —
   * tools/fx-perf.mjs) while the crystal shader compiled mid-fight; the same
   * program costs ~6ms once warm.
   *
   * Fire-and-forget: with KHR_parallel_shader_compile the work is off-thread,
   * and anything still compiling when the match starts is no worse off than it
   * would have been without this.
   */
  warm(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    this.pendingWarm = { camera, renderer };
  }

  private flushWarm() {
    const w = this.pendingWarm;

    if (!w) {
      return;
    }

    this.pendingWarm = null;
    void compileQuietly(w.renderer, this.scene, w.camera);
  }

  private warmRig(scene: THREE.Scene) {
    const park = (mesh: THREE.Mesh, ownMat: boolean) => {
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.position.set(0, -1000, 0);
      scene.add(mesh);
      this.warmParked.push({ mesh, ownMat });
    };

    park(new THREE.Mesh(this.cometGeo, this.rockMat), false);
    park(new THREE.Mesh(this.ringPlane, createBrewPoolMaterial(fxClock)), true);
  }

  update(w: World, dt: number) {
    this.flushWarm();
    this.nowMs = w.now;
    const me = w.units.get(this.localId);

    if (me) {
      this.lx = me.x;
      this.ly = me.y;
      this.localTeam = me.team;
      this.localMelee = me.attackType === "melee";

      if (!this.localOwnerId) {
        this.localOwnerId = me.ownerId;
      }

      if (me.killStreak > this.bestStreak) {
        this.bestStreak = me.killStreak;
      }

      this.audio.setListener(me.x, me.y, me.aimX, me.aimY);
    }

    this.hitsThisFrame = 0;
    this.heavyThisFrame = false;

    for (const e of w.fx) {
      this.handle(e, w);
    }

    w.fx.length = 0;

    if (this.hitsThisFrame > 0) {
      let ms = localHitFreezeMs(this.hitsThisFrame, this.localMelee);

      if (this.heavyThisFrame) {
        ms = Math.min(110, ms + 30);
      }

      this.bumpFreeze(ms);
    }

    this.clock += dt;

    for (let i = this.delayed.length - 1; i >= 0; i -= 1) {
      const d = this.delayed[i];

      if (d && this.clock >= d.at) {
        const last = this.delayed.pop();

        if (last && last !== d) {
          this.delayed[i] = last;
        }

        d.run();
      }
    }

    const vdt = dt * this.scaleNow();
    this.numbers.update(vdt);
    tickFxShaders(vdt);
    this.pools.update(vdt);
    this.chunks.update(vdt);
    this.spikes.update(vdt);
    this.bolts.update(vdt);
    this.pillars.update(vdt);
    this.voids.update(vdt);
    this.ribbons.update(vdt);
    this.stepRings(vdt);
    this.stepCones(vdt);
    this.stepDomes(vdt);
    this.stepSlashes(vdt);
    this.stepCracks(vdt);
    this.stars.update(vdt);
    this.stuck.update(vdt);
    this.swirls.update(vdt);
    this.telegraphs.update(w.now);

    for (const [id, p] of this.zonePieces) {
      if (w.now - p.seenAt > 250) {
        this.scene.remove(p.obj);
        p.ownMat?.dispose();
        this.zonePieces.delete(id);
        this.brewPools.delete(id);
      }
    }

    if (this.clock >= this.zoneSweepAt) {
      this.zoneSweepAt = this.clock + 2;

      for (const [id, st] of this.zoneAnim) {
        if (w.now - st.seenAt > 1500) {
          this.zoneAnim.delete(id);
        }
      }
    }

    this.hardFreeze = Math.max(0, this.hardFreeze - dt);
    this.slowMo = Math.max(0, this.slowMo - dt);
  }

  private hardFreeze = 0;
  private slowMo = 0;
  /** Briefly hard-freeze the visual layer (impact weight). */
  bumpFreeze(ms: number) {
    this.hardFreeze = Math.max(this.hardFreeze, ms / 1000);
  }
  /** Visual-time multiplier the scene applies to anim/camera lerps this frame. */
  scaleNow() {
    if (this.hardFreeze > 0) {
      return 0.05;
    }

    return this.slowMo > 0 ? 0.35 : 1;
  }

  private att(x: number, y: number) {
    return Math.min(1, Math.max(0.2, 1 - Math.hypot(x - this.lx, y - this.ly) / 38));
  }

  private within(x: number, y: number, r: number) {
    return (x - this.lx) ** 2 + (y - this.ly) ** 2 <= r * r;
  }

  private handle(e: FxEvent, w: World) {
    switch (e.t) {
      case "hit": {
        this.hitFx(e, w);
        break;
      }

      case "strike": {
        this.strikeFx(e.tag, e.x, e.y, e.dx, e.dy, e.r);
        break;
      }

      case "fizzle": {
        this.fizzleFx(e);
        break;
      }

      case "coverHit": {
        this.coverHitFx(e);
        break;
      }

      case "propBreak": {
        this.propBreakFx(e);
        break;
      }

      case "swing": {
        this.swingFx(e);
        break;
      }

      case "explosion": {
        this.explosionFx(e);
        break;
      }

      case "death": {
        this.deathFx(e);
        break;
      }

      case "cast": {
        this.castFx(e);
        break;
      }

      case "levelup": {
        this.levelupFx(e);
        break;
      }

      case "heal": {
        this.fountain(e.x, e.y, 10, 0x6b_ff_8e);
        this.healNumber(e);
        break;
      }

      case "blink": {
        this.blinkFx(e);
        break;
      }

      case "itemUse": {
        this.itemUseFx(e.x, e.y, e.item);
        break;
      }

      case "perfectDodge": {
        this.perfectDodgeFx(e);
        break;
      }

      case "delivery": {
        this.fountain(e.x, e.y, 14, 0x66_ff_cc);
        this.castDome(e.x, e.y, 0x66_ff_cc, 1.6);
        this.audio.delivery();
        break;
      }

      case "coinThrow": {
        this.coinThrowFx(e);
        break;
      }

      case "coinGrab": {
        this.fountain(e.x, e.y, 14, 0xff_d2_4a);
        this.numbers.add(e.gold, e.x, e.y, "gold", this.nowMs, "");
        this.view.addTrauma(0.12);
        this.audio.coin();
        break;
      }

      case "kill": {
        this.killFx(e);
        break;
      }

      case "notify": {
        this.notifyFx(e);
        break;
      }

      default: {
        break;
      }
    }
  }

  private castFx(e: FxOf<"cast">) {
    this.signatureCast(`${e.champId}:${e.key}`, e.x, e.y, e.dx, e.dy);
    this.audio.cast(e.champId, e.key, e.x, e.y, e.unitId === this.localId);

    if (e.key === "R" && this.within(e.x, e.y, 1.5)) {
      this.view.punchFov(2.2);
    }
  }

  private perfectDodgeFx(e: FxOf<"perfectDodge">) {
    this.impactRing(e.x, e.y, 0x66_ff_e0, 2.2);
    this.flash(e.x, 1.1, e.y, 0x9f_ff_e8, 1);

    if (e.unit === this.localId) {
      this.slowMo = Math.max(this.slowMo, 0.2);
      this.numbers.spawn("PERFECT", e.x, e.y, "banner", this.nowMs);
    }
  }

  private hitFx(e: FxOf<"hit">, w: World) {
    const attacker = w.units.get(e.by);
    const palette = attacker ? CHAMP_FX.get(attacker.champId) : undefined;
    const color = hitColor(e.dtype, palette?.primary);
    const heavy = e.crit ?? false;
    const mine = e.by !== "" && e.by === this.localId;
    const onMe = e.to === this.localId;
    const distantBasic = !mine && !onMe && !heavy && !this.within(e.x, e.y, 14);
    const priority: ParticlePriority = mine || onMe || heavy ? "major" : "impact";
    this.hitVisuals(e, { color, distantBasic, heavy, priority });

    if (heavy) {
      this.audio.crit(e.x, e.y, onMe);
    }

    this.hitFeel(e, { distantBasic, heavy, mine, onMe });
    this.audio.hit(e.x, e.y, e.dtype, onMe);
    this.hitNumber(e, heavy);
  }

  private hitVisuals(
    e: FxOf<"hit">,
    o: { color: number; distantBasic: boolean; heavy: boolean; priority: ParticlePriority },
  ) {
    const { color, distantBasic, heavy, priority } = o;

    if (distantBasic) {
      this.sparks(e.x, 1.1, e.y, e.dx, e.dy, 3, color, priority);

      return;
    }

    this.sparks(e.x, 1.1, e.y, e.dx, e.dy, heavy ? 14 : 6, color, priority);

    if (!heavy && this.nowMs - (this.starAt.get(e.to) ?? -STAR_GAP_MS) < STAR_GAP_MS) {
      return;
    }

    this.starAt.set(e.to, this.nowMs);
    this.star(e.x + e.dx * 0.5, 1.2, e.y + e.dy * 0.5, heavy ? 1.35 : 0.8, color, {
      life: heavy ? 0.2 : 0.13,
      spikes: heavy ? 11 : 8,
    });
    this.poof(e.x + e.dx * 0.6, 0.9, e.y + e.dy * 0.6, heavy ? 5 : 2, {
      size: heavy ? 0.85 : 0.5,
      speed: heavy ? 3.4 : 2.2,
    });

    if (heavy) {
      this.shockwave(e.x, e.y, 0xff_d2_4a, 3, 0.34);
    }
  }

  private hitFeel(
    e: FxOf<"hit">,
    o: { distantBasic: boolean; heavy: boolean; mine: boolean; onMe: boolean },
  ) {
    const { distantBasic, heavy, mine, onMe } = o;

    if (mine) {
      this.view.addTrauma(0.05);
      this.view.kick(e.dx, e.dy, heavy ? 0.55 : 0.34);

      if (heavy) {
        this.view.punchFov(1.8);
      }

      this.hitsThisFrame += 1;

      if (heavy) {
        this.heavyThisFrame = true;
      }

      this.localHits.push({ crit: heavy });
    } else if (onMe) {
      this.view.addTrauma(heavy ? 0.22 : 0.16);
      this.view.kick(e.dx, e.dy, 0.5);
    } else {
      this.view.addTrauma((distantBasic ? 0.015 : 0.06) * this.att(e.x, e.y));
    }
  }

  private fizzleFx(e: FxOf<"fizzle">) {
    const fc = FIZZLE_COLOR.get(e.kind) ?? 0xb0_70_ff;

    for (let i = 0; i < 4; i += 1) {
      const o = sp(e.x + (Math.random() - 0.5) * 0.4, 1.1, e.y + (Math.random() - 0.5) * 0.4);
      o.vx = (Math.random() - 0.5) * 1.5;
      o.vz = (Math.random() - 0.5) * 1.5;
      o.vy = -0.6 - Math.random();
      o.drag = 2;
      o.life = 0.35 + Math.random() * 0.2;
      o.size = 0.28;
      o.color = fc;
      this.pools.spawn("bit", o);
    }
  }

  private coverHitFx(e: FxOf<"coverHit">) {
    const arrow = e.kind === "arrow";
    const color = FIZZLE_COLOR.get(e.kind) ?? 0xb0_70_ff;
    const near = this.within(e.x, e.y, 18);
    const h = 1.1 + Math.max(0, surfaceHeight(e.x, e.y)) - surfaceHeight(e.x, e.y);
    const { bits, puff } = COVER_LOOK.get(e.cover) ?? STONE_LOOK;
    this.star(e.x - e.dx * 0.15, h, e.y - e.dy * 0.15, arrow ? 0.62 : 0.85, color, {
      life: 0.13,
      spikes: 7,
    });

    for (let i = 0; i < (near ? 9 : 4); i += 1) {
      const side = (Math.random() - 0.5) * 7;
      const back = 1.5 + Math.random() * 3.5;
      const o = sp(e.x - e.dx * 0.1, h + (Math.random() - 0.5) * 0.3, e.y - e.dy * 0.1);
      o.vx = -e.dx * back - e.dy * side;
      o.vz = -e.dy * back + e.dx * side;
      o.vy = 1.5 + Math.random() * 3.5;
      o.gravity = -13;
      o.drag = 1.2;
      o.life = 0.4 + Math.random() * 0.25;
      o.size = 0.5 + Math.random() * 0.35;
      o.color = bits[i % bits.length] ?? color;
      this.pools.spawn("bit", o);
    }

    this.poof(e.x - e.dx * 0.25, h - 0.2, e.y - e.dy * 0.25, near ? 4 : 2, {
      color: puff,
      size: 0.62,
      speed: 2.4,
    });

    if (arrow && e.cover !== "stone") {
      this.stuck.stick(e.x, surfaceHeight(e.x, e.y) + h, e.y, e.dx, e.dy);
    }

    this.audio.thud(e.cover, arrow, e.x, e.y);
  }

  private propBreakFx(e: FxOf<"propBreak">) {
    const wood = propWoodColor(e.model);
    this.chunks.burst(
      e.x,
      e.y,
      e.model.includes("stacked") ? 10 : 7,
      wood,
      e.explosive === true ? 7 : 5,
    );
    this.dust(e.x, e.y, 4);
    this.sparks(e.x, 0.7, e.y, 0, 1, 5, 0xd8_c0_90);
    this.impactRing(e.x, e.y, 0xc0_a0_60, 1.4);
    this.view.addTrauma(0.06 * this.att(e.x, e.y));
    this.audio.hit(e.x, e.y, "physical");
  }

  private swingFx(e: FxOf<"swing">) {
    if (e.melee) {
      return;
    }

    const c = e.dtype === "magic" ? 0xc0_70_ff : 0xff_e6_a0;
    const dx = Math.cos(e.ang);
    const dy = Math.sin(e.ang);
    this.crossGlint(e.x + dx * 0.4, 1.15, e.y + dy * 0.4, dx, dy, c, 0.7);
    this.flash(e.x, 1.1, e.y, c, 0.7);
    this.sparks(e.x, 1.1, e.y, dx, dy, 7, c);
  }

  private explosionFx(e: FxOf<"explosion">) {
    if (e.kind === "bolt") {
      this.flash(e.x, 1.1, e.y, 0xc8_a8_ff, 0.7);
      this.implode(e.x, e.y, 0xb0_70_ff, e.radius * 0.7, 5, 0.16);
      this.impactRing(e.x, e.y, 0xb0_70_ff, e.radius * 0.8);

      return;
    }

    const color = EXPLOSION_COLOR.get(e.kind) ?? 0xff_a0_30;
    const big = e.kind === "meteor";
    this.star(e.x, 1, e.y, big ? 4.4 : 2.6, color, { life: big ? 0.3 : 0.22, spikes: 13 });
    this.burst(e.x, 0.8, e.y, big ? 20 : 12, color, big ? 9 : 7, 0.5, "major");
    this.shockwave(e.x, e.y, color, e.radius);
    this.explosionKindFx(e);
    this.view.addTrauma((big ? 0.5 : 0.22) * this.att(e.x, e.y));

    if (big && this.within(e.x, e.y, 14)) {
      this.bumpFreeze(70);
    }

    this.audio.explosion();
  }

  private explosionKindFx(e: FxOf<"explosion">) {
    switch (e.kind) {
      case "nova": {
        this.spikes.erupt(e.x, e.y, e.radius * 0.7, 11, 0xbf_e8_ff, {
          exitMs: 180,
          h: 1.5,
          holdMs: 1050,
          tiltOut: 0.3,
          w: 0.62,
        });
        this.fountain(e.x, e.y, 10, 0x9f_e8_ff);
        this.telegraphs.spawnResidue(e.x, e.y, e.radius * 0.85, 0x7f_d4_ff, 1.6);
        const nx = e.x;
        const ny = e.y;
        this.delay(1.2, () => {
          this.chunks.burst(nx, ny, 9, 0x9f_d8_ff, 6);
        });
        break;
      }

      case "hexring": {
        this.voids.open(e.x, surfaceHeight(e.x, e.y), e.y, e.radius, { life: 1.1 });
        this.implode(e.x, e.y, 0xb9_8a_e0, e.radius, 10, 0.24);
        this.shockwave(e.x, e.y, 0x7f_e0_8a, e.radius, 0.5, 0.7);
        this.spikes.scatter(e.x, e.y, e.radius * 0.75, 6, 0xb9_8a_e0, {
          exitMs: 300,
          h: 0.5,
          holdMs: 1300,
          tiltOut: 0.05,
          w: 0.75,
        });
        const hx = e.x;
        const hy = e.y;
        const hr = e.radius;
        this.delay(0.25, () => {
          this.spikes.scatter(hx, hy, hr * 0.7, 5, 0x7f_e0_8a, {
            exitMs: 300,
            h: 0.42,
            holdMs: 1100,
            tiltOut: 0.05,
            w: 0.6,
          });
          this.bubbles(hx, hy, 8, 0x9f_ef_a8, hr * 0.7);
        });

        for (const t of [0.45, 0.8, 1.15]) {
          this.delay(t, () => {
            this.implode(hx, hy, 0x9f_ef_a8, hr * 0.9, 8, 0.3);
          });
        }

        break;
      }

      case "vines": {
        this.spikes.erupt(e.x, e.y, e.radius * 0.8, 9, 0x3a_6a_2a, {
          exitMs: 350,
          h: 1.6,
          holdMs: 1000,
          tiltOut: -0.45,
          w: 0.46,
        });
        this.spikes.scatter(e.x, e.y, e.radius * 0.5, 4, 0x5a_8a_3a, {
          exitMs: 300,
          h: 1,
          holdMs: 900,
          w: 0.28,
        });
        this.fountain(e.x, e.y, 12, 0x7f_e0_8a);
        this.telegraphs.spawnResidue(e.x, e.y, e.radius * 0.8, 0x20_30_18, 1.6);
        break;
      }

      case "trap": {
        this.spikes.ring(e.x, e.y, e.radius * 0.85, 8, 0x2c_5a_30, {
          exitMs: 250,
          h: 1.3,
          holdMs: 850,
          tiltOut: -0.5,
          w: 0.3,
        });
        break;
      }

      case "smite": {
        this.pillars.strike(e.x, surfaceHeight(e.x, e.y), e.y, e.radius);
        this.crack(e.x, e.y, Math.random() * Math.PI, e.radius, e.radius, 0xff_e6_a0, 1.8);
        this.star(e.x, 0.9, e.y, 2.6, 0xff_d7_6a, { life: 0.26, spikes: 12 });
        this.poof(e.x, 0.4, e.y, 9, { color: 0xff_f4_d0, size: 1.3, speed: 5 });
        this.sparks(e.x, 0.4, e.y, 0, 1, 10, 0xff_f2_c0);
        this.crossGlint(e.x, 3, e.y, 0, 1, 0xff_e6_a0, 1.1);
        break;
      }

      case "meteor": {
        this.boom(e.x, e.y, e.radius, 22, "major");
        this.debris(e.x, e.y, 6, 0x80_40_30);
        this.chunks.burst(e.x, e.y, 12, 0x5a_2a_18, 9);
        this.shockwave(e.x, e.y, 0xff_f0_c0, e.radius * 1.5, 0.55);
        this.crack(e.x, e.y, Math.random() * Math.PI, e.radius, e.radius, 0xff_80_40, 3);
        this.telegraphs.spawnResidue(e.x, e.y, e.radius * 0.8, 0x1a_0f_0a, 4);
        const mx = e.x;
        const my = e.y;
        const mr = e.radius;

        for (const t of [0.35, 0.75, 1.2]) {
          this.delay(t, () => {
            const a = Math.random() * Math.PI * 2;
            const rr = Math.random() * mr * 0.6;
            this.flames(mx + Math.cos(a) * rr, my + Math.sin(a) * rr, 4, 0.5);
          });
        }

        break;
      }

      case "fireball": {
        this.spikes.ring(e.x, e.y, e.radius * 0.45, 5, 0xff_7a_2c, {
          exitMs: 200,
          h: 0.8,
          holdMs: 260,
          w: 0.3,
        });
        this.boom(e.x, e.y, e.radius * 0.8, 11);
        this.telegraphs.spawnResidue(e.x, e.y, e.radius * 0.6, 0x1a_0f_0a, 2);
        break;
      }

      case "keg": {
        this.boom(e.x, e.y, e.radius, 16, "major");
        this.telegraphs.spawnResidue(e.x, e.y, e.radius * 0.7, 0x1a_0f_0a, 3);

        if (this.within(e.x, e.y, 12)) {
          this.bumpFreeze(40);
        }

        break;
      }

      case "hexbolt": {
        this.bubbles(e.x, e.y, 8, 0x9f_ef_a8, e.radius * 0.7);
        this.poof(e.x, 1, e.y, 6, { color: 0xc8_f8_c0, size: 1, speed: 3 });
        break;
      }

      default: {
        this.smoke(e.x, e.y, 5);
      }
    }
  }

  private deathFx(e: FxOf<"death">) {
    this.star(e.x, 1.1, e.y, 2.4, 0xff_8a_6a, { life: 0.24, spikes: 12 });
    this.poof(e.x, 0.9, e.y, 13, { priority: "major", size: 1.7, speed: 4.4 });
    this.burst(e.x, 1, e.y, 10, 0xff_f0_d0, 6, 0.6, "major");

    if (e.by !== "" && e.by === this.localOwnerId) {
      this.hardFreeze = Math.max(this.hardFreeze, 0.1);
      this.slowMo = Math.max(this.slowMo, 0.25);
      this.view.addTrauma(0.45);
      this.view.punchFov(4);
      this.shockwave(e.x, e.y, 0xff_d2_4a, 3.5);
      this.swirls.rise(e.x, e.y, 0xff_d2_4a, 3, 1.1, 0.8);
      this.audio.killConfirm();
    } else if (e.team === this.localTeam && this.localTeam !== "") {
      this.slowMo = Math.max(this.slowMo, 0.35);
      this.view.addTrauma(0.4);
    } else {
      this.view.addTrauma(0.3 * this.att(e.x, e.y));

      if (this.within(e.x, e.y, 12)) {
        this.bumpFreeze(50);
      }
    }

    this.audio.death();
  }

  private levelupFx(e: FxOf<"levelup">) {
    this.implode(e.x, e.y, 0xff_d2_4a, 2, 10, 0.25);
    this.delay(0.18, () => {
      this.fountain(e.x, e.y, 14, 0xff_d2_4a);
      this.shockwave(e.x, e.y, 0xff_d2_4a, 3, 0.5);
      this.swirls.rise(e.x, e.y, 0xff_e0_7a, 3.8, 1.15, 1.1);
      this.star(e.x, 2.6, e.y, 1.3, 0xff_d2_4a, { life: 0.3, spikes: 8 });
    });
    this.audio.levelup();
  }

  private blinkFx(e: FxOf<"blink">) {
    this.implode(e.x, e.y, 0x9a_7b_ff, 1.6, 8, 0.22);
    this.ghost(e.x, e.y, 0x9a_7b_ff);
    this.burst(e.tx, 1, e.ty, 10, 0x9a_7b_ff, 5, 0.35);
    this.impactRing(e.tx, e.ty, 0xb0_90_ff, 2.2);
    this.crossGlint(e.tx, 1.3, e.ty, 0, 1, 0xc0_a0_ff, 1.1);
  }

  private coinThrowFx(e: FxOf<"coinThrow">) {
    this.implode(e.x, e.y, 0xff_d2_4a, 1.4, 10, 0.2);
    this.delay(0.12, () => {
      this.flash(e.x, 3, e.y, 0xff_d2_4a, 1.1);
      this.burst(e.x, 3, e.y, 8, 0xff_d2_4a, 5, 0.35);
      const dx = e.tx - e.x;
      const dy = e.ty - e.y;
      this.castStreak(e.x, e.y, dx, dy, 0xff_d2_4a, 8, 8, 0.3);
    });
  }

  private killFx(e: FxOf<"kill">) {
    this.feed.push({
      killer: e.killer,
      killerName: e.killerName,
      leader: e.leader,
      victim: e.victim,
      victimName: e.victimName,
    });

    if (e.victim === this.localOwnerId) {
      this.lastDeath = { at: this.nowMs, killerName: e.killerName };
    }

    if (e.killer !== "" && e.killer === this.localOwnerId) {
      const streak = this.bestStreak;

      if (streak >= 3) {
        this.audio.stinger(streakStingerTier(streak));
      }
    }

    if (e.leader === true) {
      this.audio.leaderSlain();
    }
  }

  private notifyFx(e: FxOf<"notify">) {
    if (e.kind === "matchend") {
      this.slowMo = Math.max(this.slowMo, 1.2);
    } else {
      this.toasts.push({ kind: e.kind, text: e.text });

      if (e.kind === "delivery") {
        this.audio.delivery();
      } else if (e.kind === "leader" || e.kind === "streak") {
        this.audio.alert();
      }
    }
  }

  private itemUseFx(x: number, y: number, item: string) {
    switch (item) {
      case "swiftboots": {
        this.burst(x, 0.6, y, 8, 0x66_ff_ee, 6, 0.3);
        this.footDust(x, y, 1, 0);
        this.footDust(x, y, -1, 0);
        break;
      }

      case "talisman": {
        this.castDome(x, y, 0xff_ff_ff, 1.6, 0.3);
        this.sparks(x, 0.6, y, 0, 1, 8, 0xff_ff_ff);
        this.fountain(x, y, 6, 0xff_f2_d0);
        break;
      }

      case "bulwark": {
        this.flash(x, 1.2, y, 0xff_d2_4a, 1);
        break;
      }

      default: {
        this.flash(x, 1.1, y, 0x9f_d0_ff, 0.8);
        break;
      }
    }
  }

  private signatureCast(tag: string, x: number, y: number, dx: number, dy: number) {
    const [champ = "", key = ""] = tag.split(":");

    switch (champ) {
      case "knight": {
        this.knightCast(key, x, y, dx, dy);
        break;
      }

      case "ranger": {
        this.rangerCast(key, x, y, dx, dy);
        break;
      }

      case "mage": {
        this.mageCast(key, x, y, dx, dy);
        break;
      }

      case "rogue": {
        this.rogueCast(key, x, y, dx, dy);
        break;
      }

      case "blackknight": {
        this.blackknightCast(key, x, y, dx, dy);
        break;
      }

      case "witch": {
        this.witchCast(key, x, y, dx, dy);
        break;
      }

      default: {
        this.genericCast(x, y);
      }
    }
  }

  private genericCast(x: number, y: number) {
    this.flash(x, 1.3, y, 0x9f_d0_ff, 0.9);
    this.burst(x, 1.2, y, 6, 0x9f_d0_ff, 3, 0.3);
  }

  private knightCast(key: string, x: number, y: number, dx: number, dy: number) {
    switch (key) {
      case "Q": {
        this.implode(x, y, 0xea_f2_ff, 1.8, 7, 0.2);
        this.dust(x, y, 3);
        break;
      }

      case "W": {
        this.implode(x, y, 0x8f_d0_ff, 1.6, 6, 0.2);
        this.footDust(x, y, -dx, -dy);
        break;
      }

      case "E": {
        this.implode(x, y, 0xea_f2_ff, 2.2, 10, 0.26);
        this.castDome(x, y, 0x5f_a0_ff, 2, 0.7);
        this.shockwave(x, y, 0xea_f2_ff, 2, 0.4, 0.8);
        this.dust(x, y, 4);
        this.sparks(x, 0.4, y, 0, 1, 4, 0xff_f2_c0);
        break;
      }

      case "R": {
        this.implode(x, y, 0xbf_e0_ff, 3, 12, 0.26);
        this.shockwave(x, y, 0xea_f2_ff, 4);
        this.shockwave(x, y, 0xbf_e0_ff, 5.5, 0.5);
        this.burst(x, 1.2, y, 16, 0xbf_e0_ff, 8, 0.4);
        this.view.addTrauma(0.14);
        break;
      }

      case "DASH": {
        this.castStreak(x, y, dx, dy, 0x8f_d0_ff, 18, 10, 0.14);
        this.flash(x + dx, 1.15, y + dy, 0xea_f2_ff, 0.9);
        this.footDust(x, y, -dx, -dy);
        this.castDome(x, y, 0xea_f2_ff, 1, 0.24);
        this.crossGlint(x, 1.2, y, dx, dy, 0xea_f2_ff, 0.8);
        break;
      }

      case "JUMP": {
        this.implode(x, y, 0xea_f2_ff, 2.2, 8, 0.2);
        this.dust(x, y, 3);
        break;
      }

      default: {
        this.genericCast(x, y);
      }
    }
  }

  private rangerCast(key: string, x: number, y: number, dx: number, dy: number) {
    switch (key) {
      case "Q": {
        this.implode(x, y, 0xff_e6_a0, 1.2, 6, 0.18);
        this.crossGlint(x + dx * 0.6, 1.3, y + dy * 0.6, dx, dy, 0xff_e6_a0, 0.7);
        this.sectorRim(x, y, dx, dy, 0xff_e6_a0, 5, 0.2);
        break;
      }

      case "W": {
        this.implode(x, y, 0xff_e6_a0, 2, 10, 0.26);
        this.star(x, 2.6, y, 1.2, 0xff_d2_6a, { life: 0.34, spikes: 8 });
        this.fountain(x, y, 12, 0xff_e6_a0);
        break;
      }

      case "E": {
        this.flash(x + dx, 0.5, y + dy, 0x9a_ff_c0, 0.7);
        this.sparks(x + dx, 0.9, y + dy, 0, -1, 6, 0x9a_ff_c0);
        break;
      }

      case "R": {
        this.swirls.rise(x, y, 0xff_e6_a0, 5.5, 0.8, 0.7);
        this.implode(x, y, 0xff_e6_a0, 3, 10, 0.28);
        this.flash(x, 4.5, y, 0xff_e6_a0, 2);
        this.crossGlint(x, 8, y, dx, dy, 0xff_f2_c0, 1.6);
        this.crossGlint(x, 9.2, y, -dy, dx, 0xff_e6_a0, 1.2);
        break;
      }

      case "DASH": {
        this.castStreak(x, y, dx, dy, 0x9f_ff_e0, 14, 8, 0.1);
        this.smoke(x, y, 3);
        this.footDust(x, y, -dx, -dy);
        this.footDust(x, y, -dx, -dy);
        this.castDome(x, y, 0x7d_ff_b0, 1, 0.24);
        this.crossGlint(x, 1.2, y, dx, dy, 0x9f_ff_e0, 0.7);
        break;
      }

      case "JUMP": {
        this.dust(x, y, 4);
        this.impactRing(x, y, 0xff_e6_a0, 1.8);
        break;
      }

      default: {
        this.genericCast(x, y);
      }
    }
  }

  private mageCast(key: string, x: number, y: number, dx: number, dy: number) {
    switch (key) {
      case "Q": {
        this.implode(x, y, 0xff_a0_30, 1.4, 7, 0.2);
        this.mote(x + dx * 0.5, 1.3, y + dy * 0.5, 0xff_d0_60, 0.6, 0.25, 0.5);
        break;
      }

      case "W": {
        this.castDome(x, y, 0x7f_d4_ff, 1.8, 0.34);
        this.iceShards(x, y, 6);
        break;
      }

      case "E": {
        this.castStreak(x, y, dx, dy, 0xff_80_40, 12, 8, 0.3);
        this.flash(x + dx * 0.6, 1.3, y + dy * 0.6, 0xff_b0_60, 1);
        this.sparks(x + dx * 0.6, 1.2, y + dy * 0.6, dx, dy, 6, 0xff_80_40);
        break;
      }

      case "R": {
        this.swirls.rise(x, y, 0xff_7a_2c, 4.6, 1, 0.8);
        this.flash(x, 4, y, 0xff_80_40, 2);
        this.castStreak(x, y, 0, 1, 0xff_5a_2c, 3, 8, 1.2);
        break;
      }

      case "DASH": {
        this.implode(x, y, 0x9a_7b_ff, 1.6, 8, 0.22);
        this.crossGlint(x, 1.3, y, dx, dy, 0xc0_a0_ff, 1);
        break;
      }

      case "JUMP": {
        this.dust(x, y, 4);
        this.implode(x, y, 0xff_80_40, 2.4, 8, 0.2);
        break;
      }

      default: {
        this.genericCast(x, y);
      }
    }
  }

  private rogueCast(key: string, x: number, y: number, dx: number, dy: number) {
    switch (key) {
      case "Q": {
        this.castStreak(x, y, dx, dy, 0x7f_ff_8e, 14, 12, 0.2);
        this.smoke(x, y, 2);
        break;
      }

      case "W": {
        this.implode(x, y, 0xff_30_60, 1.4, 6, 0.16);
        this.smoke(x, y, 2);
        break;
      }

      case "E": {
        this.poof(x, 0.8, y, 16, { color: 0x8a_7a_c0, size: 1.9, speed: 4.6, to: 0x3a_2c_5c });
        this.telegraphs.spawnResidue(x, y, 2.4, 0x20_18_30, 2);
        break;
      }

      case "R": {
        this.castStreak(x, y, dx, dy, 0xff_30_60, 22, 14, 0.14);
        this.poof(x, 1.1, y, 9, { color: 0x6a_4a_a8, size: 1.5, speed: 3.6, to: 0x2c_1c_4a });
        this.star(x, 1.4, y, 1.7, 0xb0_7a_ff, { life: 0.22, spikes: 8 });
        this.smoke(x, y, 3);
        break;
      }

      case "DASH": {
        this.castStreak(x, y, dx, dy, 0x9a_8a_da, 16, 10, 0.14);
        this.poof(x, 0.8, y, 8, { color: 0x8a_7a_c0, size: 1.4, speed: 3, to: 0x3a_2c_5c });
        this.spawnResidue(x, y, 1.6, 0x20_18_30, 2);
        this.footDust(x, y, -dx, -dy);
        break;
      }

      case "JUMP": {
        this.implode(x, y, 0x6a_5a_9a, 1.8, 8, 0.2);
        this.smoke(x, y, 2);
        break;
      }

      default: {
        this.genericCast(x, y);
      }
    }
  }

  private blackknightCast(key: string, x: number, y: number, dx: number, dy: number) {
    switch (key) {
      case "Q": {
        this.implode(x, y, 0xff_f2_c0, 1.8, 7, 0.2);
        this.smoke(x, y, 2);
        break;
      }

      case "W": {
        this.castDome(x, y, 0xff_d7_6a, 1.6, 0.3);
        this.flash(x, 1.2, y, 0xff_f2_c0, 1.1);
        this.sparks(x, 0.4, y, 0, 1, 8, 0xff_f2_c0);
        this.crossGlint(x + dx, 1.4, y + dy, dx, dy, 0xff_e6_a0, 1);
        break;
      }

      case "E": {
        this.castDome(x, y, 0xff_e6_a0, 2.4, 0.5);
        this.sparks(x, 0.4, y, 0, 1, 8, 0xff_f2_c0);
        break;
      }

      case "R": {
        this.implode(x, y, 0xff_f2_c0, 4, 12, 0.24);
        this.swirls.rise(x, y, 0xff_d7_6a, 5, 1.7, 1.1);
        this.swirls.rise(x, y, 0xff_f2_c0, 4, 1.1, 0.9);
        this.star(x, 2.8, y, 2, 0xff_d7_6a, { life: 0.34, spikes: 10 });
        break;
      }

      case "DASH": {
        this.castStreak(x, y, dx, dy, 0xff_d7_6a, 16, 10, 0.16);
        this.flash(x + dx, 1.15, y + dy, 0xff_f2_c0, 1);
        this.footDust(x, y, -dx, -dy);
        this.footDust(x, y, -dx, -dy);
        this.castDome(x, y, 0xff_e6_a0, 1, 0.24);
        this.crossGlint(x, 1.2, y, dx, dy, 0xff_d7_6a, 0.8);
        break;
      }

      case "JUMP": {
        this.implode(x, y, 0xff_f2_c0, 2.6, 10, 0.22);
        this.dust(x, y, 3);
        break;
      }

      default: {
        this.genericCast(x, y);
      }
    }
  }

  private witchCast(key: string, x: number, y: number, dx: number, dy: number) {
    switch (key) {
      case "Q": {
        this.implode(x, y, 0x7f_e0_8a, 1.2, 6, 0.18);
        this.crossGlint(x + dx * 0.6, 1.3, y + dy * 0.6, dx, dy, 0x7f_e0_8a, 0.8);
        break;
      }

      case "W": {
        this.castDome(x, y, 0x7f_e0_8a, 1.8, 0.35);
        this.bubbles(x, y, 6, 0x7f_e0_8a);
        break;
      }

      case "E": {
        this.castDome(x, y, 0x4a_7a_3a, 1.4, 0.3);
        this.crossGlint(x + dx, 1.2, y + dy, dx, dy, 0x9f_ef_a8, 0.9);
        break;
      }

      case "R": {
        this.implode(x, y, 0xb9_8a_e0, 3, 12, 0.26);
        this.castDome(x, y, 0x7f_e0_8a, 2.4, 0.45);
        this.bubbles(x, y, 8, 0x9f_ef_a8);
        break;
      }

      case "DASH": {
        this.castStreak(x, y, dx, dy, 0xb9_8a_e0, 20, 12, 0.14);
        this.footDust(x, y, -dx, -dy);
        this.mote(x, 0.6, y, 0x7f_e0_8a, 2, 0.6, 0.3);
        this.castDome(x, y, 0x7f_e0_8a, 1, 0.24);
        this.crossGlint(x, 1.2, y, dx, dy, 0xb9_8a_e0, 0.7);
        break;
      }

      case "JUMP": {
        this.implode(x, y, 0xb9_8a_e0, 2.4, 8, 0.2);
        this.bubbles(x, y, 4, 0x9f_ef_a8);
        break;
      }

      default: {
        this.genericCast(x, y);
      }
    }
  }

  private strikeFx(tag: string, x: number, y: number, dx: number, dy: number, r: number) {
    const [champ = "", key = ""] = tag.split(":");

    if (key === "JUMP") {
      this.jumpStrikeFx(champ, x, y, dx, dy, r);

      return;
    }

    if (champ === "rogue") {
      this.rogueStrikeFx(key, x, y, dx, dy, r);

      return;
    }

    switch (tag) {
      case "spin": {
        this.shockwave(x, y, 0x8f_d0_ff, r, 0.3);
        this.slashArc(x, y, Math.atan2(dy, dx), r * 1.2, 0xbf_e0_ff, {
          height: 1,
          life: 0.34,
          span: 3.1,
          tilt: 0,
        });
        this.burst(x, 1.1, y, 12, 0xbf_e0_ff, 7, 0.3);
        this.dust(x, y, 5);

        if (this.within(x, y, 12)) {
          this.view.addTrauma(0.1);
        }

        break;
      }

      case "knight:Q": {
        this.slashArc(x, y, Math.atan2(dy, dx), r, 0xdb_e8_ff, {
          life: 0.3,
          span: 0.85,
          tilt: 0.3,
        });
        this.sectorRim(x, y, dx, dy, 0xea_f2_ff, r, 0.79);
        this.sparks(x + dx, 1.2, y + dy, dx, dy, 12, 0xea_f2_ff);
        this.crack(x + dx * 2, y + dy * 2, Math.atan2(dy, dx), 2.2, 1.5, 0x8f_d0_ff, 1.8);
        this.chunks.burst(x + dx * 1.8, y + dy * 1.8, 3, 0x6a_70_78, 4);

        if (this.within(x, y, 12)) {
          this.view.addTrauma(0.08);
        }

        break;
      }

      case "knight:W": {
        this.groundSplit(x, y, dx, dy);
        break;
      }

      case "ranger:Q": {
        this.castStreak(x, y, dx, dy, 0xff_e6_a0, 20, 12, 0.45);
        this.flash(x + dx, 1.3, y + dy, 0xff_ff_ff, 0.9);
        break;
      }

      case "mage:Q": {
        this.castStreak(x, y, dx, dy, 0xff_a0_30, 14, 12, 0.22);
        this.flash(x + dx, 1.3, y + dy, 0xff_d0_60, 1.2);
        break;
      }

      case "witch:Q": {
        this.castStreak(x, y, dx, dy, 0x7f_e0_8a, 16, 10, 0.12);
        this.flash(x + dx, 1.3, y + dy, 0xb0_ff_b8, 0.9);
        break;
      }

      case "blackknight:Q": {
        this.slashArc(x, y, Math.atan2(dy, dx), r, 0xff_d7_6a, {
          life: 0.32,
          span: 1,
          tilt: 0.25,
        });
        this.sectorRim(x, y, dx, dy, 0xff_f2_c0, r, 0.96);
        this.sparks(x + dx, 1.2, y + dy, dx, dy, 10, 0xff_f2_c0);
        const gx = x + dx * 2.2;
        const gy = y + dy * 2.2;
        this.delay(0.12, () => {
          this.sparks(gx, 2.4, gy, 0, -1, 8, 0xff_e6_a0);
        });
        break;
      }

      case "blackknight:R": {
        this.crack(x, y, Math.random() * Math.PI, 4.6, 4.6, 0xff_d7_6a, 3);
        this.shockwave(x, y, 0xff_d7_6a, 5.5);
        this.shockwave(x, y, 0xff_f2_c0, 4, 0.5);
        this.burst(x, 1.2, y, 20, 0xff_d7_6a, 9, 0.4);
        this.chunks.burst(x, y, 10, 0x7a_62_38, 7);
        this.smoke(x, y, 6);

        if (this.within(x, y, 14)) {
          this.bumpFreeze(60);
          this.view.screenPulse(0.14, 0.22);
        }

        this.view.addTrauma(0.18);
        break;
      }

      default: {
        this.impactRing(x, y, 0x9f_d0_ff, Math.max(1.2, r * 0.6));
      }
    }
  }

  private groundSplit(x: number, y: number, dx: number, dy: number) {
    const ang = Math.atan2(dy, dx);
    const kx = x;
    const ky = y;
    const end = Math.min(6.4, firstCover(x, y, x + dx * 6.4, y + dy * 6.4)?.far ?? 6.4);

    for (let seg = 0; seg < 3; seg += 1) {
      const d = 1.6 + seg * 2.3;

      if (d > end) {
        break;
      }

      this.delay(seg * 0.06, () => {
        this.crack(kx + dx * d, ky + dy * d, ang, 2.4, 1.2, 0x8f_d0_ff, 2.4);
        this.dust(kx + dx * d, ky + dy * d, 3);
        this.sparks(kx + dx * d, 0.4, ky + dy * d, dx, dy, 4, 0xbf_e0_ff);
      });
    }

    this.delay(0.14, () => {
      this.impactRing(kx + dx * end, ky + dy * end, 0xea_f2_ff, 2.4);
      this.chunks.burst(kx + dx * end, ky + dy * end, 5, 0x6a_70_78, 5);
    });

    if (this.within(x, y, 14)) {
      this.view.kick(dx, dy, 0.4);
      this.view.addTrauma(0.1);
    }
  }

  private rogueStrikeFx(key: string, x: number, y: number, dx: number, dy: number, r: number) {
    switch (key) {
      case "Q": {
        this.slashArc(x, y, Math.atan2(dy, dx), 2.2, 0x7f_ff_8e, {
          life: 0.24,
          span: 0.7,
          tilt: 0.45,
        });
        this.crossGlint(x, 1.2, y, dx, dy, 0x7f_ff_8e, 1.2);
        this.sparks(x, 1.1, y, dx, dy, 8, 0x7f_ff_8e);
        this.drips(x, y, 6, 0x4a_9a_3a);
        break;
      }

      case "W": {
        this.slashArc(x + dx * 2, y + dy * 2, Math.atan2(dy, dx), 2.4, 0xff_5a_78, {
          life: 0.26,
          span: 0.6,
          tilt: 0.5,
        });
        this.crack(x + dx * 3, y + dy * 3, Math.atan2(dy, dx), 3.4, 0.9, 0xff_30_60, 3.2, 1);
        this.castStreak(x, y, dx, dy, 0xff_30_60, 20, 12, 0.14);
        this.drips(x + dx * 3, y + dy * 3, 5, 0x8a_10_20);
        this.smoke(x + dx * 2, y + dy * 2, 3);
        break;
      }

      case "R": {
        const ang = Math.atan2(dy, dx);
        this.slashArc(x, y, ang, 2.6, 0xff_5a_78, { life: 0.28, span: 0.6, tilt: 0.55 });
        this.slashArc(x, y, ang, 2.6, 0xff_30_60, { dir: -1, life: 0.28, span: 0.6, tilt: -0.55 });
        this.flash(x, 1.2, y, 0xff_50_70, 1.3);
        this.crossGlint(x, 1.2, y, dx, dy, 0xff_30_60, 1.6);
        this.impactRing(x, y, 0xff_30_60, 2.4);
        this.drips(x, y, 8, 0x8a_10_20);

        if (this.within(x, y, 10)) {
          this.bumpFreeze(35);
          this.view.screenPulse(0.08, 0.18);
        }

        break;
      }

      default: {
        this.impactRing(x, y, 0x9f_d0_ff, Math.max(1.2, r * 0.6));
      }
    }
  }

  private jumpStrikeFx(champ: string, x: number, y: number, dx: number, dy: number, r: number) {
    switch (champ) {
      case "knight": {
        this.shockwave(x, y, 0x8f_d0_ff, r);
        this.crack(x, y, Math.random() * Math.PI, r, r, 0x8f_d0_ff, 2);
        this.sectorRim(x, y, dx, dy, 0xea_f2_ff, r, 0.79);
        this.chunks.burst(x, y, 4, 0x6a_70_78, 5);
        this.dust(x, y, 4);

        if (this.within(x, y, 12)) {
          this.view.addTrauma(0.12);
          this.bumpFreeze(40);
        }

        break;
      }

      case "ranger": {
        this.flash(x, HOP_HEIGHT, y, 0xff_e6_a0, 1);
        this.crossGlint(x, HOP_HEIGHT, y, dx, dy, 0xff_f2_c0, 1.4);
        const base = Math.atan2(dy, dx);

        for (let i = 0; i < 9; i += 1) {
          const a = base + (i / 9) * Math.PI * 2;
          this.sparks(x, HOP_HEIGHT, y, Math.cos(a), Math.sin(a), 3, 0xff_e6_a0);
        }

        this.shockwave(x, y, 0x7d_ff_b0, r, 0.34, 0.9, HOP_HEIGHT);

        if (this.within(x, y, 12)) {
          this.view.addTrauma(0.09);
        }

        break;
      }

      case "mage": {
        this.flash(x, HOP_HEIGHT, y, 0xff_d0_60, 1.5);
        this.burst(x, HOP_HEIGHT, y, 14, 0xff_80_40, 7, 0.4);
        this.shockwave(x, y, 0xff_80_40, r, 0.36, 0.9, HOP_HEIGHT);
        this.shockwave(x, y, 0xff_d0_60, r * 0.55, 0.26, 0.95, HOP_HEIGHT);

        if (this.within(x, y, 12)) {
          this.view.addTrauma(0.11);
          this.bumpFreeze(40);
        }

        break;
      }

      case "rogue": {
        const ang = Math.atan2(dy, dx);
        this.slashArc(x, y, ang, 1.9, 0xff_5a_78, { life: 0.24, span: 0.55, tilt: 0.5 });
        this.slashArc(x, y, ang, 1.9, 0xff_30_60, { dir: -1, life: 0.24, span: 0.55, tilt: -0.5 });
        this.impactRing(x, y, 0xff_30_60, r);
        this.smoke(x, y, 2);

        if (this.within(x, y, 10)) {
          this.bumpFreeze(35);
        }

        break;
      }

      case "blackknight": {
        this.shockwave(x, y, 0xff_d7_6a, r);
        this.crack(x, y, Math.random() * Math.PI, r, r, 0xff_d7_6a, 2.4);
        this.swirls.rise(x, y, 0xff_d7_6a, 4, 1.4, 0.8);
        this.burst(x, 1, y, 14, 0xff_d7_6a, 8, 0.4);
        this.chunks.burst(x, y, 6, 0x7a_62_38, 6);
        this.smoke(x, y, 4);

        if (this.within(x, y, 12)) {
          this.view.addTrauma(0.12);
          this.bumpFreeze(60);
        }

        break;
      }

      case "witch": {
        this.castDome(x, y, 0x7f_e0_8a, r * 0.85);
        this.impactRing(x, y, 0x9f_ef_a8, r);
        this.bubbles(x, y, 8, 0x9f_ef_a8, r * 0.85);
        this.spikes.scatter(x, y, r * 0.6, 3, 0x7f_e0_8a, {
          exitMs: 250,
          h: 0.4,
          holdMs: 900,
          tiltOut: 0.05,
          w: 0.55,
        });

        if (this.within(x, y, 12)) {
          this.view.addTrauma(0.11);
        }

        break;
      }

      default: {
        this.impactRing(x, y, 0x9f_d0_ff, Math.max(1.2, r * 0.6));
      }
    }
  }

  zoneAmbient(g: GroundEffect, now: number) {
    let st = this.zoneAnim.get(g.id);

    if (!st) {
      st = { born: true, bornAt: now, next: 0, next2: 0, phase: Math.random() * 6, seenAt: now };
      this.zoneAnim.set(g.id, st);
    }

    st.seenAt = now;
    const r = g.radius;

    this.zoneRunes(g, now, r);

    switch (g.effect) {
      case "whirlwind": {
        this.whirlwindAmbient(g, st, now, r);
        break;
      }

      case "rain": {
        this.rainAmbient(g, st, now, r);
        break;
      }

      case "meteor": {
        this.meteorAmbient(g, st, now, r);
        break;
      }

      case "brew": {
        this.brewAmbient(g, st, now, r);
        break;
      }

      case "cinderfall": {
        this.cinderfallAmbient(g, st, now, r);
        break;
      }

      case "trap": {
        break;
      }

      default: {
        if (g.enemyDps === undefined || g.enemyDps === 0 || now < st.next) {
          return;
        }

        st.next = now + 300;

        for (let i = 0; i < 2; i += 1) {
          const a = Math.random() * Math.PI * 2;
          const rr = Math.sqrt(Math.random()) * r;
          const o = sp(g.x + Math.cos(a) * rr, 0.3, g.y + Math.sin(a) * rr);
          o.vy = 1.5;
          o.color = groundFxColor(g.effect);
          o.size = 0.22;
          o.life = 0.5;
          o.priority = "ambient";
          this.pools.spawn("bit", o);
        }

        break;
      }
    }
  }

  private whirlwindAmbient(g: GroundEffect, st: ZoneAnim, now: number, r: number) {
    const v = this.zonePiece(g.id, () => {
      const mat = makeVortexMaterial(0xbf_e0_ff);

      return { obj: new THREE.Mesh(this.vortexGeo, mat), ownMat: mat };
    });

    v.seenAt = now;
    v.obj.position.set(g.x, surfaceHeight(g.x, g.y) + 1.3, g.y);
    v.obj.scale.set(r * 0.55, 2.6, r * 0.55);
    v.obj.rotation.y = now * 0.004;

    if (now >= st.next2) {
      st.next2 = now + 250;
      this.shockwave(g.x, g.y, 0x8f_d0_ff, r * 0.9, 0.24, 0.35);
      const da = Math.random() * Math.PI * 2;
      this.footDust(
        g.x + Math.cos(da) * r * 0.8,
        g.y + Math.sin(da) * r * 0.8,
        -Math.sin(da),
        Math.cos(da),
      );
    }

    if (now < st.next) {
      return;
    }

    st.next = now + 120;

    for (let i = 0; i < 4; i += 1) {
      st.phase += 2.4;
      const rr = 0.4 + ((st.phase * 0.19) % 1) * (r - 0.4);
      const cx = g.x + Math.cos(st.phase) * rr;
      const cy = g.y + Math.sin(st.phase) * rr;
      const o = sp(cx, 0.5 + Math.random() * 1.2, cy);
      o.vx = -Math.sin(st.phase) * 8;
      o.vz = Math.cos(st.phase) * 8;
      o.vy = 0.6;
      o.drag = 2.5;
      o.color = i % 2 ? 0xea_f2_ff : 0x8f_d0_ff;
      o.size = 0.32;
      o.life = 0.3;
      o.stretch = true;
      o.priority = "ambient";
      this.pools.spawn("bit", o);
    }
  }

  private rainAmbient(g: GroundEffect, st: ZoneAnim, now: number, r: number) {
    if (now >= st.next) {
      st.next = now + 250;

      for (let i = 0; i < 6; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(Math.random()) * r;
        const o = sp(g.x + Math.cos(a) * rr, 6, g.y + Math.sin(a) * rr);
        o.vy = -18;
        o.color = 0xff_e6_a0;
        o.size = 0.3;
        o.life = 0.35;
        o.stretch = true;
        o.priority = "ambient";
        this.pools.spawn("bit", o);
      }
    }

    if (now >= st.next2) {
      st.next2 = now + 500;
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * r * 0.8;
      this.impactRing(g.x + Math.cos(a) * rr, g.y + Math.sin(a) * rr, 0xff_e6_a0, 0.8);
    }
  }

  private meteorAmbient(g: GroundEffect, st: ZoneAnim, now: number, r: number) {
    const remain = (g.detonateAt ?? now) - now;

    if (remain > 0 && remain < 650) {
      const c = this.zonePiece(g.id, () => {
        const mesh = new THREE.Mesh(this.cometGeo, this.rockMat);
        mesh.scale.setScalar(Math.min(1.4, r * 0.28));
        mesh.castShadow = true;
        this.rockMat.setHeading(-5, -17, 2.5);

        return { obj: mesh, ownMat: null };
      });

      c.seenAt = now;
      const k = remain / 650;
      c.obj.position.set(g.x + k * 5, surfaceHeight(g.x, g.y) + k * 17, g.y - k * 2.5);
      c.obj.rotation.x += 0.055;
      c.obj.rotation.z += 0.031;
      this.rockMat.setCharge(1 - k);
      this.flameAt(c.obj.position.x, c.obj.position.y, c.obj.position.z, 1.5);
      this.flameAt(c.obj.position.x + 0.4, c.obj.position.y + 1.1, c.obj.position.z - 0.2, 1.1);
    }

    if (remain > 0 && remain < 400 && now >= st.next2) {
      st.next2 = now + 130;
      this.impactRing(g.x, g.y, 0xff_80_40, r * 0.9);
    }

    if (now < st.next) {
      return;
    }

    st.next = now + 150;

    for (let i = 0; i < 2; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * r * 0.8;
      const o = sp(g.x + Math.cos(a) * rr, 0.2, g.y + Math.sin(a) * rr);
      o.vy = 2.4;
      o.color = 0xff_5a_2c;
      o.size = 0.24;
      o.life = 0.5;
      o.priority = "ambient";
      this.pools.spawn("bit", o);
    }
  }

  private brewAmbient(g: GroundEffect, st: ZoneAnim, now: number, r: number) {
    const pool = this.zonePiece(g.id, () => {
      const mat = createBrewPoolMaterial(fxClock);
      this.brewPools.set(g.id, mat);
      const mesh = new THREE.Mesh(this.ringPlane, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 4.5;
      mesh.position.set(g.x, surfaceHeight(g.x, g.y) + 0.06, g.y);
      mesh.scale.setScalar((r * mat.quad) / 2);

      return { obj: mesh, ownMat: mat };
    });

    pool.seenAt = now;
    const brewPool = this.brewPools.get(g.id);

    if (brewPool) {
      const age = (now - st.bornAt) / 1000;
      const total = Math.max(0.5, (g.until - st.bornAt) / 1000);
      const spread = Math.min(1, age / 0.42);
      const left = (g.until - now) / 1000;
      const surge = (0.5 + 0.5 * Math.sin(age * Math.PI + st.phase)) ** 2.6;
      brewPool.sync({
        boil: surge * 0.9,
        fade: Math.min(1, Math.max(0, left / 0.5)),
        front: 1 - spread,
        grown: r * 1.25 * (1 - (1 - spread) * (1 - spread)),
        radius: r,
        spent: 1 - 0.6 * Math.min(1, age / total),
      });
    }

    if (st.born) {
      st.born = false;
      this.castDome(g.x, g.y, 0x7f_e0_8a, r * 0.6, 0.3);
      this.drips(g.x, g.y, 10, 0x5a_a8_60);
      this.bubbles(g.x, g.y, 8, 0x9f_ef_a8, r * 0.6);
    }

    if (now >= st.next) {
      st.next = now + 250;
      this.bubbles(g.x, g.y, 4, 0x7f_e0_8a, r);
    }

    if (now >= st.next2) {
      st.next2 = now + 600;
      const o = sp(g.x + (Math.random() - 0.5) * r, 0.5, g.y + (Math.random() - 0.5) * r);
      o.vy = 1.2;
      o.color = 0xb4_ec_9a;
      o.to = 0x4a_7a_3a;
      o.size = 0.9;
      o.life = 1.1;
      o.gravity = 1;
      o.drag = 1.2;
      o.priority = "ambient";
      this.pools.spawn("bit", o);
    }
  }

  private cinderfallAmbient(g: GroundEffect, st: ZoneAnim, now: number, r: number) {
    if (now < st.next) {
      return;
    }

    st.next = now + 140;

    for (let i = 0; i < 3; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * r;
      const o = sp(g.x + Math.cos(a) * rr, 0.2, g.y + Math.sin(a) * rr);
      o.vy = 2 + Math.random() * 1.4;
      o.color = i % 2 ? 0xff_80_40 : 0xff_b0_60;
      o.size = 0.28;
      o.life = 0.5;
      o.stretch = true;
      o.priority = "ambient";
      this.pools.spawn("bit", o);
    }

    for (let i = 0; i < 2; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * r;
      const o = sp(g.x + Math.cos(a) * rr, 3.6 + Math.random() * 1.2, g.y + Math.sin(a) * rr);
      o.vy = -5 - Math.random() * 2;
      o.vx = (Math.random() - 0.5) * 1.2;
      o.color = 0xff_b0_60;
      o.size = 0.24;
      o.life = 0.55;
      o.stretch = true;
      o.priority = "ambient";
      this.pools.spawn("bit", o);
    }
  }
  private zoneRunes(g: GroundEffect, now: number, r: number) {
    const ownTrap = g.effect === "trap" && g.team === this.localTeam;
    const runeColor = ownTrap ? 0x9a_ff_c0 : (RUNE_COLOR.get(g.effect) ?? 0);

    if (runeColor !== 0) {
      const piece = this.zonePiece(`rune:${g.id}`, () => {
        const mat = makeRuneMaterial(runeColor);
        const mesh = new THREE.Mesh(this.ringPlane, mat);
        mesh.rotation.x = -Math.PI / 2;

        return { obj: mesh, ownMat: mat };
      });

      piece.seenAt = now;
      piece.obj.position.set(g.x, surfaceHeight(g.x, g.y) + 0.14, g.y);
      piece.obj.scale.setScalar(r * 1.06);
      piece.obj.rotation.z = now * 0.0008;
    }
  }

  private zonePiece(
    id: string,
    make: () => { obj: THREE.Object3D; ownMat: THREE.Material | null },
  ) {
    let p = this.zonePieces.get(id);

    if (!p) {
      const m = make();
      p = { obj: m.obj, ownMat: m.ownMat, seenAt: 0 };
      this.scene.add(p.obj);
      this.zonePieces.set(id, p);
    }

    return p;
  }

  /** One ember on a unit standing in a hostile zone (silent-tick ambience). */
  zoneEmber(x: number, y: number, color: number) {
    const o = sp(
      x + (Math.random() - 0.5) * 0.5,
      0.9 + Math.random() * 0.6,
      y + (Math.random() - 0.5) * 0.5,
    );

    o.vy = 1.6;
    o.color = color;
    o.size = 0.24;
    o.life = 0.4;
    o.priority = "ambient";
    this.pools.spawn("bit", o);
  }

  /** Pass-through to the telegraph residue decals (scorch/frost/smoke stains). */
  spawnResidue(x: number, y: number, r: number, color: number, life: number) {
    this.telegraphs.spawnResidue(x, y, r, color, life);
  }

  /** Schedule `run` after `sec` seconds of real time (fx-owned delay queue). */
  delay(sec: number, run: () => void) {
    this.delayed.push({ at: this.clock + sec, run });
  }

  /** Respawn beam + converge + ring at a hero's revive point. */
  respawnBurst(x: number, y: number, color: number, isLocal: boolean) {
    this.swirls.rise(x, y, color, 4.2, 1.2, 1);
    this.poof(x, 0.5, y, 8, { size: 1.3, speed: 3.6 });
    this.implode(x, y, color, 2.5, 12, 0.3);
    this.delay(0.15, () => {
      this.shockwave(x, y, color, 2.5);
    });

    if (isLocal) {
      this.view.addTrauma(0.1);
    }
  }

  /** Landing puffs + thud for the generic hop. */
  landJuice(x: number, y: number) {
    this.footDust(x, y, 1, 0);
    this.footDust(x, y, -0.5, 0.87);
    this.footDust(x, y, -0.5, -0.87);
    this.audio.land();
  }

  /** Per-champ basic-attack whoosh (delegates to the audio timbre table). */
  attackSound(champId: string, x: number, y: number, local = false) {
    this.audio.attack(champId, x, y, local);
  }

  /** Omnidirectional energy burst (fire/magic) of solid pellets. */
  burst(
    x: number,
    y: number,
    z: number,
    n: number,
    color: number,
    speed: number,
    life: number,
    priority: ParticlePriority = "impact",
  ) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const up = Math.random() * 0.8 + 0.2;
      const spd = speed * (0.5 + Math.random());
      const o = sp(x, y, z);
      o.vx = Math.cos(a) * spd;
      o.vz = Math.sin(a) * spd;
      o.vy = up * spd * 0.6;
      o.gravity = -10;
      o.life = life * (0.7 + Math.random() * 0.6);
      o.size = 0.5 + Math.random() * 0.7;
      o.stretch = true;
      o.color = color;
      o.priority = priority;
      this.pools.spawn("bit", o);
    }
  }

  /** Directional hit sparks — a cone along (dx,dz), stretched. */
  sparks(
    x: number,
    y: number,
    z: number,
    dx: number,
    dz: number,
    n: number,
    color: number,
    priority: ParticlePriority = "impact",
  ) {
    const base = Math.atan2(dz, dx);

    for (let i = 0; i < n; i += 1) {
      const a = base + (Math.random() - 0.5) * 1.1;
      const spd = 4 + Math.random() * 6;
      const o = sp(x, y, z);
      o.vx = Math.cos(a) * spd;
      o.vz = Math.sin(a) * spd;
      o.vy = Math.random() * 3 + 0.5;
      o.gravity = -14;
      o.drag = 3;
      o.life = 0.16 + Math.random() * 0.14;
      o.size = 0.35 + Math.random() * 0.4;
      o.stretch = true;
      o.color = color;
      o.priority = priority;
      this.pools.spawn("bit", o);
    }
  }

  poof(
    x: number,
    h: number,
    z: number,
    n: number,
    opts: {
      size?: number;
      speed?: number;
      color?: number;
      to?: number;
      priority?: ParticlePriority;
    } = {},
  ) {
    const { color = CLOUD, priority = "impact", size = 1, speed = 3, to } = opts;
    const turn = Math.random() * Math.PI * 2;

    for (let i = 0; i < n; i += 1) {
      const a = turn + i * 2.4;
      const far = 0.35 + 0.65 * Math.sqrt((i + 0.5) / n);
      const o = sp(x + Math.cos(a) * 0.2, h, z + Math.sin(a) * 0.2);
      o.vx = Math.cos(a) * speed * far;
      o.vz = Math.sin(a) * speed * far;
      o.vy = (1.1 - far) * speed * 0.8 + 0.5;
      o.drag = 4.2;
      o.gravity = 1.4;
      o.life = 0.34 + Math.random() * 0.3;
      o.size = size * (1.25 - 0.6 * far) * (0.8 + Math.random() * 0.4);
      o.color = color;
      o.to = to;
      o.priority = priority;
      this.pools.spawn("puff", o);
    }
  }

  private boom(x: number, z: number, r: number, n: number, priority: ParticlePriority = "impact") {
    for (let i = 0; i < n; i += 1) {
      const a = i * 2.4 + Math.random();
      const far = Math.sqrt((i + 0.5) / n);
      const o = sp(x + Math.cos(a) * r * 0.2, 0.7, z + Math.sin(a) * r * 0.2);
      const soot = i % 3 === 0;
      o.vx = Math.cos(a) * r * 3.4 * far;
      o.vz = Math.sin(a) * r * 3.4 * far;
      o.vy = (1.25 - far) * r * 2.4 + Math.random();
      o.drag = 4;
      o.gravity = 2.5;
      o.life = 0.24 + Math.random() * 0.2 + far * 0.14;
      o.size = Math.min(1.9, r * (0.46 - 0.16 * far)) * (0.8 + Math.random() * 0.4);
      o.color = soot ? FLAME.red : FLAME.hot;
      o.bright = soot ? 1.1 : 1.45;
      o.to = soot ? FLAME.ash : FLAME.red;
      o.priority = priority;
      this.pools.spawn("puff", o);
    }

    this.poof(x, 0.4, z, Math.ceil(n / 3), { priority, size: r * 0.5, speed: r * 3.4 });
  }

  private flames(x: number, z: number, n: number, spread: number) {
    for (let i = 0; i < n; i += 1) {
      const o = sp(
        x + (Math.random() - 0.5) * spread * 2,
        0.25,
        z + (Math.random() - 0.5) * spread * 2,
      );

      o.vy = 1.8 + Math.random() * 1.4;
      o.life = 0.35 + Math.random() * 0.25;
      o.size = 0.7 + Math.random() * 0.5;
      o.color = FLAME.hot;
      o.bright = 1.45;
      o.to = FLAME.red;
      this.pools.spawn("puff", o);
    }
  }

  /** One burning ball at a world height — tails of falling and flying fire. */
  flameAt(x: number, y: number, z: number, size: number) {
    const o = sp(x, 0, z);
    o.y = y;
    o.vy = 0.5;
    o.life = 0.3 + Math.random() * 0.16;
    o.size = size * (0.8 + Math.random() * 0.4);
    o.color = FLAME.hot;
    o.bright = 1.45;
    o.to = Math.random() < 0.4 ? FLAME.ash : FLAME.red;
    o.priority = "ambient";
    this.pools.spawn("puff", o);
  }

  /** Drifting cloud balls that outlive the hit. (x,z) in sim coords. */
  smoke(x: number, z: number, n: number, priority: ParticlePriority = "impact") {
    this.poof(x, 0.6, z, n, { priority, size: 1.15, speed: 2.4 });
  }

  /** Low ground dust kicked behind the feet on a run (kx,kz = back-kick dir). */
  footDust(x: number, z: number, kx: number, kz: number) {
    const l = Math.hypot(kx, kz) || 1;

    for (let i = 0; i < 2; i += 1) {
      const o = sp(x + (Math.random() - 0.5) * 0.4, 0.14, z + (Math.random() - 0.5) * 0.4);
      o.vx = (kx / l) * 1.1 + (Math.random() - 0.5);
      o.vz = (kz / l) * 1.1 + (Math.random() - 0.5);
      o.vy = 0.5 + Math.random() * 0.6;
      o.drag = 2.5;
      o.life = 0.3 + Math.random() * 0.2;
      o.size = 0.34 + Math.random() * 0.26;
      o.color = EARTH;
      o.priority = "ambient";
      this.pools.spawn("puff", o);
    }
  }

  /** Kicked earth at ground level (landings, cleaves). */
  dust(x: number, z: number, n: number) {
    this.poof(x, 0.2, z, n + 2, { color: EARTH, size: 0.85, speed: 3.2 });
  }

  /** One pellet left behind by a projectile — called each frame. */
  trail(x: number, h: number, y: number, color: number) {
    const o = sp(x, 0, y);
    o.y = h;
    o.life = 0.22;
    o.size = 0.45;
    o.color = color;
    o.priority = "ambient";
    this.pools.spawn("bit", o);
  }

  /** Trail puff at an explicit height (coin arcs, aerial paths). */
  trailAt(x: number, h: number, y: number, color: number, size = 0.4) {
    const o = sp(x, 0, y);
    o.y = h;
    o.life = 0.25;
    o.size = size;
    o.color = color;
    o.priority = "ambient";
    this.pools.spawn("bit", o);
  }

  /** A single rising additive mote (delivery helix, ult-ready gold flecks). */
  mote(x: number, h: number, y: number, color: number, vy: number, life: number, size: number) {
    const o = sp(x, h, y);
    o.vy = vy;
    o.life = life;
    o.size = size;
    o.color = color;
    o.priority = "ambient";
    this.pools.spawn("bit", o);
  }

  /** A solid spiked flash, `h` above the ground. */
  star(x: number, h: number, z: number, radius: number, color: number, opts: StarOpts = {}) {
    this.stars.pop(x, surfaceHeight(x, z) + h, z, radius, color, opts);
  }

  /** Quick small star: muzzle pops, item uses, cast tells. */
  flash(x: number, h: number, z: number, color: number, size: number) {
    this.star(x, h, z, 0.35 + size * 0.75, color, { life: 0.14, spikes: 7 });
  }

  fountain(x: number, y: number, n: number, color: number) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const o = sp(x, 0.5, y);
      o.vx = Math.cos(a) * 1.4;
      o.vz = Math.sin(a) * 1.4;
      o.vy = 4 + Math.random() * 3;
      o.gravity = -6;
      o.life = 0.7 + Math.random() * 0.4;
      o.size = 0.5 + Math.random() * 0.5;
      o.color = color;
      this.pools.spawn("bit", o);
    }
  }

  /** A jet of stretched particles thrown forward along the aim — dashes. */
  castStreak(
    x: number,
    y: number,
    dx: number,
    dy: number,
    color: number,
    speed: number,
    n: number,
    spread = 0.25,
  ) {
    const base = Math.atan2(dy, dx);

    for (let i = 0; i < n; i += 1) {
      const a = base + (Math.random() - 0.5) * spread;
      const spd = speed * (0.7 + Math.random() * 0.6);
      const o = sp(x + Math.cos(a) * 0.6, 1.15, y + Math.sin(a) * 0.6);
      o.vx = Math.cos(a) * spd;
      o.vz = Math.sin(a) * spd;
      o.vy = (Math.random() - 0.3) * 1.4;
      o.gravity = -3;
      o.drag = 2.2;
      o.life = 0.22 + Math.random() * 0.18;
      o.size = 0.5 + Math.random() * 0.5;
      o.stretch = true;
      o.color = color;
      this.pools.spawn("bit", o);
    }
  }

  /** Particles converging inward from a ring — THE anticipation layer. */
  implode(x: number, y: number, color: number, r: number, n: number, life = 0.28) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const o = sp(x + Math.cos(a) * r, 0.6 + Math.random() * 1, y + Math.sin(a) * r);
      const v = r / life;
      o.vx = -Math.cos(a) * v;
      o.vz = -Math.sin(a) * v;
      o.life = life * (0.85 + Math.random() * 0.3);
      o.size = 0.35 + Math.random() * 0.3;
      o.stretch = true;
      o.color = color;
      this.pools.spawn("bit", o);
    }
  }

  /** A bolt out of the sky onto (x,z) — smites, storm calls, spawn strikes. */
  strikeDown(
    x: number,
    z: number,
    height: number,
    color: number,
    haloColor: number,
    opts: { life?: number; scale?: number } = {},
  ) {
    const gy = surfaceHeight(x, z);
    this.boltFrom.set(
      x + (Math.random() - 0.5) * 1.2,
      gy + height,
      z + (Math.random() - 0.5) * 1.2,
    );
    this.boltTo.set(x, gy + 0.1, z);
    this.bolts.strike(this.boltFrom, this.boltTo, { ...opts, color, haloColor });
  }

  /** Four-point glint with two pellets thrown off to its sides. */
  crossGlint(x: number, y: number, z: number, dx: number, dy: number, color: number, s = 0.9) {
    this.star(x, y, z, s * 1.15, color, { spikes: 4, turn: Math.PI / 4 + Math.random() * 0.5 });
    const l = Math.hypot(dx, dy) || 1;
    const px = -dy / l;
    const pz = dx / l;

    for (const sign of [1, -1]) {
      const o = sp(x, y, z);
      o.vx = px * 4 * sign;
      o.vz = pz * 4 * sign;
      o.drag = 4;
      o.life = 0.1;
      o.size = s;
      o.stretch = true;
      o.color = color;
      o.bright = 1.6;
      this.pools.spawn("bit", o);
    }
  }

  /** Matter chunks that arc out, land, and fade — cheap permanence. */
  debris(x: number, y: number, n: number, color: number) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 3;
      const o = sp(x, 0.7, y);
      o.vx = Math.cos(a) * spd;
      o.vz = Math.sin(a) * spd;
      o.vy = 3 + Math.random() * 3;
      o.gravity = -22;
      o.life = 0.9 + Math.random() * 0.4;
      o.size = 0.3 + Math.random() * 0.2;
      o.color = color;
      this.pools.spawn("bit", o);
    }
  }

  private iceShards(x: number, y: number, n: number) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const o = sp(x + Math.cos(a) * 0.6, 0.5, y + Math.sin(a) * 0.6);
      o.vx = Math.cos(a) * 2;
      o.vz = Math.sin(a) * 2;
      o.vy = 3;
      o.gravity = -4;
      o.life = 0.5 + Math.random() * 0.2;
      o.size = 0.35;
      o.stretch = true;
      o.color = 0x9f_e8_ff;
      this.pools.spawn("bit", o);
    }
  }

  private bubbles(x: number, y: number, n: number, color: number, r = 1.2) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * r;
      const o = sp(x + Math.cos(a) * rr, 0.25, y + Math.sin(a) * rr);
      o.vy = 1.2 + Math.random() * 0.9;
      o.life = 0.45 + Math.random() * 0.3;
      o.size = 0.2 + Math.random() * 0.15;
      o.color = color;
      this.pools.spawn("bit", o);
    }
  }

  /** Expanding shockwave ring — noise-broken shader annulus, pooled. Sits on the
   *  ground unless `lift` raises it (aerial volleys ring out at hop height). */
  shockwave(
    x: number,
    y: number,
    color: number,
    maxR: number,
    life = 0.38,
    opacity = 0.85,
    lift = 0,
  ) {
    const r = this.rings.find((e) => e.life <= 0);

    if (!r) {
      return;
    }

    r.maxLife = life;
    r.life = life;
    r.maxR = maxR;
    r.opacity = opacity;
    uniformColor(r.mat, "uColor").setHex(color);
    uniform(r.mat, "uT").value = 0;
    uniform(r.mat, "uAlpha").value = opacity;
    uniform(r.mat, "uSeed").value = Math.random() * 20;
    r.mesh.position.set(x, surfaceHeight(x, y) + 0.12 + lift, y);
    r.mesh.scale.setScalar(0.2);
    r.mesh.visible = true;
  }

  /** Quick small impact ring at a hit point (snappier than a full shockwave). */
  impactRing(x: number, y: number, color: number, maxR: number) {
    this.shockwave(x, y, color, maxR, 0.2, 0.95);
  }

  private stepRings(dt: number) {
    for (const r of this.rings) {
      if (r.life <= 0) {
        continue;
      }

      r.life -= dt;

      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }

      const t = 1 - r.life / r.maxLife;
      const cubicOut = 1 - (1 - t) ** 3;
      r.mesh.scale.setScalar(0.2 + cubicOut * r.maxR);
      uniform(r.mat, "uT").value = t;
    }
  }

  private coneGeo(half: number) {
    const key = Math.round(half * 100);
    let geo = this.coneGeoCache.get(key);

    if (!geo) {
      geo = new THREE.CircleGeometry(1, 28, -half, half * 2);
      this.coneGeoCache.set(key, geo);
    }

    return geo;
  }

  private rimGeo(half: number) {
    const key = Math.round(half * 100);
    let geo = this.rimGeoCache.get(key);

    if (!geo) {
      geo = new THREE.RingGeometry(0.955, 1, 24, 1, -half, half * 2);
      this.rimGeoCache.set(key, geo);
    }

    return geo;
  }

  private acquireCone() {
    return this.cones.find((e) => e.life <= 0) ?? null;
  }

  /** A flat filled sector fanning out along the aim — cone attacks. NORMAL blend. */
  castCone(
    x: number,
    y: number,
    dx: number,
    dy: number,
    color: number,
    reach: number,
    half: number,
  ) {
    const c = this.acquireCone();

    if (!c) {
      return;
    }

    c.mesh.geometry = this.coneGeo(half);
    c.mat.blending = THREE.NormalBlending;
    c.mat.color.setHex(color);
    c.maxLife = 0.26;
    c.life = 0.26;
    c.opacity = 0.85;
    c.grow = reach * 1.12;
    c.s0 = reach * 0.5;
    c.pivot.position.set(x, surfaceHeight(x, y) + 0.14, y);
    c.pivot.rotation.set(0, Math.atan2(-dy, dx), 0);
    c.pivot.rotateX(-Math.PI / 2);
    c.pivot.scale.setScalar(c.s0);
    c.pivot.visible = true;
  }

  /** A bright additive rim marking the exact reach edge of a cleave sector. */
  sectorRim(
    x: number,
    y: number,
    dx: number,
    dy: number,
    color: number,
    reach: number,
    half: number,
  ) {
    const c = this.acquireCone();

    if (!c) {
      return;
    }

    c.mesh.geometry = this.rimGeo(half);
    c.mat.blending = THREE.AdditiveBlending;
    c.mat.color.setHex(color).multiplyScalar(1.6);
    c.maxLife = 0.22;
    c.life = 0.22;
    c.opacity = 0.9;
    c.grow = reach;
    c.s0 = reach;
    c.pivot.position.set(x, surfaceHeight(x, y) + 0.15, y);
    c.pivot.rotation.set(0, Math.atan2(-dy, dx), 0);
    c.pivot.rotateX(-Math.PI / 2);
    c.pivot.scale.setScalar(reach);
    c.pivot.visible = true;
  }

  private stepCones(dt: number) {
    for (const c of this.cones) {
      if (c.life <= 0) {
        continue;
      }

      c.life -= dt;

      if (c.life <= 0) {
        c.pivot.visible = false;
        continue;
      }

      const t = c.life / c.maxLife;
      c.pivot.scale.setScalar(c.s0 + (c.grow - c.s0) * (1 - t));
      c.mat.opacity = c.opacity * t;
    }
  }

  /** Anime crescent slash: a pointed arc that sweeps open along `facing` (sim
   *  angle), holds a hot edge, and erodes. `reach` = arc radius; `tilt` lifts
   *  the arc plane off the ground toward the camera (0 = flat ring, ~0.5 =
   *  reads best from the chase cam); `dir` mirrors the sweep for off-hand cuts. */
  slashArc(
    x: number,
    y: number,
    facing: number,
    reach: number,
    color: number,
    opts: {
      tilt?: number;
      span?: number;
      life?: number;
      height?: number;
      dir?: 1 | -1;
    } = {},
  ) {
    const s = this.slashes.find((e) => e.life <= 0);

    if (!s) {
      return;
    }

    const { tilt = 0.5, span = 1.05, life = 0.26, height = 1.15, dir = 1 } = opts;
    s.maxLife = life;
    s.life = life;
    uniformColor(s.mat, "uColor").setHex(color);
    uniform(s.mat, "uT").value = 0;
    uniform(s.mat, "uSpan").value = span;
    uniform(s.mat, "uSeed").value = Math.random() * 20;
    uniform(s.mat, "uDir").value = dir;
    s.pivot.position.set(x, surfaceHeight(x, y) + height, y);
    s.pivot.rotation.set(0, -facing, 0);
    s.mesh.rotation.set(-Math.PI / 2 + tilt, 0, 0);
    s.pivot.scale.setScalar(reach);
    s.pivot.visible = true;
  }

  private stepSlashes(dt: number) {
    for (const s of this.slashes) {
      if (s.life <= 0) {
        continue;
      }

      s.life -= dt;

      if (s.life <= 0) {
        s.pivot.visible = false;
        continue;
      }

      uniform(s.mat, "uT").value = 1 - s.life / s.maxLife;
    }
  }

  /** Fissure decal: radial star (`len` = radius, `wid` omitted/equal) or a
   *  directional gash (`wid` ≠ len) along sim angle `ang`. Hot seams cool over
   *  `life` seconds; `pulse` keeps them re-heating (bleed wounds). */
  crack(
    x: number,
    y: number,
    ang: number,
    len: number,
    wid: number,
    color: number,
    life = 2.2,
    pulse = 0,
  ) {
    const c = this.cracks.find((e) => e.life <= 0);

    if (!c) {
      return;
    }

    c.maxLife = life;
    c.life = life;
    c.mat.arm(color, pulse);
    c.mesh.position.set(x, surfaceHeight(x, y) + 0.17, y);
    c.mesh.rotation.z = -ang;
    c.mesh.scale.set(len, wid, 1);
    c.mesh.visible = true;
  }

  private stepCracks(dt: number) {
    for (const c of this.cracks) {
      if (c.life <= 0) {
        continue;
      }

      c.life -= dt;

      if (c.life <= 0) {
        c.mesh.visible = false;
        continue;
      }

      const elapsed = c.maxLife - c.life;
      c.mat.step(elapsed / c.maxLife, Math.min(1.15, elapsed / 0.13));
    }
  }

  /** Two tinted balls left where a dash passed. */
  ghost(x: number, y: number, color: number) {
    for (const [h, size] of [
      [1.15, 1],
      [0.45, 0.75],
    ] as const) {
      const o = sp(x, h, y);
      o.life = 0.3;
      o.size = size;
      o.color = color;
      this.pools.spawn("puff", o);
    }
  }

  /** Falling droplets of poison or brew. */
  drips(x: number, y: number, n: number, color: number) {
    for (let i = 0; i < n; i += 1) {
      const o = sp(
        x + (Math.random() - 0.5) * 0.8,
        1 + Math.random() * 0.4,
        y + (Math.random() - 0.5) * 0.8,
      );

      o.vx = (Math.random() - 0.5) * 1.2;
      o.vz = (Math.random() - 0.5) * 1.2;
      o.vy = 0.5;
      o.gravity = -16;
      o.life = 0.45 + Math.random() * 0.2;
      o.size = 0.2 + Math.random() * 0.12;
      o.color = color;
      this.pools.spawn("bit", o);
    }
  }

  /** A bubble that pops around the caster — shields and buffs. */
  castDome(x: number, y: number, color: number, r: number, life = 0.4) {
    const d = this.domes.find((e) => e.life <= 0);

    if (d) {
      d.maxLife = life;
      d.life = life;
      d.r = r;
      d.mat.paint(color);
      d.mat.fade(1);
      d.mesh.position.set(x, surfaceHeight(x, y) + 0.1, y);
      d.mesh.scale.setScalar(r);
      d.mesh.visible = true;
    }

    this.shockwave(x, y, color, r, life * 0.7, 0.7);
  }

  private stepDomes(dt: number) {
    for (const d of this.domes) {
      if (d.life <= 0) {
        continue;
      }

      d.life -= dt;

      if (d.life <= 0) {
        d.mesh.visible = false;
        continue;
      }

      const t = d.life / d.maxLife;
      d.mesh.scale.setScalar(d.r * (1 + (1 - t) * 0.08));
      d.mat.fade(Math.min(1, t * 2.2));
    }
  }

  private healNumber(e: FxOf<"heal">) {
    if (e.amount >= SMALL_HEAL && (e.x - this.lx) ** 2 + (e.y - this.ly) ** 2 < 1.44) {
      this.numbers.add(e.amount, e.x, e.y, "heal", this.nowMs, this.localId);
    }
  }

  private hitNumber(e: FxOf<"hit">, heavy: boolean) {
    if (e.by !== "" && e.by === this.localId) {
      this.numbers.bumpCombo(this.nowMs);
      this.numbers.add(e.amount, e.x, e.y, heavy ? "crit" : "mine", this.nowMs, e.to);
    } else if (e.to === this.localId) {
      this.numbers.add(e.amount, e.x, e.y, "incoming", this.nowMs, e.to);
    }
  }

  /** Drop every floating number and reset the combo. For a hard cut in the
   *  view (trailer scene changes); gameplay never needs it. */
  clearNumbers() {
    this.numbers.clear();
  }

  /** An accepted rematch owns a fresh presentation clock, while the loaded
   * materials, fixed pools and audio context remain reusable. */
  resetMatch() {
    this.delayed.length = 0;
    this.localHits.length = 0;
    this.toasts.length = 0;
    this.feed.length = 0;
    this.zoneAnim.clear();
    this.zoneSweepAt = 0;
    this.nowMs = 0;
    this.clock = 0;
    this.slowMo = 0;
    this.hardFreeze = 0;
    this.hitsThisFrame = 0;
    this.bestStreak = 0;
    this.heavyThisFrame = false;
    this.lastDeath = null;
    this.numbers.clear();
    this.pools.clear();
    this.chunks.clear();
    this.spikes.clear();
    this.bolts.clear();
    this.pillars.clear();
    this.voids.clear();
    this.ribbons.clear();
    this.stars.clear();
    this.stuck.clear();
    this.swirls.clear();
    this.telegraphs.clear();

    for (const effect of [...this.rings, ...this.domes, ...this.cracks]) {
      effect.life = 0;
      effect.mesh.visible = false;
    }

    for (const effect of [...this.cones, ...this.slashes]) {
      effect.life = 0;
      effect.pivot.visible = false;
    }

    for (const piece of this.zonePieces.values()) {
      this.scene.remove(piece.obj);
      piece.ownMat?.dispose();
    }

    this.zonePieces.clear();
    this.brewPools.clear();
    this.view.resetImpulses();
  }

  dispose() {
    this.pendingWarm = null;
    this.delayed.length = 0;
    this.feed.length = 0;
    this.toasts.length = 0;
    this.localHits.length = 0;
    this.zoneAnim.clear();
    this.numbers.dispose();
    this.pools.dispose();
    this.chunks.dispose();
    this.telegraphs.dispose();

    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mat.dispose();
    }

    for (const c of this.cones) {
      this.scene.remove(c.pivot);
      c.mat.dispose();
    }

    for (const d of this.domes) {
      this.scene.remove(d.mesh);
      d.mesh.geometry.dispose();
      d.mat.dispose();
    }

    for (const s of this.slashes) {
      this.scene.remove(s.pivot);
      s.mat.dispose();
    }

    for (const c of this.cracks) {
      this.scene.remove(c.mesh);
      c.mat.dispose();
    }

    this.spikes.dispose();
    this.bolts.dispose();
    this.pillars.dispose();
    this.voids.dispose();
    this.ribbons.dispose();
    this.stars.dispose();
    this.stuck.dispose();
    this.swirls.dispose();

    for (const [, p] of this.zonePieces) {
      this.scene.remove(p.obj);
      p.ownMat?.dispose();
    }

    this.zonePieces.clear();
    this.brewPools.clear();

    for (const { mesh, ownMat } of this.warmParked) {
      this.scene.remove(mesh);

      if (ownMat && mesh.material instanceof THREE.Material) {
        mesh.material.dispose();
      }
    }

    this.warmParked.length = 0;

    for (const g of this.coneGeoCache.values()) {
      g.dispose();
    }

    for (const g of this.rimGeoCache.values()) {
      g.dispose();
    }

    this.ringPlane.dispose();
    this.vortexGeo.dispose();
    this.cometGeo.dispose();
    this.rockMat.dispose();
  }
}
