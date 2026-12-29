import * as THREE from "three";
import { bladeWay, leanFrom, openWay, openWays, showWays, waysFrom } from "./blade-way.ts";
import type { Ways } from "./blade-way.ts";
import { HOP_HEIGHT } from "../data/config.ts";
import { surfaceHeight } from "../data/terrain.ts";
import { GOLEM_SLAM } from "../sim/combat.ts";
import type { FxEvent, GroundEffect, World } from "../sim/types.ts";
import { Audio } from "./audio.ts";
import { ARROW_FALL, StuckArrows } from "./fx-arrow.ts";
import { ChunkPool } from "./fx-chunks.ts";
import { DamageNumbers } from "./damage-numbers.ts";
import type { ScreenBox } from "./hud-readability.ts";
import {
  makeBubbleMaterial,
  makeCrackMaterial,
  makeRingMaterial,
  makeSlashMaterial,
  makeWhirlMaterial,
  fxClock,
  tickFxShaders,
} from "./fx-shaders.ts";
import type { BubbleMaterial, CrackMaterial } from "./fx-shaders.ts";
import { createRockGeometry } from "./fx-geometry.ts";
import { createBurningRockMaterial } from "./fx-rock.ts";
import { StarPool } from "./fx-star.ts";
import { join, paint, place } from "./forest/shapes.ts";
import { swellTo } from "./fx-ease.ts";
import { createToonMaterial } from "./fx-toon.ts";
import type { StarOpts } from "./fx-star.ts";
import { SwirlPool } from "./fx-swirl.ts";
import { SpikePool } from "./fx-spikes.ts";
import type { SpikeKind } from "./fx-spikes.ts";
import { GlowPool } from "./fx-glow.ts";
import type { FlashOpts } from "./fx-glow.ts";
import { PillarPool } from "./fx-pillar.ts";
import { TailPool } from "./fx-tail.ts";
import { createBrewPoolMaterial } from "./fx-pool.ts";
import { ARM_MS, THROWN_MS } from "../data/clip-timing.ts";
import { coat, drapedDisc, groundCoat, press } from "./ground-drape.ts";
import type { BrewPoolMaterial } from "./fx-pool.ts";
import { ParticlePools } from "./fx-particles.ts";
import { HUSH } from "./forest/clay.ts";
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
  ["ember", 0xff_8a_2c],
  ["fireball", 0xff_7a_2c],
  ["hexbolt", 0x7f_e0_8a],
]);

const CLOUD = 0xe2_d2_b4;
const CROWDED_AIR = 110;
const WAKE_STEP = 1.25;
const WAKE_WIDE = 0.74;

const WAKES = new Map<
  string,
  { color: number; crack: number; dust: number; h: number; kind: SpikeKind; w: number }
>([
  [
    "blackknight",
    { color: 0xff_ff_ff, crack: 0xff_c8_3a, dust: CLOUD, h: 0.95, kind: "slab", w: 1.15 },
  ],
  ["knight", { color: 0xff_ff_ff, crack: 0x6a_c0_ff, dust: CLOUD, h: 0.8, kind: "slab", w: 1 }],
  [
    "rogue",
    { color: 0xf0_24_54, crack: 0xff_30_60, dust: 0xff_9a_b0, h: 1.2, kind: "crystal", w: 0.5 },
  ],
  [
    "witch",
    { color: 0xff_ff_ff, crack: 0x9f_ef_a8, dust: 0xd4_9a_f8, h: 0.7, kind: "cap", w: 0.7 },
  ],
]);

const MUZZLE_COLOR = new Map<string, number>([
  ["bolt", 0xc0_70_ff],
  ["ember", 0xff_8a_2c],
]);

const EXPLOSION_COLOR = new Map<string, number>([
  ["hexbolt", 0xb4_f0_3c],
  ["hexring", 0xc8_7a_f4],
  ["keg", 0xff_b0_50],
  ["meteor", 0xff_5a_2c],
  ["nova", 0x7f_d4_ff],
  ["smite", 0xff_d7_6a],
  ["trap", 0xff_b8_4a],
  ["vines", 0x8c_dc_4c],
]);

const STONE_LOOK = { bits: [0xc8_c2_b2, 0x8a_84_7a, 0xe6_e0_d0], puff: 0xf0_ea_dc } as const;

