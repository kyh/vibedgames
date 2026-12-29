import * as THREE from "three";
import { CHAMP_BY_ID } from "../data/champions.ts";
import {
  ABILITY_CLIPS,
  TWO_H_SPEED,
  castBlowAt,
  castStrikeMs,
  clipSpeed,
  strikeMs,
  swingClip,
  swingFor,
  swingTime,
} from "../data/clip-timing.ts";
import type { Swing } from "../data/clip-timing.ts";
import { JUMP_MS } from "../data/config.ts";
import { Hop } from "./hop.ts";
import type { DamageType } from "../data/config.ts";
import type { Unit } from "../sim/types.ts";
import { effectiveAttackSpeed, isDisabled, isStealthed } from "../sim/stats.ts";
import { LIVE_SHADOWS } from "./models.ts";
import type { ModelLibrary } from "./models.ts";
import { AnimatedCharacter } from "./animated-character.ts";
import { ringOnTop, showThrough } from "./silhouette.ts";
import { BodyBulk } from "./body-bulk.ts";
import { terrainHeight } from "../data/terrain.ts";
import { CHAMP_FX } from "./fx.ts";
import type { Fx } from "./fx.ts";
import { clothOf, paintBody } from "./body-paint.ts";
import type { BodyPaint } from "./body-paint.ts";
import { StatusFx } from "./status-fx.ts";
import type { PlateAnchor } from "./hud-readability.ts";
import { LOCAL_COLOR } from "./palette.ts";
import { AnimationEvents } from "./animation-events.ts";
import type { AnimationEvent } from "./animation-events.ts";
import { cloneMats, disposeMat } from "./instance-mats.ts";

const SWIPE_COLOR = new Map<string, number>([
  ["blackknight", 0xff_c2_4a],
  ["knight", 0x6a_9a_ff],
  ["rogue", 0xff_70_90],
]);

const CREEP_SWIPE_COLOR = 0x9f_b8_e0;

const MODEL_YAW = 0;

const WEAPON_MOUNT = new Map<string, { rx?: number; ry?: number; rz?: number }>([
  ["bow", { ry: Math.PI }],
  ["paladin_hammer", { ry: Math.PI / 2 }],
]);

const mountWeapon = (obj: THREE.Object3D, name: string) => {
  const m = WEAPON_MOUNT.get(name);

  if (!m) {
    return;
  }

  obj.rotation.set(m.rx ?? 0, m.ry ?? 0, m.rz ?? 0);
};

const ONE_SHOT_MIN_MS = 240;
const ONE_SHOT_CAP_MS = 2500;
const SPIN_LOOP_CLIP = "Melee_2H_Attack_Spinning";

const clipWindowMs = (durSec: number, speed = 1) =>
  Math.min(ONE_SHOT_CAP_MS, Math.max(ONE_SHOT_MIN_MS, (durSec / speed) * 1000));

const HIT_ANIM_MS = 300;
const JUMP_START_CLIP = "Jump_Start";
const JUMP_IDLE_CLIP = "Jump_Idle";
const JUMP_LAND_CLIP = "Jump_Land";
const JUMP_START_MS = 340;
const JUMP_LAND_MS = 340;

const FLASH_WHITE = new THREE.Color(0xff_ff_ff);
const FLASH_RED = new THREE.Color(0xff_3a_34);
const FLASH_WHITE_MS = 55;
const FLASH_MS = 150;
const FLASH_GAP_MS = 380;

const GATHER_COLOR = new Map([
  ["mage", 0xff_8a_2c],
  ["witch", 0x9a_f0_4c],
]);

const OWN_FLASH = 0.7;
const SHADE = 0.88;
const SHADE_EASE = 14;
const BIG_FLASH = 0.7;
const BODY_FLASH = 1;
const HEX_PUFF = 0xc9_9a_f0;
const HEX_IN_MS = 170;
const HEX_OUT_MS = 300;
const HEX_SWAP = 0.4;
const CORPSE_MS = 950;
const CORPSE_SHRINK_MS = 90;
const DUST_LEADS_MS = 130;
const GOLEM_CRACKS_MS = 160;
const GOLEM_CRUMBLES_MS = 520;
const GOLEM_TALL = 6.2;
const GOLEM_HEAVES_S = 0.26;

const popIn = (t: number) => {
  const left = 1 - Math.min(1, Math.max(0, t));

  return Math.max(0.001, 1 - 2.4 * left ** 3 + 1.4 * left ** 2);
};

const jumpPhaseAt: (remain: number, elapsed: number) => "land" | "start" | "idle" = (
  remain,
  elapsed,
) => {
  if (remain <= JUMP_LAND_MS) {
    return "land";
  }

  return elapsed < JUMP_START_MS ? "start" : "idle";
};

export interface ViewMoment {
  spinning: boolean;
  /** Set for the match winner. */
  cheers: boolean;
  /** The match is over: everyone drops what they were doing and faces front. */
  over: boolean;
  /** How far the drawn bodies trail the match clock (ms). */
  trailsMs: number;
}