const COVER_LOOK = new Map<string, { bits: readonly number[]; puff: number }>([
  ["cloth", { bits: [0xf2_e6_cc, 0xd0_c0_a0, 0xff_f6_e2], puff: 0xf6_ea_d2 }],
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
const DOME_POOL = 4;
const SLASH_POOL = 18;
const CORE_BALLS = 3;

const SWIPE_FLAT = { dir: -1, span: 1.3, tilt: 0.22 } as const;

const SWIPES = [
  ["1H_Attack_Chop", { dir: -1, pitch: 0.28, span: 0.78, tilt: 1.3, wide: 0.42 }],
  ["Chop", { dir: -1, span: 1.15, tilt: 0.6 }],
  ["Diagonal", { dir: -1, span: 1.25, tilt: 0.42 }],
  ["Stab", { dir: -1, span: 0.4, tilt: 0.5 }],
  ["Punch", { dir: -1, span: 0.5, tilt: 0.4 }],
] as const;

const METEOR_TAIL = [
  [0.7, 2.1],
  [1.3, 1.75],
  [1.9, 1.4],
  [2.5, 1.05],
] as const;

const EARTH = 0xd8_bc_8c;

const HUSH_FOR = 1.8;
const HUSH_REACH = 11;
const HUSH_IN = 6;
const HUSH_OUT = 1.1;

const COVER_STOPS = new Set(["bolt", "ember", "fireball", "hexbolt", "keg"]);
const WALL_LOOK = 2.4;
const WALL_ROOM = 0.7;
const WALL_DIM = 0.22;

const EXPLOSION_GLOW = new Map<string, readonly [power: number, life: number]>([
  ["meteor", [160, 1]],
  ["keg", [130, 0.7]],
  ["smite", [90, 0.6]],
  ["fireball", [100, 0.5]],
  ["nova", [90, 0.7]],
  ["hexring", [80, 0.6]],
]);

const FLAME = { ash: 0x6a_50_4a, hot: 0xff_c2_4a, red: 0xf0_4a_24 } as const;

const BITS_KEPT = 0.6;
const CRACK_POOL = 6;
const NEWBORN = 0.05;
const CRACK_OPENS = 0.1;
const DOME_SWELLS = 0.16;
const WHIRL_OPENS = 240;
const WHIRL_LOOKS = 0.15;
const LENS_ROOM = 5;
const SLASH_CUT = 0.34;

interface Ring {
  ways: number[];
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
  ownGeo?: THREE.BufferGeometry;
  seenAt: number;
  show?: (amount: number) => void;
  leave?: (gone: number) => void;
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
  scratch.burns = false;
  scratch.bright = 1;
  scratch.to = undefined;
  scratch.via = undefined;
  scratch.priority = "impact";

  return scratch;
};

const throwAt = (age: number, leaves: number, lands: number) =>
  Math.min(1, (age - leaves) / (lands - leaves));

const RAMP_RISE = 1.4;
const RUPTURE_LONG = 6.2;
const STREAK_FLIES = 0.26;
const IN_THE_AIR = 0.45;

const BEHIND_THEM = -1.1;

const tossHeight = (t: number) => 1.5 + Math.sin(t * Math.PI) * 1.4 - t * 1.4;

const jawGeometry = () =>
  join([
    paint(new THREE.TorusGeometry(0.8, 0.09, 8, 26).rotateX(Math.PI / 2), 0x5e_66_78, 0x9a_a6_ba),
    paint(new THREE.CylinderGeometry(0.26, 0.32, 0.12, 14), 0x8a_54_2c, 0xd8_96_52),
    ...Array.from({ length: 10 }, (_, k) => {
      const a = (k / 10) * Math.PI * 2;

      return paint(
        place(
          new THREE.ConeGeometry(0.11, 0.34, 6),
          [Math.cos(a) * 0.72, 0.18, Math.sin(a) * 0.72],
          [Math.sin(a) * 0.3, 0, -Math.cos(a) * -0.3],
        ),
        0xa8_b2_c4,
        0xff_ff_ff,
      );
    }),
  ]);

const FIRE_LEADS_MS = 90;

const CLEAVE_RISES = 0.52;

const CLEAVE_BANDS = [
  { color: 0xdb_e8_ff, far: 0.6, wide: 0.46 },
  { color: 0x5c_a8_ff, far: 0.92, wide: 0.42 },
  { color: 0x2a_6c_f0, far: 1.26, wide: 0.4 },
] as const;

const BREW_LANDS_MS = 270;
const BREW_SPREADS_MS = 170;
const TRAP_LANDS_MS = 190;
const STAR_GAP_MS = 220;
const PUFF_MORE = 0.95;
const SMALL_HEAL = 15;

const GOLEM_CLOUDS: [number, number, number][] = [
  [0.9, 2.4, 2.6],
  [2.2, 2.8, 2],
  [3.6, 2.6, 1.8],
];

const GOLEM_SIDES = 5;
const SLAMS = new Set(["knight:Q", "blackknight:Q", "blackknight:R"]);
const GOLEM_SKIN = 1.3;

export class Fx {
  readonly pools: ParticlePools;
  readonly telegraphs: Telegraphs;
  readonly chunks: ChunkPool;
  readonly spikes: SpikePool;
  readonly pillars: PillarPool;
  private readonly glows: GlowPool;
  private wall: { floor: number; ways: Ways; x: number; y: number } | null = null;
  readonly tails: TailPool;
  readonly stars: StarPool;
  private readonly stuck: StuckArrows;
  private readonly swirls: SwirlPool;
  private readonly rings: Ring[] = [];
  private readonly domes: Dome[] = [];
  private readonly slashes: Slash[] = [];
  private readonly starAt = new Map<string, number>();
  private readonly cracks: Crack[] = [];
  private readonly ringPlane = new THREE.PlaneGeometry(2, 2);
  private readonly zonePieces = new Map<string, ZonePiece>();
  private readonly brewPools = new Map<string, BrewPoolMaterial>();
  private readonly jawGeo = jawGeometry();
  private readonly jawMat = createToonMaterial({ rim: 0.3, shade: 0.55, step: 0.6 });
  private readonly cometGeo = createRockGeometry({
    craterDepth: 0.16,
    craterSize: 0.62,
    craters: 6,
    cuts: 0,
    detail: 6,
    lumpiness: 0.2,
    roughness: 0,
    seed: 4,
    smooth: true,
  });
  private readonly rockMat = createBurningRockMaterial(fxClock);
  private pendingWarm: { renderer: THREE.WebGLRenderer; camera: THREE.Camera } | null = null;
  private readonly warmParked: { mesh: THREE.Mesh; ownMat: boolean }[] = [];
  private delayed: Delayed[] = [];
  private clock = 0;
  private nowMs = 0;
  private readonly numbers: DamageNumbers;
  readonly audio = new Audio();
  private readonly castLines = new Map<string, { dx: number; dy: number; x: number; y: number }>();
  private readonly zoneAnim = new Map<string, ZoneAnim>();
  private zoneSweepAt = 0;
  readonly feed: {
    killerName: string;
    victimName: string;
    leader?: boolean;
    killer: string;
    victim: string;
  }[] = [];
  private afterMs = 0;

  /** The match clock. It runs on once the match is over, so that whatever was
   *  live at the last kill still plays out instead of hanging in the air. */
  zoneClock(w: World) {
    return w.now + this.afterMs;
  }

  private sweepZonePieces(now: number) {
    for (const [id, p] of this.zonePieces) {
      const gone = (now - p.seenAt) / 250;

      if (gone > 0) {
        p.leave?.(gone);
      }

      if (gone > 1) {
        this.scene.remove(p.obj);
        p.ownMat?.dispose();
        p.ownGeo?.dispose();
        this.zonePieces.delete(id);
        this.brewPools.delete(id);
      }
    }
  }

  /** Lay the damage numbers out. Call once the camera has moved and the name plates
   *  are placed, so nothing on the screen trails the bodies by a frame. */
  drawNumbers() {
    this.numbers.update(this.numberStep.dt, this.numberStep.real);
    this.numberStep = { dt: 0, real: 0 };
  }

  /** Does a solid shaft of light stand on sim (x, y), or between it and the lens? */
  shaftHides(x: number, y: number, eye: THREE.Vector3) {
    return this.pillars.hides(x, y, eye);
  }

  private numberStep = { dt: 0, real: 0 };

  /** Boxes on the screen that numbers must keep off: name plates, status words. */
  keepNumbersOff(boxes: readonly ScreenBox[]) {
    this.numbers.avoid = boxes;
  }

  readonly toasts: { text: string; kind: string }[] = [];
  localId = "";
  localOwnerId = "";
  /** Set when the local player dies — the death screen reads the killer. */
  lastDeath: { killerName: string; at: number } | null = null;
  /** Drained by the reticle: one entry per landed local hit. */
  readonly localHits: { crit: boolean }[] = [];
  /** Best kill streak this match (end-card stat). */
  bestStreak = 0;
  private fighting = 0;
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
    this.jawMat.vertexColors = true;
    this.pools = new ParticlePools(scene);
    this.telegraphs = new Telegraphs(scene);
    this.chunks = new ChunkPool(scene);
    this.spikes = new SpikePool(scene);
    this.pillars = new PillarPool(scene);
    this.glows = new GlowPool(scene, window.matchMedia("(pointer:coarse)").matches);
    this.tails = new TailPool(scene);
    this.stars = new StarPool(scene);
    this.stuck = new StuckArrows(scene);
    this.swirls = new SwirlPool(scene);

    for (let i = 0; i < RING_POOL; i += 1) {
      const ways = openWays();
      const mat = makeRingMaterial(ways);
      const mesh = new THREE.Mesh(this.ringPlane, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({ life: 0, mat, maxLife: 1, maxR: 1, mesh, opacity: 1, ways });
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
      const mesh = new THREE.Mesh(drapedDisc(), mat);
      mesh.frustumCulled = false;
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
    this.afterMs = w.phase === "ended" ? this.afterMs + dt * 1000 : 0;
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
      if (e.t === "tick") {
        this.tickNumber(e);
      } else {
        this.handle(e, w);
      }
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

    if (w.phase === "ended") {
      this.fighting = 0;
      HUSH.value = 0;
    }

    this.hush(dt);
    const vdt = dt * this.scaleNow();
    this.numberStep = { dt: vdt, real: dt };
    tickFxShaders(vdt);
    this.pools.update(vdt, dt);
    this.chunks.update(vdt);
    this.spikes.update(vdt, dt);
    this.pillars.update(vdt, dt, this.view.camera.position);
    this.glows.update(vdt, dt);
    this.tails.update(dt);
    this.stepRings(vdt, dt);
    this.stepDomes(vdt, dt);
    this.stepSlashes(vdt, dt);
    this.stepCracks(vdt, dt);
    this.stars.update(vdt, dt);
    this.stuck.update(vdt);
    this.swirls.update(vdt);
    this.telegraphs.update(this.zoneClock(w));

    this.sweepZonePieces(this.zoneClock(w));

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

  private hush(dt: number) {
    this.fighting = Math.max(0, this.fighting - dt);
    const to = this.fighting > 0 ? 1 : 0;
    HUSH.value += (to - HUSH.value) * Math.min(1, dt * (to > HUSH.value ? HUSH_IN : HUSH_OUT));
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
        this.wake(e);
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
        this.healFx(e);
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
        this.fountain(e.x, e.y, 14, 0xff_c8_2c);
        this.star(e.x, 1.4, e.y, 1.8, 0xff_c8_2c, { life: 0.22, pull: 0, spikes: 8 });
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

  /** The line a hero last cast along. */
  castHeading(unitId: string) {
    return this.castLines.get(unitId);
  }

  private castFx(e: FxOf<"cast">) {
    if (e.unitId !== undefined) {
      this.castLines.set(e.unitId, { dx: e.dx, dy: e.dy, x: e.x, y: e.y });
    }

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

    if (mine || onMe || this.within(e.x, e.y, HUSH_REACH)) {
      this.fighting = HUSH_FOR;
    }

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

    this.sparks(e.x, 1.1, e.y, e.dx, e.dy, heavy ? 16 : 9, color, priority);

    if (!heavy && this.nowMs - (this.starAt.get(e.to) ?? -STAR_GAP_MS) < STAR_GAP_MS) {
      return;
    }

    this.starAt.set(e.to, this.nowMs);
    this.star(e.x + e.dx * 0.5, 1.75, e.y + e.dy * 0.5, heavy ? 2.1 : 1.35, color, {
      life: heavy ? 0.2 : 0.13,
      spikes: heavy ? 11 : 8,
    });
    this.poof(e.x + e.dx * 0.6, 0.9, e.y + e.dy * 0.6, heavy ? 7 : 3, {
      size: heavy ? 1.3 : 0.85,
      speed: heavy ? 4.4 : 2.8,
    });

    if (heavy) {
      this.glows.flash(e.x, e.y, 0xff_dc_90, 34, { height: 1.8, life: 0.2 });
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
    this.star(e.x - e.dx * 0.15, h, e.y - e.dy * 0.15, arrow ? 1.5 : 1.8, color, {
      life: 0.15,
      spikes: 8,
    });

    for (let i = 0; i < (near ? 18 : 7); i += 1) {
      const side = (Math.random() - 0.5) * 7;
      const back = 1.5 + Math.random() * 3.5;
      const o = sp(e.x - e.dx * 0.1, h + (Math.random() - 0.5) * 0.3, e.y - e.dy * 0.1);
      o.vx = -e.dx * back - e.dy * side;
      o.vz = -e.dy * back + e.dx * side;
      o.vy = 1.5 + Math.random() * 3.5;
      o.gravity = -13;
      o.drag = 1.2;
      o.life = 0.4 + Math.random() * 0.25;
      o.size = 0.6 + Math.random() * 0.75;
      o.color = bits[i % bits.length] ?? color;
      this.pools.spawn("bit", o);
    }

    this.poof(e.x - e.dx * 0.25, h - 0.2, e.y - e.dy * 0.25, near ? 7 : 3, {
      color: puff,
      size: 1.35,
      speed: 3.6,
    });

    if (near) {
      this.chunks.burst(e.x - e.dx * 0.3, e.y - e.dy * 0.3, 5, bits[0] ?? color, 5);
    }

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
    const c = MUZZLE_COLOR.get(e.kind) ?? 0xff_e6_a0;
    const dx = Math.cos(e.ang);
    const dy = Math.sin(e.ang);
    const magic = e.kind !== "arrow";
    const side = magic ? 0.75 : 0.3;
    const out = magic ? 0.5 : 0.9;
    const mx = e.x + dx * out - dy * side;
    const my = e.y + dy * out + dx * side;
    const h = magic ? 2 : 1.25;
    this.star(mx, h, my, magic ? 0.95 : 0.8, c, { life: 0.12, pull: 0, spikes: 7 });
    this.sparks(mx, h, my, dx, dy, 7, c);
  }

  private explosionFx(e: FxOf<"explosion">) {
    if (!COVER_STOPS.has(e.kind)) {
      this.burstFx(e);

      return;
    }

    const lean = leanFrom(waysFrom(e.x, e.y, WALL_LOOK), WALL_LOOK, WALL_ROOM);

    if (!lean) {
      this.burstFx(e);

      return;
    }

    const x = e.x + lean.x;
    const y = e.y + lean.y;
    const ways = waysFrom(x, y, WALL_LOOK);
    this.wall = { floor: surfaceHeight(x, y), ways, x, y };
    this.burstFx({ ...e, x, y });
    this.wall = null;
  }

  private hold(o: SpawnOptions) {
    const { wall } = this;

    if (!wall) {
      return;
    }

    const { vx = 0, vy = 0, vz = 0 } = o;
    const speed = Math.hypot(vx, vz);
    const drift = o.drag !== undefined && o.drag > 0 ? speed / o.drag : speed * o.life;
    const room = Math.max(0, wall.ways(Math.atan2(vz, vx)) - o.size * 0.35);
    const share = drift > room ? room / drift : 1;
    o.vx = vx * share;
    o.vz = vz * share;
    o.vy = vy * 0.6;
    o.y += wall.floor - surfaceHeight(o.x, o.z);
    o.x = wall.x + (o.x - wall.x) * share;
    o.z = wall.y + (o.z - wall.y) * share;
  }

  private lamp(x: number, y: number, color: number, power: number, opts: FlashOpts) {
    const { height = 2.2 } = opts;
    const shut = this.wall !== null;

    this.glows.flash(x, y, color, shut ? power * WALL_DIM : power, {
      ...opts,
      height: shut ? Math.min(0.7, height) : height,
    });
  }

  private burstFx(e: FxOf<"explosion">) {
    if (this.within(e.x, e.y, HUSH_REACH)) {
      this.fighting = HUSH_FOR;
    }

    if (e.kind === "bolt") {
      this.star(e.x, 1.1, e.y, 1.3, 0xb0_70_ff, { life: 0.16, spikes: 8 });
      this.poof(e.x, 1, e.y, 5, { color: 0xc8_96_ff, size: 0.95, speed: 3, to: 0x6a_34_b0 });
      this.impactRing(e.x, e.y, 0xb0_70_ff, e.radius * 0.8);
      this.bubbles(e.x, e.y, 5, 0xb4_f0_5c, 0.6);
      this.lamp(e.x, e.y, 0xb0_60_ff, 26, { height: 1.4, life: 0.25 });

      return;
    }

    if (e.kind === "ember") {
      this.star(e.x, 1.1, e.y, 1.45, 0xff_7a_1c, { life: 0.18, spikes: 5 });
      this.boom(e.x, e.y, 0.62, 4);
      this.blaze(e.x, e.y, 0.35, 2, 0.85, 220);
      this.lamp(e.x, e.y, 0xff_66_20, 28, { height: 1.4, life: 0.3 });

      return;
    }

    const color = EXPLOSION_COLOR.get(e.kind) ?? 0xff_a0_30;
    const big = e.kind === "meteor";
    const [power, life] = EXPLOSION_GLOW.get(e.kind) ?? [60, 0.4];
    this.lamp(e.x, e.y, e.kind === "smite" ? 0xff_a8_60 : color, power, {
      height: 4,
      life,
    });
    this.star(e.x, 1, e.y, Math.max(2.6, e.radius * 1.2), color, {
      life: big ? 0.3 : 0.22,
      pull: BEHIND_THEM,
      spikes: 13,
    });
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
        this.spikes.erupt(e.x, e.y, e.radius * 0.74, 12, 0x5c_c0_ff, {
          exitMs: 180,
          h: 2.1,
          holdMs: 1050,
          tiltOut: 0.36,
          w: 0.95,
        });
        this.wave(e.x, e.y, e.radius, 14, 0xe6_f7_ff, 0x9a_d4_f4);
        this.fountain(e.x, e.y, 10, 0xb4_ea_ff);
        this.telegraphs.spawnResidue(e.x, e.y, e.radius * 0.95, 0xd4_f2_ff, 1.6);
        const nx = e.x;
        const ny = e.y;
        this.delay(1.2, () => {
          this.chunks.burst(nx, ny, 14, 0x8a_d4_ff, 6);
          this.poof(nx, 0.5, ny, 8, { color: 0xe6_f7_ff, size: 1.3, speed: 4 });
        });
        break;
      }

      case "hexring": {
        this.wave(e.x, e.y, e.radius, 16, 0xdc_a0_ff, 0x90_4c_d8);
        this.poof(e.x, 0.8, e.y, 9, { color: 0xc0_74_f4, size: 2.4, speed: 4.4, to: 0x7a_38_c0 });
        this.fountain(e.x, e.y, 12, 0x9f_ef_6a);
        this.spikes.scatter(e.x, e.y, e.radius * 0.8, 9, 0xff_ff_ff, {
          exitMs: 300,
          h: 1.15,
          holdMs: 1300,
          jitter: 0.8,
          kind: "cap",
          riseMs: 170,
          tiltOut: 0.12,
          w: 1.05,
        });
        const hx = e.x;
        const hy = e.y;
        const hr = e.radius;

        for (const t of [0.3, 0.65, 1]) {
          this.delay(t, () => {
            this.bubbles(hx, hy, 7, 0x9f_ef_6a, hr * 0.8);
          });
        }

        break;
      }

      case "vines": {
        this.spikes.ring(e.x, e.y, e.radius * 0.72, 9, 0x6c_c8_3c, {
          exitMs: 300,
          h: 2.3,
          holdMs: 1000,
          kind: "vine",
          riseMs: 90,
          tiltOut: -0.25,
          w: 1.5,
        });
        this.spikes.scatter(e.x, e.y, e.radius * 0.45, 4, 0x8c_dc_4c, {
          exitMs: 300,
          h: 1.6,
          holdMs: 900,
          kind: "vine",
          riseMs: 120,
          w: 1.1,
        });
        this.crack(e.x, e.y, 0, e.radius * 1.05, e.radius * 1.05, 0x9f_ef_6a, 1.7);
        this.wave(e.x, e.y, e.radius * 0.9, 9, EARTH, 0xb0_84_4c);
        this.chunks.burst(e.x, e.y, 8, 0x8a_54_2c, 6);
        break;
      }

      case "trap": {
        this.spikes.ring(e.x, e.y, e.radius * 0.82, 14, 0xff_ff_ff, {
          exitMs: 220,
          h: 1.75,
          holdMs: 900,
          jitter: 0.05,
          kind: "tooth",
          riseMs: 60,
          tiltOut: -0.62,
          w: 0.62,
        });
        this.sparks(e.x, 0.8, e.y, 0, -1, 12, 0xff_e0_8a);
        this.wave(e.x, e.y, e.radius * 0.8, 8, EARTH, 0xb0_84_4c);
        break;
      }

      case "smite": {
        this.pillars.strike(
          new THREE.Vector3(e.x, surfaceHeight(e.x, e.y), e.y),
          e.radius,
          this.view.camera.position,
        );
        this.crack(e.x, e.y, Math.random() * Math.PI, e.radius, e.radius, 0xff_d2_4a, 1.8);
        this.spikes.heave(e.x, e.y, e.radius * 0.74, 8, 0.75);
        this.star(e.x, 0.9, e.y, 2.6, 0xff_d7_6a, { life: 0.26, spikes: 12 });
        this.wave(e.x, e.y, e.radius, 12, CLOUD);
        this.sparks(e.x, 0.4, e.y, 0, 1, 10, 0xff_f2_c0);
        this.crossGlint(e.x, 3, e.y, 0, 1, 0xff_e6_a0, 1.1);
        break;
      }

      case "meteor": {
        this.boom(e.x, e.y, e.radius, 26, "major");
        this.spikes.heave(e.x, e.y, e.radius * 0.72, 11, 1.25, 850);
        this.chunks.burst(e.x, e.y, 16, 0x5a_2a_18, 10);
        this.shockwave(e.x, e.y, 0xff_f0_c0, e.radius, 0.55);
        this.crack(e.x, e.y, Math.random() * Math.PI, e.radius, e.radius, 0xff_80_40, 3);
        this.telegraphs.spawnResidue(e.x, e.y, e.radius * 0.8, 0x1a_0f_0a, 4);
        this.blaze(e.x, e.y, e.radius * 0.55, 6, 1.05, 420);

        break;
      }

      case "fireball": {
        this.boom(e.x, e.y, e.radius, 13);
        this.chunks.burst(e.x, e.y, 5, 0x5a_2a_18, 6);
        this.telegraphs.spawnResidue(e.x, e.y, e.radius * 0.6, 0x1a_0f_0a, 2);
        break;
      }

      case "keg": {
        this.boom(e.x, e.y, e.radius, 20, "major");
        this.chunks.burst(e.x, e.y, 10, 0x8a_54_2c, 8);
        this.telegraphs.spawnResidue(e.x, e.y, e.radius * 0.7, 0x1a_0f_0a, 3);

        if (this.within(e.x, e.y, 12)) {
          this.bumpFreeze(40);
        }

        break;
      }

      case "hexbolt": {
        this.poof(e.x, 0.9, e.y, 9, { color: 0xb4_f0_5c, size: 1.7, speed: 3.6, to: 0x2c_8a_3c });
        this.bubbles(e.x, e.y, 9, 0xd4_ff_8a, this.wall ? 0.5 : e.radius * 0.8);
        break;
      }

      default: {
        this.smoke(e.x, e.y, 5);
      }
    }
  }

  private deathFx(e: FxOf<"death">) {
    this.star(e.x, 1.1, e.y, 3.1, 0xff_6a_4a, { life: 0.24, spikes: 12 });
    this.poof(e.x, 0.9, e.y, 11, { priority: "major", size: 2.5, speed: 4.6 });
    this.wave(e.x, e.y, 2.6, 10, CLOUD);
    this.burst(e.x, 1, e.y, 10, 0xff_f0_d0, 6, 0.6, "major");

    if (e.by !== "" && e.by === this.localOwnerId) {
      this.hardFreeze = Math.max(this.hardFreeze, 0.1);
      this.slowMo = Math.max(this.slowMo, 0.25);
      this.view.addTrauma(0.45);
      this.view.punchFov(4);
      this.shockwave(e.x, e.y, 0xff_d2_4a, 3.5);
      this.fountain(e.x, e.y, 14, 0xff_c8_2c);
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
      this.glows.flash(e.x, e.y, 0xff_d8_6a, 60, { life: 0.8 });
      this.star(e.x, 2.6, e.y, 1.3, 0xff_d2_4a, { life: 0.3, spikes: 8 });
    });
    this.audio.levelup();
  }

  private blinkFx(e: FxOf<"blink">) {
    this.implode(e.x, e.y, 0x9a_7b_ff, 1.6, 8, 0.22);
    this.poof(e.x, 0.9, e.y, 8, { color: 0xb8_9c_ff, size: 1.7, speed: 3.6, to: 0x5a_3c_c0 });
    this.poof(e.tx, 0.9, e.ty, 7, { color: 0xb8_9c_ff, size: 1.4, speed: 3.4, to: 0x5a_3c_c0 });
    this.star(e.tx, 1.2, e.ty, 1.7, 0x9a_7b_ff, { life: 0.18, spikes: 9 });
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
      this.clearStage();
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
        this.lunge(x, y, dx, dy, 0x8f_d0_ff);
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

  private plantArrows(x: number, y: number) {
    for (let i = 0; i < 8; i += 1) {
      this.delay(i * 0.024, () => {
        const a = (i / 8) * Math.PI * 2;
        const px = x + Math.cos(a) * 1.5;
        const py = y + Math.sin(a) * 1.5;
        this.stuck.rain(px, surfaceHeight(px, py), py);
        this.poof(px, 0.25, py, 1, { size: 0.7, speed: 1.4 });
      });
    }
  }

  private rangerCast(key: string, x: number, y: number, dx: number, dy: number) {
    switch (key) {
      case "Q": {
        this.implode(x, y, 0xff_d2_6a, 1.6, 9, 0.18);
        this.crossGlint(x + dx * 0.6, 1.3, y + dy * 0.6, dx, dy, 0xff_d2_6a, 1.2);
        break;
      }

      case "W": {
        this.implode(x, y, 0xff_d2_6a, 2, 10, 0.26);
        this.swirls.rise(x, y, 0xff_ec_c0, 3, 1.1, 0.8);
        this.plantArrows(x, y);
        break;
      }

      case "E": {
        this.flash(x + dx, 0.5, y + dy, 0x9a_ff_c0, 0.7);
        this.sparks(x + dx, 0.9, y + dy, 0, -1, 6, 0x9a_ff_c0);
        break;
      }

      case "R": {
        for (let i = 0; i < 9; i += 1) {
          this.delay(i * 0.022, () => {
            const a = i * 2.4;
            this.stuck.loose(
              x + Math.cos(a) * 0.35,
              surfaceHeight(x, y) + 1.6,
              y + Math.sin(a) * 0.35,
            );
          });
        }

        this.star(x, 2.7, y, 1.6, 0xff_d2_6a, { life: 0.26, spikes: 10 });
        this.shockwave(x, y, 0xff_e6_a0, 3.4, 0.42);
        this.wave(x, y, 2.2, 8, CLOUD);
        break;
      }

      case "DASH": {
        this.lunge(x, y, dx, dy, 0x7d_ff_b0);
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
        this.star(x + dx * 0.7, 1.4, y + dy * 0.7, 1.5, 0xff_7a_2c, { life: 0.18, spikes: 9 });
        break;
      }

      case "W": {
        this.implode(x, y, 0x7f_d4_ff, 1.8, 10, 0.2);
        this.star(x, 2.2, y, 1.5, 0x7f_d4_ff, { life: 0.24, spikes: 8 });
        break;
      }

      case "E": {
        this.implode(x + dx * 0.4, y + dy * 0.4, 0xff_b0_40, 1.5, 7, 0.24);
        this.delay(ARM_MS.cinderfall / 1000 - 0.05, () => {
          this.castStreak(x, y, dx, dy, 0xff_80_40, 12, 8, 0.3);
        });
        break;
      }

      case "R": {
        this.spikes.ring(x, y, 1.5, 8, 0xff_ff_ff, {
          exitMs: 220,
          h: 2.2,
          holdMs: 340,
          kind: "flame",
          riseMs: 130,
          tiltOut: -0.2,
          w: 0.95,
        });
        this.shockwave(x, y, 0xff_8a_3c, 2.6, 0.4);
        this.star(x, 3.2, y, 1.3, 0xff_7a_2c, { life: 0.26, spikes: 11 });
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
        this.star(x + dx * 0.6, 1.3, y + dy * 0.6, 1.5, 0x5c_e0_4c, { life: 0.18, spikes: 6 });
        this.poof(x, 0.8, y, 5, { color: 0xb4_f0_5c, size: 1.2, speed: 2.4, to: 0x2c_8a_3c });
        this.drips(x, y, 6, 0x4a_c0_3a);
        break;
      }

      case "W": {
        this.implode(x, y, 0xff_30_60, 1.6, 8, 0.16);
        this.footDust(x, y, -dx, -dy);
        break;
      }

      case "E": {
        this.poof(x, 0.9, y, 12, { color: 0xb4_96_f0, size: 2.3, speed: 5, to: 0x70_50_c0 });
        this.wave(x, y, 2.8, 10, 0xd8_c4_ff, 0x8a_68_d8);
        break;
      }

      case "R": {
        this.castStreak(x, y, dx, dy, 0xff_30_60, 22, 14, 0.14);
        this.poof(x, 1.1, y, 5, { color: 0xa0_74_f0, size: 1.4, speed: 3.2, to: 0x64_40_b4 });
        this.star(x, 1.4, y, 1.7, 0xff_30_60, { life: 0.2, spikes: 8 });
        break;
      }

      case "DASH": {
        this.lunge(x, y, dx, dy, 0xa0_7a_f0, 0xb0_8a_f0);
        break;
      }

      case "JUMP": {
        this.implode(x, y, 0xff_5a_78, 1.8, 8, 0.2);
        this.poof(x, 0.4, y, 4, { color: 0xff_9a_b0, size: 1.1, speed: 2.6, to: 0xc0_10_3c });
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
        this.star(x, 2.4, y, 1.7, 0xff_c8_3a, { life: 0.24, spikes: 8 });
        this.sparks(x, 0.4, y, 0, 1, 8, 0xff_f2_c0);
        this.crossGlint(x + dx, 1.4, y + dy, dx, dy, 0xff_e6_a0, 1);
        break;
      }

      case "E": {
        this.spikes.ring(x, y, 1.5, 7, 0xff_c8_4a, {
          exitMs: 260,
          h: 1.3,
          holdMs: 460,
          jitter: 0.15,
          kind: "slab",
          riseMs: 110,
          tiltOut: 0.1,
          w: 1.15,
        });
        this.sparks(x, 0.4, y, 0, 1, 8, 0xff_f2_c0);
        break;
      }

      case "R": {
        this.implode(x, y, 0xff_f2_c0, 4, 12, 0.24);
        this.spikes.ring(x, y, 1.6, 6, 0xff_d2_4a, {
          exitMs: 240,
          h: 2.3,
          holdMs: 300,
          tiltOut: 0.12,
          w: 0.62,
          ways: waysFrom(x, y, 1.6),
        });
        this.shockwave(x, y, 0xff_f2_c0, 3, 0.36);
        this.star(x, 3, y, 1.4, 0xff_d7_6a, { life: 0.34, spikes: 10 });
        break;
      }

      case "DASH": {
        this.lunge(x, y, dx, dy, 0xff_d7_6a);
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
        this.star(x, 2.2, y, 1.4, 0x8a_e0_4c, { life: 0.22, spikes: 8 });
        this.bubbles(x, y, 9, 0xb4_f0_5c);
        break;
      }

      case "E": {
        this.star(x + dx * 0.8, 1.3, y + dy * 0.8, 1.4, 0x6c_c8_3c, { life: 0.2, spikes: 8 });
        this.poof(x, 0.4, y, 6, { color: 0xb4_f0_5c, size: 1, speed: 3, to: 0x2c_8a_3c });
        break;
      }

      case "R": {
        this.implode(x, y, 0xb9_8a_e0, 3, 12, 0.26);
        this.star(x, 2.9, y, 1.4, 0xb0_5a_f0, { life: 0.28, spikes: 9 });
        this.poof(x, 1.4, y, 9, { color: 0xd4_9a_f8, size: 2, speed: 4.6, to: 0x84_44_cc });
        this.bubbles(x, y, 12, 0xb4_f0_3c, 1.8);
        break;
      }

      case "DASH": {
        this.lunge(x, y, dx, dy, 0xb9_8a_e0, 0x9f_ef_6a);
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
    if (SLAMS.has(tag)) {
      this.audio.slam(x + dx * 1.5, y + dy * 1.5);
    }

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
        this.slashArc(x, y, Math.atan2(dy, dx), r * 0.86, 0xbf_e0_ff, {
          height: 0.7,
          lead: 0.18,
          life: 0.3,
          span: 2.5,
          tilt: 0,
          wide: 0.17,
        });
        this.dust(x, y, 5);

        if (this.within(x, y, 12)) {
          this.view.addTrauma(0.1);
        }

        break;
      }

      case "knight:Q": {
        this.cleave(x, y, dx, dy, r);
        break;
      }

      case "knight:W": {
        this.groundSplit(x, y, dx, dy);
        break;
      }

      case "golem": {
        this.golemSlam(x, y, r);
        break;
      }

      case "ranger:Q": {
        this.star(x + dx * 0.9, 1.3, y + dy * 0.9, 1.5, 0xff_c8_4a, { life: 0.12, spikes: 9 });
        this.poof(x + dx * 0.8, 0.8, y + dy * 0.8, 6, { size: 1.1, speed: 3.6 });
        break;
      }

      case "mage:Q": {
        this.castStreak(x, y, dx, dy, 0xff_a0_30, 14, 12, 0.3);
        this.star(x + dx, 1.3, y + dy, 2, 0xff_7a_2c, { life: 0.16, spikes: 9 });
        break;
      }

      case "witch:Q": {
        this.castStreak(x, y, dx, dy, 0x9a_e8_4c, 16, 12, 0.3);
        this.star(x + dx, 1.3, y + dy, 1.8, 0x7c_d8_3c, { life: 0.16, spikes: 8 });
        break;
      }

      case "blackknight:Q": {
        this.goldenReap(x, y, dx, dy, r);
        break;
      }

      case "blackknight:R": {
        const ways = waysFrom(x, y, r);
        this.crack(x, y, Math.random() * Math.PI, r, r, 0xff_c8_3a, 2.6, 0, ways);
        this.spikes.heave(x, y, r * 0.7, 12, 1.15, 850, ways);
        this.wave(x, y, r, 16, CLOUD);
        this.shockwave(x, y, 0xff_d7_6a, r, 0.5);
        this.burst(x, 1.2, y, 20, 0xff_c8_3a, 9, 0.4);
        this.chunks.burst(x, y, 14, 0x8a_54_2c, 8);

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

  private cleave(x: number, y: number, dx: number, dy: number, r: number) {
    const ang = Math.atan2(dy, dx);

    for (const [i, { color, far, wide }] of CLEAVE_BANDS.entries()) {
      this.delay(i * 0.025, () => {
        this.slashArc(x, y, ang, r * far, color, {
          dir: i === 1 ? 1 : -1,
          height: 0.45,
          lead: 0.16,
          life: 0.36 + i * 0.05,
          pitch: CLEAVE_RISES,
          span: 0.9,
          tilt: 0,
          wide,
        });
      });
    }

    const ways = waysFrom(x, y, r);

    for (let i = 0; i < 6; i += 1) {
      const a = ang + (i - 2.5) * 0.27;
      const sx = x + Math.cos(a) * r;
      const sy = y + Math.sin(a) * r;

      if (ways(a) < r) {
        continue;
      }

      this.spikes.ring(sx, sy, 0.01, 1, 0xff_ff_ff, {
        aim: a,
        exitMs: 300,
        h: 0.95,
        holdMs: 420,
        jitter: 0.3,
        kind: "slab",
        riseMs: 60,
        tiltOut: 0.65,
        w: 0.95,
      });
      this.poof(sx, 0.3, sy, 2, { size: 1.3, speed: 3.4 });
    }

    this.sparks(x + dx, 1.2, y + dy, dx, dy, 12, 0xbf_e0_ff);

    if (this.within(x, y, 12)) {
      this.view.addTrauma(0.1);
    }
  }

  private goldenReap(x: number, y: number, dx: number, dy: number, r: number) {
    const ang = Math.atan2(dy, dx);
    this.slashArc(x, y, ang, r * 1.12, 0xff_b4_1e, {
      dir: -1,
      height: 0.75,
      lead: 0.12,
      life: 0.42,
      span: 1.2,
      tilt: 0.1,
      wide: 0.62,
    });
    this.slashArc(x, y, ang, r * 0.74, 0xe0_78_10, {
      dir: -1,
      height: 1.5,
      life: 0.46,
      span: 1.2,
      tilt: 0.1,
      wide: 0.5,
    });

    const ways = waysFrom(x, y, r);

    for (let i = 0; i < 9; i += 1) {
      const a = ang - 0.95 + i * 0.2375;
      const far = r * (i % 2 === 0 ? 0.88 : 0.68);
      const bx = x + Math.cos(a) * far;
      const by = y + Math.sin(a) * far;

      if (ways(a) < far) {
        continue;
      }

      this.delay(Math.abs(i - 4) * 0.012, () => {
        this.spikes.ring(bx, by, 0.01, 1, 0xff_c2_30, {
          exitMs: 240,
          h: i % 2 === 0 ? 1.5 : 1,
          holdMs: 340,
          riseMs: 70,
          tiltOut: 0.5,
          w: 0.6,
        });
        this.poof(bx, 0.3, by, 1, { color: EARTH, size: 1.3, speed: 2.6 });
      });
    }

    this.sparks(x + dx, 0.9, y + dy, dx, dy, 12, 0xff_e0_8a);
    const bits = bladeWay(x, y, dx, dy, r * 0.6);
    this.chunks.burst(x + dx * bits, y + dy * bits, 6, 0x8a_54_2c, 6);

    if (this.within(x, y, 12)) {
      this.view.addTrauma(0.12);
    }
  }

  private golemSlam(x: number, y: number, r: number) {
    const ways = waysFrom(x, y, r);
    this.crack(x, y, Math.random() * Math.PI, r, r, 0x7f_d4_ff, 1.9, 0, ways);
    this.spikes.heave(x, y, r * 0.72, 9, 0.8, 900, ways);
    this.spikes.ring(x, y, r * 0.4, 5, 0x5c_c0_ff, {
      h: 1.3,
      holdMs: 700,
      tiltOut: 0.4,
      w: 0.6,
      ways,
    });
    this.wave(x, y, r, 12, 0xe6_f7_ff, 0x9a_d4_f4);
    this.shockwave(x, y, 0xd4_f2_ff, r, 0.4);
    this.chunks.burst(x, y, 9, 0x8a_d4_ff, 7);

    if (this.within(x, y, 12)) {
      this.view.addTrauma(0.22);
      this.bumpFreeze(40);
    }
  }

  /** Far enough from the eye to be drawn without filling the picture. */
  offLens(at: THREE.Vector3) {
    return this.view.camera.position.distanceTo(at) > LENS_ROOM;
  }

  /** A golem breaks into the ice it was made of. */
  golemBreaks(x: number, y: number) {
    this.chunks.burst(x, y, 18, 0x8a_c8_ee, 4.5, 3);
    this.chunks.burst(x, y, 14, 0xe6_f4_ff, 6, 2.6);

    for (const [h, size, speed] of GOLEM_CLOUDS) {
      for (let i = 0; i < GOLEM_SIDES; i += 1) {
        const a = ((i + h) / GOLEM_SIDES) * Math.PI * 2;
        this.poof(x + Math.cos(a) * GOLEM_SKIN, h, y + Math.sin(a) * GOLEM_SKIN, 2, {
          color: 0xe6_f7_ff,
          priority: "major",
          size,
          speed,
          to: 0x9a_d4_f4,
        });
      }
    }

    this.star(x, 2.2, y, 3.4, 0x9a_dc_ff, { life: 0.2, spikes: 11 });
    this.wave(x, y, 3.2, 10, 0xe6_f7_ff, 0x9a_d4_f4);
    this.shockwave(x, y, 0xd4_f2_ff, 3.6, 0.4);
    this.audio.explosion(x, y);

    if (this.within(x, y, 12)) {
      this.view.addTrauma(0.3);
    }
  }

  /** Dust thick enough to hide a fallen body while it leaves. */
  bodyDust(x: number, y: number) {
    this.poof(x, 0.45, y, 9, { priority: "major", size: 2.2, speed: 1.5 });
    this.poof(x, 0.3, y, 6, { size: 1.5, speed: 2.6 });
  }

  /** The ring a golem's raised arms are about to come down on. */
  golemWarns(u: { id: string; x: number; y: number; facing: number }, fill: number) {
    this.telegraphs.threat(
      `slam:${u.id}`,
      u.x + Math.cos(u.facing) * GOLEM_SLAM.ahead,
      u.y + Math.sin(u.facing) * GOLEM_SLAM.ahead,
      GOLEM_SLAM.radius,
      fill,
    );
  }

  private groundSplit(x: number, y: number, dx: number, dy: number) {
    const ang = Math.atan2(dy, dx);
    const kx = x;
    const ky = y;
    const end = bladeWay(x, y, dx, dy, 7);

    for (let seg = 0; seg < 6; seg += 1) {
      const d = 1.2 + seg * 1.12;

      if (d > end) {
        break;
      }

      this.delay(seg * 0.008, () => {
        const cx = kx + dx * d;
        const cy = ky + dy * d;
        this.crack(cx, cy, ang, 1.35, 0.8, 0x6a_c0_ff, 1.7);
        this.spikes.split(cx, cy, dx, dy, 0.62, 0.85 + seg * 0.16);
        this.poof(cx, 0.3, cy, 4, { color: EARTH, size: 1.1 + seg * 0.12, speed: 3.4 });
      });
    }

    this.delay(0.05, () => {
      const cx = kx + dx * end;
      const cy = ky + dy * end;
      this.star(cx, 0.9, cy, 1.9, 0x6a_c0_ff, { life: 0.2, spikes: 9 });
      this.poof(cx, 0.4, cy, 8, { size: 1.5, speed: 4.4 });
      this.chunks.burst(cx, cy, 8, 0x8a_54_2c, 6);
    });

    if (this.within(x, y, 14)) {
      this.view.kick(dx, dy, 0.4);
      this.view.addTrauma(0.1);
    }
  }

  private rupture(x: number, y: number, dx: number, dy: number) {
    const ang = Math.atan2(dy, dx);
    const end = bladeWay(x, y, dx, dy, RUPTURE_LONG);
    const mid = end / 2;
    const ahead = Math.min(0.9, end * 0.3);
    this.slashArc(x + dx * ahead, y + dy * ahead, ang, 2.9, 0xff_5a_78, {
      dir: -1,
      height: 1.5,
      lead: 0.16,
      life: 0.28,
      span: 0.8,
      tilt: 0.6,
    });
    this.crack(x + dx * mid, y + dy * mid, ang, mid * 1.1, 0.85, 0xff_30_60, 2.2, 1);
    this.castStreak(x, y, dx, dy, 0xff_30_60, 20, 14, 0.2);

    for (let i = 0; i < 9; i += 1) {
      const d = 0.8 + i * 0.6;

      if (d > end) {
        break;
      }

      const side = (i % 2 === 0 ? 1 : -1) * (0.62 - i * 0.04);
      this.spikes.ring(x + dx * d - dy * side, y + dy * d + dx * side, 0.01, 1, 0xf0_24_54, {
        exitMs: 260,
        h: 1.1 + (i % 3) * 0.3,
        holdMs: 420,
        riseMs: 35 + i * 8,
        tiltOut: 0.4,
        w: 0.52,
      });
    }

    if (end < RUPTURE_LONG) {
      this.star(x + dx * end, 0.9, y + dy * end, 1.5, 0xff_5a_78, { life: 0.18, spikes: 8 });
      this.poof(x + dx * end, 0.5, y + dy * end, 6, { size: 1.2, speed: 3.4 });
    }
  }

  private rogueStrikeFx(key: string, x: number, y: number, dx: number, dy: number, r: number) {
    switch (key) {
      case "Q": {
        this.slashArc(x, y, Math.atan2(dy, dx), 3, 0x7f_ff_8e, {
          dir: -1,
          lead: 0.12,
          life: 0.26,
          span: 1.35,
          tilt: 0.35,
        });
        this.crossGlint(x, 1.2, y, dx, dy, 0x7f_ff_8e, 1.2);
        this.sparks(x, 1.1, y, dx, dy, 8, 0x7f_ff_8e);
        this.drips(x, y, 6, 0x4a_9a_3a);
        break;
      }

      case "W": {
        this.rupture(x, y, dx, dy);
        break;
      }

      case "R": {
        const ang = Math.atan2(dy, dx);
        const cut = { height: 1.7, life: 0.46, span: 1.05 } as const;
        this.slashArc(x, y, ang, 4.4, 0xff_30_60, { ...cut, dir: -1, lead: 0.14, tilt: 0.8 });
        this.delay(0.05, () => {
          this.slashArc(x, y, ang, 4.4, 0xc0_10_3c, { ...cut, dir: 1, lead: 0.14, tilt: -0.5 });
        });
        this.star(x, 1.3, y, 4, 0xe0_18_48, { life: 0.3, pull: BEHIND_THEM, spikes: 13 });
        this.chunks.burst(x, y, 18, 0xf0_20_50, 11);
        this.wave(x, y, 3.4, 12, 0xff_9a_b0, 0xc0_10_3c);
        this.shockwave(x, y, 0xff_30_60, 4.6, 0.46);

        const ways = waysFrom(x, y, 4);

        for (const turn of [-0.7, 0.7]) {
          this.crack(x, y, ang + turn, 4, 0.7, 0xff_30_60, 2.2, 1, ways);
        }

        this.spikes.ring(x, y, 1.7, 11, 0xf0_24_54, {
          exitMs: 260,
          h: 2.2,
          holdMs: 460,
          riseMs: 60,
          tiltOut: 0.8,
          w: 0.6,
          ways,
        });
        this.drips(x, y, 14, 0xc0_10_30);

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

  private wake(e: FxOf<"strike">) {
    const { dx, dy, ox, oy, r, x, y } = e;
    const [champ = ""] = e.tag.split(":");
    const look = WAKES.get(champ);

    if (ox === undefined || oy === undefined || !look) {
      return;
    }

    const long = Math.hypot(x - ox, y - oy);
    const ang = Math.atan2(dy, dx);
    const rows = Math.max(1, Math.round(long / WAKE_STEP));
    this.crack((ox + x) / 2, (oy + y) / 2, ang, long / 2 + 0.4, r * 0.55, look.crack, 1.7);

    for (let i = 0; i < rows; i += 1) {
      const d = (i / rows) * long;

      for (const side of [-1, 1]) {
        const wide = r * WAKE_WIDE * side;
        const open = bladeWay(ox + dx * d, oy + dy * d, -dy * side, dx * side, r * WAKE_WIDE);

        if (open < r * WAKE_WIDE) {
          continue;
        }

        const px = ox + dx * d - dy * wide;
        const py = oy + dy * d + dx * wide;
        this.spikes.ring(px, py, 0.01, 1, look.color, {
          exitMs: 320,
          h: look.h,
          holdMs: 420,
          jitter: 0.4,
          kind: look.kind,
          riseMs: 60,
          tiltOut: 0.5,
          w: look.w,
        });
        this.poof(px, 0.3, py, 3, { color: look.dust, size: 1.15, speed: 2.8 });
      }
    }
  }

  private jumpStrikeFx(champ: string, x: number, y: number, dx: number, dy: number, r: number) {
    switch (champ) {
      case "knight": {
        this.audio.slam(x, y);
        const ways = waysFrom(x, y, r);
        this.wave(x, y, r, 12, CLOUD);
        this.crack(x, y, Math.random() * Math.PI, r, r, 0x6a_c0_ff, 1.7, 0, ways);
        this.spikes.heave(x, y, r * 0.72, 8, 0.7, 900, ways);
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
        this.poof(x, 0.4, y, 5, { color: 0xff_9a_b0, size: 1.2, speed: 3, to: 0xc0_10_3c });

        if (this.within(x, y, 10)) {
          this.bumpFreeze(35);
        }

        break;
      }

      case "blackknight": {
        const ways = waysFrom(x, y, r);
        this.wave(x, y, r, 13, CLOUD);
        this.crack(x, y, Math.random() * Math.PI, r, r, 0xff_c8_3a, 1.9, 0, ways);
        this.spikes.heave(x, y, r * 0.72, 9, 0.85, 900, ways);
        this.spikes.ring(x, y, r * 0.42, 8, 0xff_c8_3a, {
          h: 1.9,
          holdMs: 520,
          tiltOut: 0.55,
          w: 0.6,
          ways,
        });
        this.shockwave(x, y, 0xff_f2_c0, r, 0.4);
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
        this.wave(x, y, r, 12, 0xd4_9a_f8, 0x84_44_cc);
        this.bubbles(x, y, 8, 0x9f_ef_a8, r * 0.85);
        this.spikes.scatter(x, y, r * 0.6, 4, 0xff_ff_ff, {
          exitMs: 250,
          h: 0.8,
          holdMs: 900,
          kind: "cap",
          w: 0.8,
          ways: waysFrom(x, y, r * 0.6),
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
        this.ownTrap(g, st, now);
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
      const ways = openWays();
      const mat = makeWhirlMaterial(0x7a_c4_ff, 0, ways);
      const from = { x: Infinity, y: Infinity };
      const obj = new THREE.Group();

      for (const [size, lift, tilt] of [
        [1, 0.4, 0.04],
        [0.72, 1.1, -0.12],
        [0.46, 1.8, 0.2],
      ] as const) {
        const disc = new THREE.Mesh(this.ringPlane, mat);
        disc.rotation.set(-Math.PI / 2 + tilt, 0, lift * 2);
        disc.position.y = lift;
        disc.scale.setScalar(size);
        disc.renderOrder = 5 + lift;
        obj.add(disc);
      }

      return {
        leave: (gone: number) => {
          mat.show(1 - gone);
        },
        obj,
        ownMat: mat,
        show: (amount: number) => {
          mat.show(amount);
          const { x, z } = obj.position;

          if (Math.hypot(x - from.x, z - from.y) > WHIRL_LOOKS) {
            from.x = x;
            from.y = z;
            showWays(ways, r, waysFrom(x, z, r));
          }

          mat.at(x, z, r);
        },
      };
    });

    const open = Math.min(1, (now - st.bornAt) / WHIRL_OPENS);
    const reach = r * (0.3 + 0.7 * (1 - (1 - open) ** 2));
    v.seenAt = now;
    v.obj.position.set(g.x, surfaceHeight(g.x, g.y), g.y);
    v.obj.scale.set(reach, 0.4 + 0.6 * open, reach);
    v.show?.(0.35 + 0.65 * open);

    if (now >= st.next2) {
      st.next2 = now + 90;
      const da = now * 0.013;
      const o = sp(g.x + Math.cos(da) * r * 0.85, 0.3, g.y + Math.sin(da) * r * 0.85);
      o.vx = -Math.sin(da) * 4 + Math.cos(da) * 2;
      o.vz = Math.cos(da) * 4 + Math.sin(da) * 2;
      o.vy = 1.4;
      o.drag = 3;
      o.life = 0.5;
      o.size = 1.5;
      o.color = CLOUD;
      this.pools.spawn("puff", o);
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
    if (now < st.next) {
      return;
    }

    st.next = now + 230;
    const n = Math.round(r * 1.7);
    const turn = Math.random() * Math.PI * 2;

    for (let i = 0; i < n; i += 1) {
      const a = turn + i * 2.4;
      const rr = Math.sqrt((i + Math.random()) / n) * r * 0.94;
      const x = g.x + Math.cos(a) * rr;
      const y = g.y + Math.sin(a) * rr;
      const late = Math.random() * 0.09;
      this.delay(late, () => {
        this.stuck.rain(x, surfaceHeight(x, y), y);
      });
      this.delay(late + ARROW_FALL, () => {
        this.poof(x, 0.15, y, 2, { color: EARTH, priority: "ambient", size: 0.9, speed: 2.4 });
      });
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

        const full = mesh.scale.x;

        return {
          leave: (gone: number) => {
            mesh.scale.setScalar(full * Math.max(0.001, 1 - gone));
          },
          obj: mesh,
          ownMat: null,
        };
      });

      c.seenAt = now;
      const k = remain / 650;
      const rests = surfaceHeight(g.x, g.y) + c.obj.scale.x * 0.8;
      c.obj.position.set(g.x + k * 5, rests + k * 17, g.y - k * 2.5);
      c.obj.rotation.x += 0.055;
      c.obj.rotation.z += 0.031;
      this.rockMat.setCharge(1 - k);
      const { x, y, z } = c.obj.position;
      this.glows.keep(g.id, g.x + k * 5, g.y - k * 2.5, 0xff_5c_20, 80 * (1 - k * 0.6), 2 + k * 8);

      for (const [back, size] of METEOR_TAIL) {
        const off = back + Math.random() * 0.3;
        this.flameAt(x + off * 0.29, y + off, z - off * 0.15, size);
      }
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
      const mesh = new THREE.Mesh(groundCoat(), mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 4.5;
      coat(mesh, g.x, g.y, r);

      return {
        leave: (gone: number) => {
          mat.sync(1, Math.max(0, 1 - gone) ** 0.5);
        },
        obj: mesh,
        ownGeo: mesh.geometry,
        ownMat: mat,
      };
    });

    pool.seenAt = now;
    const brewPool = this.brewPools.get(g.id);

    if (brewPool) {
      const spread = Math.min(1, Math.max(0, now - st.bornAt - BREW_LANDS_MS) / BREW_SPREADS_MS);
      brewPool.sync(1 - (1 - spread) ** 3, 1);
    }

    if (now - st.bornAt < BREW_LANDS_MS) {
      this.brewInFlight(g, throwAt(now - st.bornAt, THROWN_MS.brew, BREW_LANDS_MS));

      return;
    }

    if (st.born) {
      st.born = false;
      this.star(g.x, 0.9, g.y, 2.2, 0x8a_e0_4c, { life: 0.2, spikes: 9 });
      this.wave(g.x, g.y, r, 12, 0xd4_9a_f8, 0x84_44_cc);
    }

    if (now >= st.next) {
      st.next = now + 250;
      this.bubbles(g.x, g.y, 4, 0x7f_e0_8a, r);
    }

    if (now >= st.next2) {
      st.next2 = now + 420;
      const o = sp(g.x + (Math.random() - 0.5) * r, 0.3, g.y + (Math.random() - 0.5) * r);
      o.vy = 1.5;
      o.color = 0xd4_9a_f8;
      o.to = 0x84_44_cc;
      o.size = 1.1;
      o.life = 0.9;
      o.priority = "ambient";
      this.pools.spawn("puff", o);
    }
  }

  private brewInFlight(g: GroundEffect, t: number) {
    const from = this.castLines.get(g.ownerId);

    if (!from || t < 0) {
      return;
    }

    const o = sp(from.x + (g.x - from.x) * t, tossHeight(t), from.y + (g.y - from.y) * t);

    o.color = 0xb4_f0_5c;
    o.to = 0x5a_b8_34;
    o.size = 1.3;
    o.life = 0.14;
    this.pools.spawn("puff", o);
  }

  private cinderGathers(g: GroundEffect, st: ZoneAnim, now: number, r: number) {
    if (now < st.next) {
      return;
    }

    st.next = now + 110;
    const t = (now - st.bornAt) / ARM_MS.cinderfall;
    this.implode(g.x, g.y, 0xff_b0_40, r * 0.9, 4, 0.24);
    this.blaze(g.x, g.y, r * 0.8, 3, 0.35 + t * 0.35, 160);
  }

  private cinderfallAmbient(g: GroundEffect, st: ZoneAnim, now: number, r: number) {
    if (now - st.bornAt < ARM_MS.cinderfall - FIRE_LEADS_MS) {
      this.cinderGathers(g, st, now, r);

      return;
    }

    if (st.born) {
      st.born = false;
      this.star(g.x, 0.8, g.y, 2.6, 0xff_7a_2c, { life: 0.24, spikes: 11 });
      this.wave(g.x, g.y, r, 10, FLAME.hot, FLAME.red);
      this.blaze(g.x, g.y, r * 0.9, 8, 1.7, 620);
    }

    if (g.until > now) {
      this.glows.keep(g.id, g.x, g.y, 0xff_58_18, 46 + 10 * Math.sin(now * 0.021 + g.x));
    }

    if (now >= st.next2 && g.until - now > 350) {
      st.next2 = now + 330;
      this.blaze(g.x, g.y, r * 0.9, 6, 1.6, Math.min(700, g.until - now - 200));
    }

    if (now < st.next) {
      return;
    }

    st.next = now + 90;
    const a = Math.random() * Math.PI * 2;
    const rr = Math.sqrt(Math.random()) * r;
    const o = sp(g.x + Math.cos(a) * rr, 0.6, g.y + Math.sin(a) * rr);
    o.vy = 3 + Math.random() * 2;
    o.color = 0xff_c0_40;
    o.size = 0.7;
    o.life = 0.55;
    o.priority = "ambient";
    this.pools.spawn("bit", o);
  }

  private ownTrap(g: GroundEffect, st: ZoneAnim, now: number) {
    const t = throwAt(now - st.bornAt, THROWN_MS.trap, TRAP_LANDS_MS);

    if (g.team !== this.localTeam || t < 0) {
      return;
    }

    const piece = this.zonePiece(g.id, () => {
      const jaw = new THREE.Mesh(this.jawGeo, this.jawMat);
      jaw.castShadow = true;

      return {
        leave: (gone: number) => {
          jaw.position.set(g.x, surfaceHeight(g.x, g.y) + 0.08, g.y);
          jaw.scale.setScalar(Math.max(0.01, 1 - gone));
        },
        obj: jaw,
        ownMat: null,
      };
    });

    piece.seenAt = now;
    const from = this.castLines.get(g.ownerId);

    if (t < 1 && from) {
      const x = from.x + (g.x - from.x) * t;
      const y = from.y + (g.y - from.y) * t;
      piece.obj.position.set(x, surfaceHeight(x, y) + tossHeight(t), y);
      piece.obj.rotation.y = t * 7;

      return;
    }

    piece.obj.position.set(g.x, surfaceHeight(g.x, g.y) + 0.08, g.y);
  }

  private zonePiece(id: string, make: () => Omit<ZonePiece, "seenAt">) {
    let p = this.zonePieces.get(id);

    if (!p) {
      const m = make();
      p = { ...m, seenAt: 0 };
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
    for (let i = 0; i < Math.ceil(n * BITS_KEPT); i += 1) {
      const a = Math.random() * Math.PI * 2;
      const up = Math.random() * 0.8 + 0.2;
      const spd = speed * (0.5 + Math.random());
      const o = sp(x, y, z);
      o.vx = Math.cos(a) * spd;
      o.vz = Math.sin(a) * spd;
      o.vy = up * spd * 0.6;
      o.gravity = -10;
      o.life = life * (0.7 + Math.random() * 0.6);
      o.size = 0.75 + Math.random() * 0.85;
      o.stretch = true;
      o.color = color;
      o.priority = priority;
      this.hold(o);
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
      o.size = 0.55 + Math.random() * 0.55;
      o.stretch = true;
      o.color = color;
      o.priority = priority;
      this.pools.spawn("bit", o);
    }
  }

  private clouds(n: number, color: number) {
    const dirt = color === CLOUD || color === EARTH;
    const room = dirt ? Math.max(0.3, 0.85 - this.pools.clouds / CROWDED_AIR) : 1;

    return Math.max(1, Math.round(n * PUFF_MORE * room));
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

    const balls = this.clouds(n, color);

    for (let i = 0; i < balls; i += 1) {
      const a = turn + i * 2.4;
      const far = 0.25 + 0.75 * Math.sqrt((i + 0.5) / balls);
      const o = sp(x + Math.cos(a) * 0.2, h, z + Math.sin(a) * 0.2);
      o.vx = Math.cos(a) * speed * far;
      o.vz = Math.sin(a) * speed * far;
      o.vy = (1.1 - far) * speed * 0.8 + 0.5;
      o.drag = 4.2;
      o.gravity = 1.4;
      o.life = 0.4 + Math.random() ** 2 * 0.62;
      o.size = size * (1.05 - 0.5 * far) * (0.5 + Math.random() * 0.62);
      o.color = color;
      o.to = to;
      o.priority = priority;
      this.hold(o);
      this.pools.spawn("puff", o);
    }
  }

  /** A ring of cloud balls rolling outward along the ground to `r`. */
  wave(x: number, z: number, r: number, n: number, color: number, to = color) {
    const turn = Math.random() * Math.PI;

    const ways = waysFrom(x, z, r);
    const balls = this.clouds(n, color);

    for (let i = 0; i < balls; i += 1) {
      const a = turn + ((i + Math.random() * 0.5) / balls) * Math.PI * 2;
      const far = Math.min(r, ways(a));
      const o = sp(x + Math.cos(a) * far * 0.35, 0.3, z + Math.sin(a) * far * 0.35);
      const speed = far * (2.3 + Math.random() * 1.3);
      o.vx = Math.cos(a) * speed;
      o.vz = Math.sin(a) * speed;
      o.vy = 0.8 + Math.random();
      o.drag = 4.4;
      o.life = 0.42 + Math.random() ** 2 * 0.6;
      o.size = Math.min(2, 0.45 + r * 0.32) * (0.5 + Math.random() * 0.66);
      o.color = color;
      o.to = to;
      this.hold(o);
      this.pools.spawn("puff", o);
    }
  }

  private boom(x: number, z: number, r: number, n: number, priority: ParticlePriority = "impact") {
    const balls = Math.ceil(n * PUFF_MORE);

    for (let i = 0; i < balls; i += 1) {
      const a = i * 2.4 + Math.random();
      const far = Math.sqrt((i + 0.5) / balls);
      const o = sp(x + Math.cos(a) * r * 0.25, 0.7, z + Math.sin(a) * r * 0.25);
      const smoulders = i % 3 === 1;
      const core = i < CORE_BALLS;
      o.vx = Math.cos(a) * r * 3.1 * far;
      o.vz = Math.sin(a) * r * 3.1 * far;
      o.vy = (1.35 - far) * r * 2.2 + Math.random();
      o.drag = 4;
      o.gravity = 2.5;
      o.life = smoulders ? 0.72 + Math.random() * 0.3 : 0.46 + Math.random() * 0.12;
      o.size = Math.min(4, r * (core ? 1.25 : 0.78 - 0.34 * far)) * (0.7 + Math.random() * 0.45);
      o.color = FLAME.hot;
      o.bright = 1.4;
      o.burns = true;
      o.via = FLAME.red;
      o.to = i % 4 === 0 ? FLAME.red : FLAME.ash;
      o.priority = priority;
      this.hold(o);
      this.pools.spawn("puff", o);
    }

    this.wave(x, z, r * 1.15, Math.ceil(n * 0.7), CLOUD);
  }

  /** What a hero sheds along a dash, on top of the streak. */
  dashWake(champ: string, x: number, y: number) {
    switch (champ) {
      case "venom": {
        this.poof(x, 0.7, y, 2, { color: 0xb4_f0_5c, size: 1.1, speed: 1.6, to: 0x2c_8a_3c });
        this.drips(x, y, 4, 0x4a_c0_3a);
        break;
      }

      case "rogue": {
        this.poof(x, 0.8, y, 3, { color: 0xb4_96_f0, size: 1.3, speed: 1.6, to: 0x70_50_c0 });
        break;
      }

      case "witch": {
        this.bubbles(x, y, 3, 0xb4_f0_3c, 0.5);
        this.poof(x, 0.6, y, 1, { color: 0xd4_9a_f8, size: 1.1, speed: 1.4, to: 0x84_44_cc });
        break;
      }

      case "ranger": {
        this.sparks(x, 0.7, y, 0, 1, 2, 0x8c_dc_4c);
        break;
      }

      default: {
        this.poof(x, 0.3, y, 1, { size: 1, speed: 1.6 });
      }
    }
  }

  private lunge(x: number, y: number, dx: number, dy: number, color: number, puff = CLOUD) {
    this.star(x - dx * 0.5, 0.8, y - dy * 0.5, 1.3, color, { life: 0.15, spikes: 8 });

    for (let i = 0; i < 9; i += 1) {
      const o = sp(x - dx * 0.4, 0.3, y - dy * 0.4);
      const side = (Math.random() - 0.5) * 5;
      const back = 2 + Math.random() * 5;
      o.vx = -dx * back - dy * side;
      o.vz = -dy * back + dx * side;
      o.vy = 0.8 + Math.random() * 1.6;
      o.drag = 4;
      o.life = 0.34 + Math.random() * 0.24;
      o.size = 1 + Math.random() * 0.7;
      o.color = puff;
      this.pools.spawn("puff", o);
    }
  }

  private blaze(x: number, z: number, r: number, n: number, h: number, holdMs: number) {
    this.spikes.scatter(x, z, r, n, 0xff_ff_ff, {
      exitMs: 260,
      h,
      holdMs,
      jitter: 0.9,
      kind: "flame",
      riseMs: 150,
      tiltOut: 0.12,
      w: h * 0.52,
    });
  }

  /** One burning ball at a world height — tails of falling and flying fire. */
  flameAt(x: number, y: number, z: number, size: number) {
    const o = sp(x, 0, z);
    o.y = y;
    o.vy = 0.5;
    o.life = 0.16 + Math.random() * 0.12;
    o.size = size * (0.8 + Math.random() * 0.4);
    o.color = FLAME.hot;
    o.bright = 1.45;
    o.burns = true;
    o.via = FLAME.red;
    o.to = Math.random() < 0.75 ? FLAME.ash : FLAME.red;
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
    this.star(x, h, z, 0.45 + size * 1.05, color, { life: 0.14, pull: 0, spikes: 7 });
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
    const flies = speed * STREAK_FLIES;
    const held = speed * (openWay(x, y, dx, dy, flies) / flies);

    for (let i = 0; i < n; i += 1) {
      const a = base + (Math.random() - 0.5) * spread;
      const spd = held * (0.7 + Math.random() * 0.6);
      const o = sp(x + Math.cos(a) * 0.6, 1.15, y + Math.sin(a) * 0.6);
      o.vx = Math.cos(a) * spd;
      o.vz = Math.sin(a) * spd;
      o.vy = (Math.random() - 0.3) * 1.4;
      o.gravity = -3;
      o.drag = 2.2;
      o.life = 0.22 + Math.random() * 0.18;
      o.size = 0.75 + Math.random() * 0.6;
      o.stretch = true;
      o.color = color;
      this.pools.spawn("bit", o);
    }
  }

  /** Particles converging inward from a ring — THE anticipation layer. */
  implode(
    x: number,
    y: number,
    color: number,
    r: number,
    n: number,
    life = 0.28,
    high = 0.6,
    size = 0.35,
  ) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const o = sp(x + Math.cos(a) * r, high + Math.random(), y + Math.sin(a) * r);
      const v = r / life;
      o.vx = -Math.cos(a) * v;
      o.vz = -Math.sin(a) * v;
      o.life = life * (0.85 + Math.random() * 0.3);
      o.size = size + Math.random() * 0.3;
      o.stretch = true;
      o.color = color;
      this.pools.spawn("bit", o);
    }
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

  private bubbles(x: number, y: number, n: number, color: number, r = 1.2) {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * r;
      const o = sp(x + Math.cos(a) * rr, 0.25, y + Math.sin(a) * rr);
      o.vy = 1.2 + Math.random() * 0.9;
      o.life = 0.45 + Math.random() * 0.3;
      o.size = 0.5 + Math.random() * 0.6;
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
    showWays(r.ways, maxR, lift === 0 ? waysFrom(x, y, maxR) : null);
    r.mesh.position.set(x, surfaceHeight(x, y) + 0.12 + lift, y);
    r.mesh.scale.setScalar(0.2);
    r.mesh.visible = true;
  }

  /** Quick small impact ring at a hit point (snappier than a full shockwave). */
  impactRing(x: number, y: number, color: number, maxR: number) {
    this.shockwave(x, y, color, maxR, 0.2, 0.95);
  }

  private stepRings(dt: number, real: number) {
    for (const r of this.rings) {
      if (r.life <= 0) {
        continue;
      }

      r.life -= r.maxLife - r.life < NEWBORN ? real : dt;

      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }

      const t = 1 - r.life / r.maxLife;
      const cubicOut = 1 - (1 - t) ** 3;
      const grown = 0.2 + cubicOut * r.maxR;
      r.mesh.scale.setScalar(grown);
      uniform(r.mat, "uGrown").value = grown / r.maxR;
      uniform(r.mat, "uT").value = t;
    }
  }

  /** Anime crescent slash: a pointed arc that sweeps open along `facing` (sim
   *  angle), holds a hot edge, and erodes. `wanted` = arc radius,
   *  cut short by a wall in front; `tilt` lifts
   *  the arc plane off the ground toward the camera (0 = flat ring, ~0.5 =
   *  reads best from the chase cam); `dir` -1 sweeps
   *  left to right, 1 the other way; `lead` starts it partway across, so it is
   *  already on the victim when the blow counts. */
  slashArc(
    x: number,
    y: number,
    facing: number,
    wanted: number,
    color: number,
    opts: {
      tilt?: number;
      pitch?: number;
      span?: number;
      life?: number;
      height?: number;
      dir?: 1 | -1;
      wide?: number;
      lead?: number;
    } = {},
  ) {
    const s = this.slashes.find((e) => e.life <= 0);

    if (!s) {
      return;
    }

    const { tilt = 0.5, span = 1.05, life = 0.26, height = 1.15, dir = 1 } = opts;
    const { wide = 0.4, lead = 0, pitch = 0 } = opts;
    const open = bladeWay(x, y, Math.cos(facing), Math.sin(facing), wanted);
    const reach = open < wanted ? Math.min(wanted, Math.max(1.6, open + 0.5)) : wanted;
    const lowest = Math.max(0.1, Math.min(span, Math.PI / 2) - pitch);
    const drop = Math.min(0.96, (height - 0.15) / (reach * Math.sin(lowest)));
    const lean = Math.sign(tilt) * Math.min(Math.abs(tilt), Math.asin(Math.max(0.05, drop)));
    const ahead = surfaceHeight(x + Math.cos(facing) * reach, y + Math.sin(facing) * reach);
    const rise = ahead - surfaceHeight(x, y);
    const slope = Math.abs(rise) < RAMP_RISE ? Math.atan2(rise, reach) : 0;
    s.maxLife = life;
    s.life = life * (1 - lead);
    uniformColor(s.mat, "uColor").setHex(color);
    uniform(s.mat, "uT").value = lead;
    uniform(s.mat, "uSpan").value = span;
    uniform(s.mat, "uWide").value = wide;
    uniform(s.mat, "uSeed").value = Math.random() * 20;
    uniform(s.mat, "uDir").value = dir;
    s.pivot.position.set(x, surfaceHeight(x, y) + height, y);
    s.pivot.rotation.set(0, -facing, pitch + slope);
    s.mesh.rotation.set(-Math.PI / 2 + lean, 0, 0);
    s.pivot.scale.setScalar(reach);
    s.pivot.visible = true;
  }

  /** A blade catching the light as it is drawn back for a slow blow. */
  windupGlint(u: { x: number; y: number; facing: number }, color: number) {
    const side = u.facing + Math.PI / 2;
    this.star(u.x + Math.cos(side) * 0.6, 2.5, u.y + Math.sin(side) * 0.6, 0.85, color, {
      life: 0.2,
      spikes: 4,
      turn: Math.PI / 4,
    });
  }

  /** Power drawn in over a caster's head while the shot is being made. */
  gather(u: { x: number; y: number; aimX: number; aimY: number }, takes: number, color: number) {
    const x = u.x + u.aimX * 0.5;
    const y = u.y + u.aimY * 0.5;

    for (let i = 0; i < 3; i += 1) {
      this.delay((takes * i) / 3000, () => {
        this.implode(x, y, color, 1.7, 5, takes / 2400, 2.1, 0.9);
      });
    }
  }

  /** The crescent a basic swing cuts, laid on the arc its clip strikes along. */
  swipe(
    u: { x: number; y: number; facing: number; radius: number },
    clip: string,
    color: number,
    up: number,
  ) {
    if (clip.endsWith("_Spin")) {
      return;
    }

    const cut = SWIPES.find(([name]) => clip.includes(name))?.[1] ?? SWIPE_FLAT;
    this.slashArc(u.x, u.y, u.facing, u.radius + 2.5, color, {
      height: 1.3 + up * IN_THE_AIR,
      life: 0.24,
      ...cut,
    });
  }

  private stepSlashes(dt: number, real: number) {
    for (const s of this.slashes) {
      if (s.life <= 0) {
        continue;
      }

      s.life -= s.life > s.maxLife * (1 - SLASH_CUT) ? real : dt;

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
    ways?: Ways,
  ) {
    const c = this.cracks.find((e) => e.life <= 0);

    if (!c) {
      return;
    }

    c.maxLife = life;
    c.life = life;
    c.mat.arm(color, pulse);
    press(c.mesh, { ang, len, ways, wid, x, y });
    c.mesh.visible = true;
  }

  private stepCracks(dt: number, real: number) {
    for (const c of this.cracks) {
      if (c.life <= 0) {
        continue;
      }

      c.life -= c.maxLife - c.life < CRACK_OPENS ? real : dt;

      if (c.life <= 0) {
        c.mesh.visible = false;
        continue;
      }

      const elapsed = c.maxLife - c.life;
      c.mat.step(elapsed / c.maxLife, Math.min(1.15, elapsed / CRACK_OPENS));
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
      d.mesh.scale.setScalar(r * swellTo(0));
      d.mesh.visible = true;
    }

    this.shockwave(x, y, color, r, life * 0.7, 0.7);
  }

  private stepDomes(dt: number, real: number) {
    for (const d of this.domes) {
      if (d.life <= 0) {
        continue;
      }

      d.life -= d.maxLife - d.life < DOME_SWELLS ? real : dt;

      if (d.life <= 0) {
        d.mesh.visible = false;
        continue;
      }

      const t = d.life / d.maxLife;
      d.mesh.scale.setScalar(d.r * swellTo((d.maxLife - d.life) / DOME_SWELLS));
      d.mat.fade(Math.min(1, t * 2.2));
    }
  }

  private healFx(e: FxOf<"heal">) {
    this.fountain(e.x, e.y, 10, 0x5c_e0_5c);

    if (e.amount < SMALL_HEAL) {
      return;
    }

    this.swirls.rise(e.x, e.y, 0x5c_e0_5c, 2.8, 0.9, 0.7);

    if ((e.x - this.lx) ** 2 + (e.y - this.ly) ** 2 < 1.44) {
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

  private tickNumber(e: FxOf<"tick">) {
    if (e.amount < 1) {
      return;
    }

    if (e.by === this.localId) {
      this.numbers.add(e.amount, e.x, e.y, "mine", this.nowMs, e.to);
    } else if (e.to === this.localId) {
      this.numbers.add(e.amount, e.x, e.y, "incoming", this.nowMs, e.to);
    }
  }

  /** A cast was stunned out of its wind-up: what it had raised sinks back. */
  castBroken(x: number, y: number) {
    this.spikes.settle(x, y, 3.4);
  }

  /** Drop every floating number and reset the combo. For a hard cut in the
   *  view, or your own death, whose screen sits on top of them. */
  clearNumbers() {
    this.numbers.clear();
  }

  /** An accepted rematch owns a fresh presentation clock, while the loaded
   * materials, fixed pools and audio context remain reusable. */
  resetMatch() {
    this.localHits.length = 0;
    this.toasts.length = 0;
    this.feed.length = 0;
    this.nowMs = 0;
    this.hitsThisFrame = 0;
    this.bestStreak = 0;
    this.heavyThisFrame = false;
    this.lastDeath = null;
    this.clearStage();
    this.clock = 0;
  }

  private clearStage() {
    this.delayed.length = 0;
    this.zoneAnim.clear();
    this.zoneSweepAt = 0;
    this.slowMo = 0;
    this.hardFreeze = 0;
    this.numbers.clear();
    this.pools.clear();
    this.chunks.clear();
    this.spikes.clear();
    this.pillars.clear();
    this.glows.clear();
    this.tails.clear();
    this.stars.clear();
    this.stuck.clear();
    this.swirls.clear();
    this.telegraphs.clear();

    for (const effect of [...this.rings, ...this.domes, ...this.cracks]) {
      effect.life = 0;
      effect.mesh.visible = false;
    }

    for (const effect of this.slashes) {
      effect.life = 0;
      effect.pivot.visible = false;
    }

    for (const piece of this.zonePieces.values()) {
      this.scene.remove(piece.obj);
      piece.ownMat?.dispose();
      piece.ownGeo?.dispose();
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
      c.mesh.geometry.dispose();
      c.mat.dispose();
    }

    this.spikes.dispose();
    this.pillars.dispose();
    this.glows.dispose();
    this.tails.dispose();
    this.stars.dispose();
    this.stuck.dispose();
    this.swirls.dispose();

    for (const [, p] of this.zonePieces) {
      this.scene.remove(p.obj);
      p.ownMat?.dispose();
      p.ownGeo?.dispose();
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

    this.ringPlane.dispose();
    this.jawGeo.dispose();
    this.jawMat.dispose();
    this.cometGeo.dispose();
    this.rockMat.dispose();
  }
}