export interface ViewDef {
  id: string;
  model: string;
  attackType: "melee" | "ranged";
  attackDamageType: DamageType;
  weaponR?: string;
  weaponL?: string;
  rig?: "large";
  scale?: number;
  twoHanded?: boolean;
}

let blobTexCache: THREE.Texture | null = null;

const blobTex = () => {
  if (blobTexCache) {
    return blobTexCache;
  }

  const c = document.createElement("canvas");
  c.height = 64;
  c.width = 64;
  const g = c.getContext("2d");

  if (!g) {
    blobTexCache = new THREE.Texture();

    return blobTexCache;
  }

  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(0,0,0,0.85)");
  grad.addColorStop(0.6, "rgba(0,0,0,0.4)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  blobTexCache = new THREE.CanvasTexture(c);

  return blobTexCache;
};

const locomotion = (u: Unit, twoHanded: boolean) => {
  const speed = Math.hypot(u.vx, u.vy);

  if (speed > u.moveSpeed * 0.55) {
    return "Running_B";
  }

  if (speed > 0.4) {
    return "Walking_A";
  }

  return twoHanded ? "Melee_2H_Idle" : "Idle_B";
};

const attackClip = (def: ViewDef) => {
  if (def.attackType === "ranged") {
    return def.attackDamageType === "magic" ? "Ranged_Magic_Shoot" : "Ranged_Bow_Release";
  }

  if (def.twoHanded === true) {
    return "Melee_2H_Attack_Chop";
  }

  return def.id === "rogue" ? "Melee_1H_Attack_Slice_Diagonal" : "Melee_1H_Attack_Chop";
};

const castClip = (def: ViewDef) => {
  if (def.attackDamageType === "magic") {
    return "Ranged_Magic_Spellcasting";
  }

  return attackClip(def);
};

const DASH_LANES = [
  ["body", 0, 0.95, 0.36],
  ["left", 0.55, 1.45, 0.1],
  ["right", -0.55, 0.5, 0.1],
] as const;

const SMOKE_DASH = [
  ["left", 0.4, 1.3, 0.08],
  ["right", -0.4, 0.7, 0.08],
] as const;

const VENOM = 0x5c_e0_4c;

const SWIPE_LEAD_MS = 70;
const SLOW_BLOW_MS = 340;
const REAR_BACK = 0.3;
const FOLLOW_THROUGH = 0.2;

const leanFor = (now: number, from: number, hit: number) => {
  if (now < hit) {
    return -REAR_BACK * Math.min(1, (now - from) / 90) * Math.min(1, (hit - now) / 60);
  }

  return FOLLOW_THROUGH * Math.max(0, 1 - (now - hit) / 180);
};

const HOLD_LINE_MS = 120;
const SIM_STEP_MS = 34;
const SLAMS = new Set(["blackknight:R", "knight:W"]);

const landsAt = (u: Unit) => {
  if (!SLAMS.has(`${u.champId}:${u.lastCastKey}`)) {
    return u.jumpUntil;
  }

  const blow = u.lastCastAt + castStrikeMs(u.champId, u.lastCastKey);

  return u.jumpUntil - JUMP_MS < blow ? Math.min(u.jumpUntil, blow) : u.jumpUntil;
};

const warnOfSlam = (u: Unit, now: number, fx: Fx | null) => {
  if (u.champId !== "frostgolem" || !u.alive || !fx) {
    return;
  }

  const interval = 1000 / Math.max(0.1, effectiveAttackSpeed(u));
  const windup = strikeMs(swingClip(u.champId, u.swingCount), interval);
  const since = now - u.lastAttackAt;

  if (since >= 0 && since < windup) {
    fx.golemWarns(u, since / windup);
  }
};

export class UnitView {
  readonly group = new THREE.Group();
  private heading = 0;
  private castLands = 0;
  private readonly hovers: boolean;
  private swing: { age: number; at: number; clip: string; landed: boolean; swing: Swing } | null =
    null;
  private readonly platePoint: PlateAnchor = { x: 0, y: 0, z: 0 };
  private readonly plateHeight: number;
  private readonly pose = new THREE.Group();
  private readonly char: AnimatedCharacter;
  private readonly ring: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly ringBase: THREE.Color;
  private readonly def: ViewDef;
  private readonly baseScale: number;
  private deadShown = false;
  private placed = false;
  private wasAlive = true;
  private yaw = 0;
  private groundY = 0;
  private readonly actionEvents = new AnimationEvents();
  private lastHitShown = -1;
  private lastFlinchAt = -1;
  private shaded = 0;
  private landing = 0;
  private flashAt = -9999;
  private corpseGone = false;
  private cheerT = 0;
  private jumpPhase = "";
  private oneShotUntil = 0;
  private deadAt = -1;
  private readonly hop = new Hop();
  private lastDustAt = 0;
  private hitIdx = 0;
  private recoilX = 0;
  private recoilZ = 0;
  private readonly weapons: THREE.Object3D[] = [];
  private readonly mats: THREE.MeshStandardMaterial[] = [];
  private readonly weaponMats: THREE.MeshStandardMaterial[] = [];
  private swipe: { at: number; clip: string } | null = null;
  private deadFor = 0;
  private readonly blob: THREE.Mesh;
  private readonly paint: BodyPaint;
  private readonly weaponPaint: BodyPaint;
  private statusFx: StatusFx | null = null;
  private prevHop = 0;
  private squash = 0;
  private blow: { from: number; hit: number } | null = null;
  private wasDashing = false;
  private lastDashDustAt = 0;
  private lastUltMoteAt = 0;
  private spawnClipPending = false;
  private mushroom: THREE.Object3D | null = null;
  private mushScale = 1;
  private hexShown = false;
  private morph = 0;
  private posed = false;
  private wasHidden = false;

  private measured: BodyBulk | null = null;

  private readonly scene: THREE.Scene;
  private readonly lib: ModelLibrary;
  private readonly color: number;
  private readonly isLocal: boolean;
  private readonly isCreep: boolean;
  private readonly identity: { champId: string; team: string };

  /** The body's bulk in its present pose, in the world. */
  bulk() {
    this.measured ??= new BodyBulk(this.char.root);

    return this.measured.lumps();
  }

  constructor(
    scene: THREE.Scene,
    lib: ModelLibrary,
    def: ViewDef,
    color: number,
    isLocal: boolean,
    isCreep: boolean,
    identity: { champId: string; team: string },
  ) {
    this.scene = scene;
    this.lib = lib;
    this.color = color;
    this.isLocal = isLocal;
    this.isCreep = isCreep;
    this.hovers = CHAMP_BY_ID[def.id]?.abilities.JUMP.values.air !== undefined;
    this.identity = identity;
    this.def = def;
    this.baseScale = def.scale ?? 1;
    this.char = new AnimatedCharacter(lib, def.model, def.rig === "large" ? "Large/" : "");
    this.char.root.scale.setScalar(this.baseScale);
    this.group.add(this.pose);
    this.pose.add(this.char.root);
    this.char.root.updateWorldMatrix(true, true);
    const bodyBounds = new THREE.Box3().setFromObject(this.char.root);
    this.plateHeight = Math.max(0.8, Number.isFinite(bodyBounds.max.y) ? bodyBounds.max.y : 1.4);

    this.mats = cloneMats(this.char.root);

    if (def.weaponR !== undefined && def.weaponR !== "") {
      this.mountHand(def.weaponR, "handslot.r");
    }

    if (def.weaponL !== undefined && def.weaponL !== "") {
      this.mountHand(def.weaponL, "handslot.l");
    }

    const ringColor = isLocal ? LOCAL_COLOR : color;
    this.paint = paintBody(this.mats, {
      cloth: clothOf(this.char.root),
      color: ringColor,
    });
    this.weaponPaint = paintBody(this.weaponMats);

    const innerR = (isLocal ? 1.15 : 0.7) * this.baseScale;
    const outerR = (isLocal ? 1.35 : 0.95) * this.baseScale;
    this.ringBase = new THREE.Color(ringColor);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      depthWrite: false,
      opacity: isLocal ? 0.55 : 0.6,
      side: THREE.DoubleSide,
      transparent: true,
    });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(innerR, outerR, 48), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.1;
    this.group.add(this.ring);

    if (isLocal) {
      showThrough(this.char.root);
      ringOnTop(this.ring, this.ringMat);
    }

    this.blob = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 20),
      new THREE.MeshBasicMaterial({
        color: 0x00_00_00,
        depthWrite: false,
        map: blobTex(),
        opacity: LIVE_SHADOWS ? 0.24 : 0.42,
        transparent: true,
      }),
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.renderOrder = -0.5;
    this.scene.add(this.blob);

    this.char.play("Idle_B", { fade: 0 });
    this.spawnClipPending = true;
  }

  private mountHand(name: string, bone: string) {
    const w = this.lib.instance(name);
    mountWeapon(w, name);

    if (this.char.attach(w, bone)) {
      this.weapons.push(w);
      this.weaponMats.push(...cloneMats(w));
    }
  }

  matches(u: Unit, isLocal: boolean) {
    return (
      this.identity.champId === u.champId &&
      this.identity.team === u.team &&
      this.isLocal === isLocal
    );
  }

  update(u: Unit, now: number, dt: number, fx: Fx | null, opts: ViewMoment) {
    const { cheers, over, spinning, trailsMs } = opts;
    const respawned = u.alive && !this.wasAlive;
    const jumped = (u.x - this.group.position.x) ** 2 + (u.y - this.group.position.z) ** 2 > 36;

    const hopY = u.alive ? this.hop.at(landsAt(u), now - trailsMs) : this.hop.fall(now - trailsMs);

    const groundY = terrainHeight(u.x, u.y);
    this.heading = (over ? Math.atan2(u.aimX, u.aimY) : this.headingOf(u, now, fx)) + MODEL_YAW;
    this.place(u, dt, respawned || jumped || (over && !this.posed), hopY, groundY);
    this.pose.rotation.x = this.blow ? leanFor(now, this.blow.from, this.blow.hit) : 0;
    this.wasAlive = u.alive;

    if (!u.alive) {
      this.updateDead(u, now, dt, fx);

      return;
    }

    this.revive();
    this.playSpawnClips(u, now, fx, respawned && !over);

    if (over && !this.posed) {
      this.dropHex();
      this.wasHidden = false;
    }

    this.updateHex(u, now, dt, fx);

    this.playEventOneShots(u, now, fx);
    this.breakCast(u, now, fx);

    if (over) {
      this.standDown();

      if (!this.posed) {
        this.char.play(locomotion(u, this.def.twoHanded ?? false), { fade: 0 });
      }
    }

    this.posed = over;

    this.driveSwing(now, dt);
    this.playHitFlinch(u, now, spinning, respawned || jumped);

    if (cheers) {
      this.cheer(dt);
    } else {
      this.playBaseClip(u, now, spinning);
    }

    this.char.update(dt);

    this.updateSquash(u, dt, fx, hopY);
    this.updateDashFx(u, now, fx);

    if (fx) {
      this.updateFootDust(u, now, fx);
    }

    if (this.isLocal) {
      this.updateUltRing(u, now, fx);
    }

    this.updateHitGlow(u, now);
    this.updateShade(u, dt);
    this.updateStatusFx(u, now, dt, fx);
    warnOfSlam(u, now, fx);
    this.drawSwipe(u, now, fx);
  }

  private updateFootDust(u: Unit, now: number, fx: Fx) {
    const spd = Math.hypot(u.vx, u.vy);

    if (spd > u.moveSpeed * 0.55 && u.jumpUntil <= now && now - this.lastDustAt > 170) {
      this.lastDustAt = now;
      fx.footDust(u.x, u.y, -u.vx, -u.vy);
    }
  }

  private updateHitGlow(u: Unit, now: number) {
    if (u.lastHitAt === 0) {
      this.flashAt = -FLASH_MS;
    } else if (u.lastHitAt - this.flashAt > FLASH_GAP_MS) {
      this.flashAt = u.lastHitAt;
    }

    const since = now - this.flashAt;
    const color = since < FLASH_WHITE_MS ? FLASH_WHITE : FLASH_RED;
    const fade = since < FLASH_MS ? 1 - Math.max(0, since / FLASH_MS - 0.6) * 2.5 : 0;
    const amount = fade * (this.def.rig === "large" && this.isCreep ? BIG_FLASH : BODY_FLASH);
    const shown = this.isLocal ? amount * OWN_FLASH : amount;
    this.paint.flash(color, shown);
    this.weaponPaint.flash(color, shown);

    for (const m of this.mats) {
      m.emissive.setRGB(0, 0, 0);
    }

    const drawn = this.isGolem() ? 0.1 : 0.35;
    this.glint(u.pendingAttack ? drawn : 0);
  }

  private glint(amount: number) {
    for (const m of this.weaponMats) {
      m.emissive.setRGB(amount, amount, amount);
    }
  }

  private updateShade(u: Unit, dt: number) {
    const wanted = this.isLocal && isStealthed(u) ? SHADE : 0;
    this.shaded += (wanted - this.shaded) * Math.min(1, dt * SHADE_EASE);
    this.paint.shade(this.shaded);
    this.weaponPaint.shade(this.shaded);
  }

  private updateStatusFx(u: Unit, now: number, dt: number, fx: Fx | null) {
    if (fx && !this.statusFx && (u.statuses.length > 0 || u.empowerNext > 0)) {
      this.statusFx = new StatusFx(
        {
          accent: CHAMP_FX.get(this.def.id)?.accent ?? 0x9f_d0_ff,
          bodyMats: this.mats,
          group: this.group,
          height: this.plateHeight,
          isLocal: this.isLocal,
          weaponMats: this.weaponMats,
        },
        fx.pools,
      );
    }

    this.statusFx?.update(u, dt, now);
    const hidden = isStealthed(u);

    if (this.wasHidden && !hidden) {
      fx?.poof(u.x, 0.7, u.y, 6, { color: HEX_PUFF, size: 1.05, speed: 2.6 });
    }

    this.wasHidden = hidden;
  }

  private place(u: Unit, dt: number, snap: boolean, hopY: number, groundY: number) {
    if (!this.placed || snap) {
      this.recoilZ = 0;
      this.recoilX = 0;
      this.pose.position.set(0, 0, 0);
      this.groundY = groundY;
      this.group.position.set(u.x, groundY + hopY, u.y);
      this.yaw = this.heading;
      this.placed = true;
    } else {
      this.group.position.x = u.x;
      this.group.position.z = u.y;
      this.groundY += (groundY - this.groundY) * Math.min(1, 18 * dt);
      this.group.position.y = this.groundY + hopY;
    }

    this.recoilX *= Math.max(0, 1 - dt * 9);
    this.recoilZ *= Math.max(0, 1 - dt * 9);
    this.blob.position.set(u.x, this.groundY + 0.08, u.y);
    this.blob.visible = u.alive;
    this.blob.scale.setScalar(this.baseScale * Math.max(0.45, 1 - hopY * 0.28));

    const turn = this.heading - this.yaw;
    const d = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.yaw += d * Math.min(1, 16 * dt);
    this.group.rotation.y = this.yaw;
    const c = Math.cos(this.yaw);
    const sn = Math.sin(this.yaw);
    this.pose.position.set(
      c * this.recoilX - sn * this.recoilZ,
      0,
      sn * this.recoilX + c * this.recoilZ,
    );
  }

  private dropHex() {
    if (this.hexShown || this.morph > 0) {
      this.setHex(false);
      this.morph = 0;
      this.char.root.visible = true;

      if (this.mushroom) {
        this.mushroom.visible = false;
      }
    }
  }

  private updateDead(u: Unit, now: number, dt: number, fx: Fx | null) {
    this.blow = null;
    this.pose.rotation.x = 0;
    this.recoilZ = 0;
    this.recoilX = 0;
    this.pose.position.set(0, 0, 0);

    this.dropHex();

    if (!this.deadShown) {
      this.char.play("Death_A", { fade: 0.12, loop: false });
      this.glint(0);
      this.deadShown = true;
      this.deadFor = 0;
      this.swipe = null;
      this.deadAt = now;
      this.oneShotUntil = 0;
      const soul = new THREE.Color(this.def.attackDamageType === "magic" ? 0x9a_7b_ff : 0x9f_d0_ff);
      fx?.fountain(u.x, u.y, 12, soul.getHex());
    }

    this.deadFor += dt * 1000;

    if (this.deadFor > FLASH_MS) {
      this.paint.flash(FLASH_WHITE, 0);
      this.weaponPaint.flash(FLASH_WHITE, 0);
    }

    this.ring.visible = false;
    const lain = now - this.deadAt;

    const left = this.isGolem()
      ? Number(lain < GOLEM_CRACKS_MS + GOLEM_CRUMBLES_MS)
      : 1 - Math.max(0, lain - CORPSE_MS) / CORPSE_SHRINK_MS;

    this.pose.scale.setScalar(Math.max(0.001, Math.min(1, left)));

    if (left <= 0) {
      this.pose.visible = false;
    }

    if (this.isGolem()) {
      this.crumble((lain - GOLEM_CRACKS_MS) / GOLEM_CRUMBLES_MS);
    }

    const goes = this.isGolem() ? GOLEM_CRACKS_MS : CORPSE_MS - DUST_LEADS_MS;

    if (lain > goes && !this.corpseGone) {
      this.corpseGone = true;

      if (this.isGolem()) {
        fx?.golemBreaks(u.x, u.y);
      } else {
        const lies = this.heading + Math.PI;
        fx?.bodyDust(u.x + Math.sin(lies) * 0.8, u.y + Math.cos(lies) * 0.8);
      }
    }

    this.statusFx?.update(u, dt, now);
    this.char.update(dt);
  }

  private crumble(t: number) {
    const k = Math.min(1, Math.max(0, t));

    if (k > 0) {
      const shake = Math.sin(k * 70) * 0.09 * (1 - k);
      this.pose.position.set(shake, -GOLEM_TALL * k ** 1.7, shake * 0.6);
    }
  }

  private revive() {
    if (this.deadShown) {
      this.pose.position.set(0, 0, 0);
      this.corpseGone = false;
      this.pose.visible = true;
      this.pose.scale.setScalar(1);
    }

    this.deadShown = false;
    this.ring.visible = true;
  }

  private playSpawnClips(u: Unit, now: number, fx: Fx | null, respawned: boolean) {
    if (respawned && !this.isCreep) {
      fx?.respawnBurst(u.x, u.y, this.isLocal ? LOCAL_COLOR : this.color, this.isLocal);
      this.char.play("Spawn_Air", { fade: 0, loop: false });
      this.oneShotUntil = now + clipWindowMs(this.char.clipDuration("Spawn_Air"));
      this.landing = this.oneShotUntil;
    }

    if (this.spawnClipPending) {
      this.spawnClipPending = false;
      const spawnClip = this.isCreep ? "Skeletons_Awaken_Floor" : "Spawn_Air";
      this.char.play(spawnClip, { fade: 0, loop: false });
      this.oneShotUntil = now + clipWindowMs(this.char.clipDuration(spawnClip));
      this.landing = this.isCreep ? 0 : this.oneShotUntil;
      fx?.dust(u.x, u.y, 4);
    }

    if (this.landing === this.oneShotUntil && now < this.landing && Math.hypot(u.vx, u.vy) > 1) {
      this.landing = 0;
      this.oneShotUntil = now;
    }
  }

  private updateHex(u: Unit, now: number, dt: number, fx: Fx | null) {
    const hexed = u.statuses.some((st) => st.kind === "hex");

    if (hexed !== this.hexShown) {
      this.setHex(hexed);
      fx?.poof(u.x, 0.7, u.y, 7, { color: HEX_PUFF, size: 1.15, speed: 2.6 });
    }

    const step = (dt * 1000) / (hexed ? HEX_IN_MS : HEX_OUT_MS);
    this.morph = Math.min(1, Math.max(0, this.morph + (hexed ? step : -step)));
    this.char.root.visible = this.morph < HEX_SWAP;

    if (this.mushroom) {
      const grown = popIn((this.morph - HEX_SWAP) / (1 - HEX_SWAP));
      const b = Math.sin(now * 0.009);
      this.mushroom.visible = this.morph >= HEX_SWAP;
      this.mushroom.scale.set(
        grown * this.mushScale * (1 - 0.07 * b),
        grown * this.mushScale * (1 + 0.12 * b),
        grown * this.mushScale * (1 - 0.07 * b),
      );
      this.mushroom.position.y = Math.max(0, b) * 0.14;
    }
  }

  private playEventOneShots(u: Unit, now: number, fx: Fx | null) {
    const action = this.actionEvents.observe(u, now);

    if (action?.kind === "cast") {
      this.playCast(u, action);
    } else if (action?.kind === "attack") {
      this.playAttack(u, action, fx);
    }
  }

  private playCast(u: Unit, action: AnimationEvent) {
    const clip =
      (u.lastCastKey ? ABILITY_CLIPS.get(this.def.id)?.[u.lastCastKey] : undefined) ??
      castClip(this.def);

    if (clip === SPIN_LOOP_CLIP) {
      return;
    }

    this.castLands = castBlowAt(u, this.hovers);
    this.playSwing(clip, action, this.castLands - action.at, clipSpeed(clip));
  }

  private playSwing(clip: string, action: AnimationEvent, hitMs: number, rate: number) {
    const swing = swingFor(clip, hitMs, rate);
    const duration = this.char.clipDuration(clip);
    const from = swingTime(swing, action.age);

    if (duration <= 0 || from >= duration) {
      return;
    }

    const ends = (swing.takes + (duration - swing.reach) / swing.after) * 1000;
    const quick = swing.skip > 0 ? 0.03 : 0.05;
    const fade = this.isGolem() ? GOLEM_HEAVES_S : quick;
    this.char.play(clip, { fade, loop: false, offset: from, timeScale: 0 });
    this.oneShotUntil = action.at + Math.min(2500, Math.max(240, ends));
    this.swing = { age: action.age, at: action.at, clip, landed: false, swing };
  }

  /** Drops whatever the body was doing, its status effects included, with no fade. */
  standDown() {
    this.swing = null;
    this.swipe = null;
    this.blow = null;
    this.castLands = 0;
    this.oneShotUntil = 0;
    this.statusFx?.dispose();
    this.statusFx = null;
    this.jumpPhase = "";
  }

  private driveSwing(now: number, dt: number) {
    if (!this.swing || this.swing.landed) {
      return;
    }

    const { at, clip, swing } = this.swing;
    const told = now - at;
    const takes = swing.takes * 1000;
    const landed = told >= takes;
    const smooth = Math.min(takes, told + SIM_STEP_MS, Math.max(told, this.swing.age + dt * 1000));
    this.swing.age = landed ? told : smooth;
    this.char.seek(clip, swingTime(swing, this.swing.age));

    if (landed) {
      this.swing.landed = true;
      this.char.setTimeScale(swing.after);
    }
  }

  private breakCast(u: Unit, now: number, fx: Fx | null) {
    if (now >= this.castLands || !isDisabled(u)) {
      return;
    }

    this.castLands = 0;
    this.lastFlinchAt = now;
    this.oneShotUntil = now + HIT_ANIM_MS;
    this.swing = null;
    this.char.play("Hit_A", { fade: 0.05, loop: false });
    fx?.castBroken(u.x, u.y);
  }

  private headingOf(u: Unit, now: number, fx: Fx | null) {
    const at = u.lastCastAt;
    const key = u.lastCastKey;
    const held = key === "DASH" || key === "JUMP" || key === "" ? undefined : fx?.castHeading(u.id);

    if (!held || now < at || now > castBlowAt(u, this.hovers) + HOLD_LINE_MS) {
      return Math.atan2(u.aimX, u.aimY);
    }

    return Math.atan2(held.dx, held.dy);
  }

  private playAttack(u: Unit, action: AnimationEvent, fx: Fx | null) {
    const ch = this.char;
    const clip = swingClip(this.def.id, u.swingCount);
    const clipDur = ch.clipDuration(clip);
    const rhythm = CHAMP_BY_ID[this.def.id]?.basicRhythm;
    const swing = Math.max(0, u.swingCount - 1);
    const timeMult = rhythm && rhythm.length ? (rhythm[swing % rhythm.length]?.timeMult ?? 1) : 1;
    const intervalMs = (timeMult * 1000) / Math.max(0.1, effectiveAttackSpeed(u));

    const ts =
      clipDur > 0 ? Math.max(clipSpeed(clip), (clipDur * 1000) / intervalMs) : clipSpeed(clip);

    const hitMs = strikeMs(clip, intervalMs);

    if (action.age < clipDur * 1000) {
      this.playSwing(clip, action, hitMs, ts);
      this.swipe = { at: action.at + hitMs - SWIPE_LEAD_MS, clip };
      fx?.attackSound(this.def.id, u.x, u.y, this.isLocal);
      this.coil(u, action.at, hitMs, fx);
    }
  }

  private coil(u: Unit, from: number, takes: number, fx: Fx | null) {
    if (this.isCreep || this.def.attackType !== "melee" || takes < SLOW_BLOW_MS) {
      this.blow = null;

      if (this.def.attackDamageType === "magic") {
        fx?.gather(u, takes, GATHER_COLOR.get(this.def.id) ?? 0x9f_d0_ff);
      }

      return;
    }

    this.blow = { from, hit: from + takes };
    fx?.windupGlint(u, SWIPE_COLOR.get(this.def.id) ?? CREEP_SWIPE_COLOR);
  }

  private playHitFlinch(u: Unit, now: number, spinning: boolean, snapped: boolean) {
    if (u.lastHitAt === this.lastHitShown) {
      return;
    }

    this.lastHitShown = u.lastHitAt;

    if (u.alive && !snapped && now - u.lastHitAt < 180) {
      const magnitude = Math.max(1, Math.hypot(u.lastHitDx, u.lastHitDy));
      this.recoilX = (u.lastHitDx / magnitude) * 0.34;
      this.recoilZ = (u.lastHitDy / magnitude) * 0.34;
    }

    if (
      !spinning &&
      u.alive &&
      now - u.lastHitAt < 180 &&
      now >= this.oneShotUntil &&
      now - this.lastFlinchAt > 420
    ) {
      const flinch = this.hitIdx % 2 ? "Hit_B" : "Hit_A";
      this.hitIdx += 1;
      const fts = Math.max(1, (this.char.clipDuration(flinch) * 1000) / HIT_ANIM_MS);
      this.char.play(flinch, { fade: 0.05, loop: false, timeScale: fts });
      this.oneShotUntil = now + HIT_ANIM_MS;
      this.lastFlinchAt = now;
    }
  }

  private playBaseClip(u: Unit, now: number, spinning: boolean) {
    const ch = this.char;
    const airborne = landsAt(u) > now;

    if (!airborne && this.jumpPhase) {
      this.jumpPhase = "";
    }

    if (now < this.oneShotUntil) {
      return;
    }

    if (airborne) {
      this.playJumpPhase(u, now);
    } else if (spinning) {
      ch.play(SPIN_LOOP_CLIP, { fade: 0.1, loop: true, timeScale: TWO_H_SPEED });
    } else if (now < u.dashUntil) {
      ch.play("Running_B", { fade: 0.1 });
    } else {
      ch.play(locomotion(u, this.def.twoHanded ?? false), { fade: 0.16 });
    }
  }

  private cheer(dt: number) {
    this.char.play("Skeletons_Taunt", { fade: 0.15 });
    this.cheerT += dt;
    this.pose.position.set(0, Math.max(0, Math.sin(this.cheerT * 6.5)) * 0.32, 0);
  }

  private playJumpPhase(u: Unit, now: number) {
    const ch = this.char;
    const remain = u.jumpUntil - now;
    const elapsed = JUMP_MS - remain;
    const phase = jumpPhaseAt(remain, elapsed);

    if (phase === this.jumpPhase) {
      return;
    }

    this.jumpPhase = phase;

    if (phase === "start") {
      ch.play(JUMP_START_CLIP, {
        fade: 0.06,
        loop: false,
        timeScale: Math.max(1, (ch.clipDuration(JUMP_START_CLIP) * 1000) / JUMP_START_MS),
      });
    } else if (phase === "idle") {
      ch.play(JUMP_IDLE_CLIP, { fade: 0.12, loop: true });
    } else {
      ch.play(JUMP_LAND_CLIP, {
        fade: 0.06,
        loop: false,
        timeScale: Math.max(1, (ch.clipDuration(JUMP_LAND_CLIP) * 1000) / JUMP_LAND_MS),
      });
    }
  }

  private updateSquash(u: Unit, dt: number, fx: Fx | null, hopY: number) {
    if (this.prevHop > 0.2 && hopY === 0) {
      this.squash = 1;
      fx?.landJuice(u.x, u.y);
    }

    this.prevHop = hopY;
    this.squash *= Math.max(0, 1 - 9 * dt);
    const bs = this.baseScale * popIn(1 - this.morph / HEX_SWAP);
    this.char.root.scale.set(
      bs * (1 + 0.12 * this.squash),
      bs * (1 - 0.18 * this.squash),
      bs * (1 + 0.12 * this.squash),
    );
  }

  private updateDashFx(u: Unit, now: number, fx: Fx | null) {
    const dashing = now < u.dashUntil;

    if (dashing && fx) {
      const venom = this.def.id === "rogue" && u.lastCastKey === "Q";
      const primary = venom ? VENOM : (CHAMP_FX.get(this.def.id)?.primary ?? 0x9f_d0_ff);

      const speed = Math.hypot(u.dashVx, u.dashVy) || 1;
      const { x, y, z } = this.group.position;

      for (const [lane, side, lift, width] of this.def.id === "rogue" ? SMOKE_DASH : DASH_LANES) {
        fx.tails.follow(
          `${u.id}:${lane}`,
          x - (u.dashVy / speed) * side,
          y + lift,
          z + (u.dashVx / speed) * side,
          { color: primary, life: 0.26, width },
        );
      }

      if (now - this.lastDashDustAt > 80) {
        this.lastDashDustAt = now;
        fx.footDust(u.x, u.y, -u.dashVx, -u.dashVy);
        fx.dashWake(venom ? "venom" : this.def.id, u.x, u.y);
      }
    }

    if (this.wasDashing && !dashing && fx) {
      fx.impactRing(u.x, u.y, CHAMP_FX.get(this.def.id)?.primary ?? 0x9f_d0_ff, 1.6);
    }

    this.wasDashing = dashing;
  }

  private updateUltRing(u: Unit, now: number, fx: Fx | null) {
    const rReady = u.abilities.R.rank >= 1 && u.abilities.R.readyAt <= now;

    if (!rReady) {
      this.ringMat.color.copy(this.ringBase);
      this.ringMat.opacity = 0.55;

      return;
    }

    const pulse = 0.5 + 0.5 * Math.sin(now * 0.0075);
    this.ringMat.color.copy(this.ringBase).multiplyScalar(1 + 0.25 * pulse);
    this.ringMat.opacity = 0.6 + 0.4 * pulse;

    if (fx && now - this.lastUltMoteAt > 500) {
      this.lastUltMoteAt = now;
      fx.mote(
        u.x + (Math.random() - 0.5),
        0.3,
        u.y + (Math.random() - 0.5),
        0xff_d2_4a,
        1.5,
        0.6,
        0.2,
      );
    }
  }

  drawnAt() {
    return this.placed ? { x: this.group.position.x, z: this.group.position.z } : null;
  }

  plateAnchor() {
    this.platePoint.x = this.group.position.x;
    this.platePoint.y =
      this.group.position.y + THREE.MathUtils.lerp(this.plateHeight, 1.2, this.morph) + 0.12;
    this.platePoint.z = this.group.position.z;

    return this.platePoint;
  }

  private setHex(on: boolean) {
    this.hexShown = on;

    if (on && !this.mushroom) {
      const inst = this.lib.instance("mushroom");
      const box = new THREE.Box3().setFromObject(inst);
      const h = Math.max(0.1, box.max.y - box.min.y);
      this.mushScale = 1.2 / h;
      inst.position.y = -box.min.y;
      const pivot = new THREE.Group();
      pivot.add(inst);
      pivot.scale.setScalar(this.mushScale);
      this.pose.add(pivot);
      this.mushroom = pivot;

      if (this.isLocal) {
        showThrough(inst);
      }
    }
  }

  private drawSwipe(u: Unit, now: number, fx: Fx | null) {
    if (this.swipe && isDisabled(u)) {
      this.swipe = null;
      this.blow = null;
      this.oneShotUntil = now;
    }

    if (!this.swipe || now < this.swipe.at) {
      return;
    }

    const { at, clip } = this.swipe;
    this.swipe = null;

    if (now - at < 160 && !this.hexShown && this.def.attackType === "melee" && !this.isGolem()) {
      const up = this.group.position.y - this.groundY;
      fx?.swipe(u, clip, SWIPE_COLOR.get(this.def.id) ?? CREEP_SWIPE_COLOR, up);
    }
  }

  private isGolem() {
    return this.def.id === "frostgolem";
  }

  show(visible: boolean) {
    this.group.visible = visible;
    this.blob.visible &&= visible;
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.group);
    scene.remove(this.blob);
    this.blob.geometry.dispose();
    disposeMat(this.blob.material);

    this.statusFx?.dispose();
    this.char.dispose();

    for (const m of this.mats) {
      m.dispose();
    }

    for (const m of this.weaponMats) {
      m.dispose();
    }

    this.ring.geometry.dispose();
    this.ringMat.dispose();
  }
}
