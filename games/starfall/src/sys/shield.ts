import type Phaser from "phaser";
import { sfx } from "../audio/sfx.ts";
import type { HostIntents } from "../net/intents.ts";
import { REDUCED_MOTION } from "../render/battle-fx.ts";
import type { FxPool } from "../render/fx-pool.ts";
import { DEATH_HINTS } from "../render/hud-dom.ts";
import type { Layers } from "../render/layers.ts";
import type { TraumaCamera } from "../render/trauma-camera.ts";
import { shipHullPoints } from "../render/vector-shapes.ts";
import type { WorldView } from "../render/world-view.ts";
import { isRival } from "../rivals/rival-id.ts";
import { now as simNow } from "../shared/clock.ts";
import {
  AEGIS_REGEN_DELAY_MS,
  AEGIS_REGEN_MULT,
  BOSS_CONTACT_DMG,
  BULWARK_CONE_DEG,
  BULWARK_FRONT_MULT,
  CONTACT_IFRAME_MS,
  DMG,
  ENEMY_SPECS,
  LANCER_CHARGE_HIT_RADIUS,
  PHASE_COOLDOWN_MS,
  PHASE_COST,
  PHASE_DURATION_MS,
  PHASE_TRIGGER_HIT,
  PVP_DAMAGE_MULT,
  PVP_EXPLOSION_IFRAME_MS,
  PVP_HIT_IFRAME_MS,
  PVP_MAX_SINGLE_HIT,
  PVP_VOLLEY_MS,
  RIVAL_MAX_SINGLE_HIT,
  RAM_ARM_SPEED,
  RAM_ASTEROID_CHIP,
  RAM_ASTEROID_DESTROY_R,
  RAM_DAMAGE,
  RAM_IMMUNITY_MS,
  RAM_KNOCKBACK,
  RAM_LANCER_DRAIN,
  RAM_PVP_DRAIN,
  RAM_SELF_DRAIN,
  REFLECT_BOUNCE_COST,
  REFLECT_MIN_SHIELD,
  REFLECT_REST_MS,
  PLATE_FRONT_MULT,
  RESPAWN_DELAY_MS,
  SHIELD_LOW_FRACTION,
  SHIELD_MAX,
  SHIELD_MOD_SPECS,
  SHIELD_REGEN_DELAY_MS,
  SHIELD_REGEN_FULL_MS,
  SHIELD_RING_RADIUS,
  SHIELD_RING_TINT,
  SHIP_RADIUS,
  SIPHON_OVERHEAL_DECAY_PER_S,
  SIPHON_OVERHEAL_MAX,
  UFO_RADIUS,
  WEAPONS_SPECIAL,
  POINTS,
  asteroidContactDamage,
  enemyPoints,
  enemyShotHit,
} from "../shared/constants.ts";
import type {
  EnemyKind,
  EnemyShotState,
  PlayerNetState,
  ShieldModKind,
  SharedState,
  Vec,
} from "../shared/constants.ts";
import { TREES, regenWait, shieldMax, shieldRegen } from "../shared/upgrades.ts";
import type { Skill } from "../shared/upgrades.ts";
import type { Link } from "../state/link.ts";
import type { Pilot } from "../state/pilot.ts";
import { beamHitSeg } from "./beam.ts";
import type { Beam } from "./beam.ts";
import type { Cargo } from "./cargo.ts";
import { bounceOff } from "./flight.ts";
import { DEG, dist2, segHitsCircle } from "./geometry.ts";
import { gasps } from "./perks.ts";
import type { Progression } from "./progression.ts";
import type { RemoteFire } from "./remote-fire.ts";
import type { ShooterHits } from "./shooter-hits.ts";
import type { Weapons } from "./weapons.ts";

const RAM_ROCK_SPEED = 40;

const FITTED_MODS = [
  ["reflect", "reflect"],
  ["ram", "ram"],
  ["slip", "phase"],
  ["drain", "siphon"],
  ["front", "bulwark"],
] as const satisfies readonly (readonly [Skill, ShieldModKind])[];

/** Scene lookups + the late-built net push the shield needs. */
export interface ShieldHooks {
  myTint: () => number;
  /** Immediate net push on death (PlayerNet is built after the shield). */
  pushMyState: (now: number) => void;
  /** I rammed something: a skill may answer. */
  onRam: (now: number) => void;
}

/** TESLA AURA spec for victim-side adjudication (the RAM pattern: power and
 *  range come from the shared table, not the wire). */
export const TESLA_SPEC = WEAPONS_SPECIAL.find((w) => w.aura);

/** A ship is going fast enough to ram, and built for it. */
export const rams = (st: PlayerNetState) =>
  (st.shieldMod?.kind === "ram" && st.shieldMod.active) ||
  (st.skills.has("ram") && Math.hypot(st.vx, st.vy) > RAM_ARM_SPEED);

export const TESLA_POWER = TESLA_SPEC?.power ?? 0.27;

export const TESLA_RANGE = TESLA_SPEC?.arc?.castRange ?? 120;

export const TESLA_TINT = TESLA_SPEC?.tint ?? 0x00_aa_ff;

/** One shooter's same-frame PvP drains against me, summed before the clamp. */
export interface Volley {
  /** The beams that hit. */
  beams: Beam[];
  beamDrain: number;
  aoeDrain: number;
  anyExploding: boolean;
  anyGlaive: boolean;
  maxPower: number;
  impact: Vec | null;
  reflectAngle: number;
}

/** Hull-contact damage by enemy kind (a charging LANCER is handled by the caller). */
export const hullContactDamage = (kind: EnemyKind) => {
  if (kind === "lancer") {
    return DMG.LANCER_HULL;
  }

  if (kind === "dreadnought") {
    return BOSS_CONTACT_DMG;
  }

  return DMG.ENEMY_HULL;
};

export interface ShieldDeps {
  world: SharedState;
  pilot: Pilot;
  link: Link;
  fx: FxPool;
  layers: Layers;
  trauma: TraumaCamera;
  tweens: Phaser.Tweens.TweenManager;
  scale: Phaser.Scale.ScaleManager;
  hits: ShooterHits;
  weapons: Weapons;
  progress: Progression;
  cargo: Cargo;
  view: WorldView;
  remoteFire: RemoteFire;
  intents: HostIntents;
  hooks: ShieldHooks;
}

/** Victim-side adjudication: every incoming damage source (rocks, hulls, enemy shots, UFO, PvP beams and rams) drains my shield here, with regen, mods (overshield/phase/reflect/bulwark/aegis…) and death. */
export class Shield {
  /** Enemy shots we consumed locally (shield/death), awaiting host removal
   *  (id → time) — stops stale snapshots resurrecting them into the shield. */
  recentConsumedShots = new Map<string, number>();

  shieldHp: number = SHIELD_MAX;

  overHp = 0;

  lastDamageAt = 0;

  regenActive = false;

  private lastShieldLowAt = 0;

  shieldMod: ShieldModKind | null = null;

  shieldModUntil = 0;

  phasedUntil = 0;

  phaseReadyAt = 0;

  private gaspedAt = -Infinity;

  /** Post-contact-drain immunity vs ALL contact sources (rock = one hit). */
  contactIframeUntil = 0;

  /** A shooter's beam can overlap my hull for several frames: brief
   *  per-SHOOTER i-frames after each volley drain (§A.2). */
  pvpIframeUntil = new Map<string, number>();

  private readonly openVolleys = new Map<string, { beams: Beam[]; left: number; until: number }>();

  /** RAM: per-target contact immunity after a hit (id → until). */
  ramImmunity = new Map<string, number>();

  haloFlashUntil = 0;

  siphonPulseUntil = 0;

  /** REPAIR pickup: brief regen-sweep visual on the ring. */
  repairSweepUntil = 0;

  /** 60° white impact arcs at the incoming-damage angle (150ms each). */
  impactArcs: { angle: number; diesAt: number }[] = [];

  deathCause = "";

  /** The ship that brought me down, or null. */
  killedBy: string | null = null;

  deathHint = "";

  private reflectReadyAt = 0;

  private readonly deathCounts = new Map<string, number>();

  private readonly world: SharedState;

  private readonly pilot: Pilot;

  private readonly link: Link;

  private readonly fx: FxPool;

  private readonly layers: Layers;

  private readonly trauma: TraumaCamera;

  private readonly tweens: Phaser.Tweens.TweenManager;

  private readonly scale: Phaser.Scale.ScaleManager;

  private readonly hits: ShooterHits;

  private readonly weapons: Weapons;

  private readonly progress: Progression;

  private readonly cargo: Cargo;

  private readonly view: WorldView;

  private readonly remoteFire: RemoteFire;

  private readonly intents: HostIntents;

  private readonly hooks: ShieldHooks;

  constructor(deps: ShieldDeps) {
    this.world = deps.world;
    this.pilot = deps.pilot;
    this.link = deps.link;
    this.fx = deps.fx;
    this.layers = deps.layers;
    this.trauma = deps.trauma;
    this.tweens = deps.tweens;
    this.scale = deps.scale;
    this.hits = deps.hits;
    this.weapons = deps.weapons;
    this.progress = deps.progress;
    this.cargo = deps.cargo;
    this.view = deps.view;
    this.remoteFire = deps.remoteFire;
    this.intents = deps.intents;
    this.hooks = deps.hooks;
  }

  /** A full shield, with what JUGGERNAUT skills add. */
  get max() {
    return shieldMax(this.pilot.skills);
  }

  /** As far past full as SIPHON heals. */
  get overhealMax() {
    return this.max + SIPHON_OVERHEAL_MAX - SHIELD_MAX;
  }

  /** A shield mod works on me: picked up, or bought as a skill. */
  wears(kind: ShieldModKind) {
    return (
      this.shieldMod === kind ||
      FITTED_MODS.some(([skill, mod]) => mod === kind && this.pilot.skills.has(skill))
    );
  }

  private fittedMod() {
    return FITTED_MODS.find(([skill]) => this.pilot.skills.has(skill))?.[1] ?? null;
  }

  /** Fast enough to ram, with the pickup or the hull for it. */
  ramArmed() {
    return this.wears("ram") && Math.hypot(this.pilot.shipVX, this.pilot.shipVY) > RAM_ARM_SPEED;
  }

  /** Flying hard enough to go through rock. A ship built for it needs far less
   *  of a run-up than the RAM pickup does. */
  ramsRock(thrusting: boolean) {
    const { shipVX, shipVY, skills } = this.pilot;
    const speed = Math.hypot(shipVX, shipVY);

    return (
      (this.shieldMod === "ram" && speed > RAM_ARM_SPEED) ||
      (skills.has("breach") && (thrusting || speed > RAM_ROCK_SPEED))
    );
  }

  private reflectArmed() {
    if (this.shieldHp <= REFLECT_MIN_SHIELD) {
      return false;
    }

    return (
      this.shieldMod === "reflect" ||
      (this.pilot.skills.has("reflect") && simNow() >= this.reflectReadyAt)
    );
  }

  private shieldHitFx(now: number, impactX: number, impactY: number, amount: number) {
    this.haloFlashUntil = now + 80;
    const ang = Math.atan2(impactY - this.pilot.shipY, impactX - this.pilot.shipX);
    this.impactArcs.push({ angle: ang, diesAt: now + 150 });
    this.fx.battle.burst(
      this.pilot.shipX + Math.cos(ang) * SHIELD_RING_RADIUS,
      this.pilot.shipY + Math.sin(ang) * SHIELD_RING_RADIUS,
      27,
      SHIELD_RING_TINT,
      "impact",
      ang,
      "important",
    );
    this.fx.sparks(impactX, impactY, 8, SHIELD_RING_TINT, {
      angleMax: ang / DEG + 22.5,
      angleMin: ang / DEG - 22.5,
      importance: "important",
      lifeMax: 250,
      lifeMin: 150,
      scale: 0.6 * this.view.hullGlow(),
    });
    const fraction = Math.max(0, Math.min(1, this.shieldHp / this.max));
    sfx.play("shield_hit", { rate: 0.85 + 0.3 * fraction });
    this.trauma.add(amount >= 40 ? 0.25 : 0.12);
  }

  private shieldBreakFx(now: number) {
    this.haloFlashUntil = now + 80;
    this.fx.ring(
      this.pilot.shipX,
      this.pilot.shipY,
      SHIELD_RING_RADIUS,
      40,
      300,
      SHIELD_RING_TINT,
      0.7,
      "important",
    );
    this.trauma.add(0.3);
  }

  /**
   * The one drain pipeline (§A): every damage source lands here. Runs the
   * PHASE auto-blink, drains the OVERSHIELD bonus first, stamps the regen
   * clock, drives ring FX + low-shield trauma, and dies at ≤0 — the killing
   * blow's cause is what the overlay names.
   */
  applyDamage(
    amount: number,
    fromX: number,
    fromY: number,
    cause: string,
    killerId: string | null,
    now: number,
  ) {
    if (!this.pilot.alive) {
      return "dead";
    }

    if (
      this.wears("phase") &&
      now >= this.phaseReadyAt &&
      (amount >= PHASE_TRIGGER_HIT || amount >= this.shieldHp + this.overHp)
    ) {
      this.phasedUntil = now + PHASE_DURATION_MS;
      this.phaseReadyAt = now + PHASE_COOLDOWN_MS;

      if (!this.pilot.skills.has("slip")) {
        this.shieldHp -= Math.min(PHASE_COST, Math.max(0, this.shieldHp - 1));
      }

      this.lastDamageAt = now;
      this.pilot.foughtAt = now;
      this.regenActive = false;
      this.shieldBreakFx(now);
      this.fx.hullUpgrade(
        this.pilot.shipX,
        this.pilot.shipY,
        shipHullPoints(),
        this.pilot.shipAngle,
        "PHASED",
      );
      sfx.play("shield_break", { gain: 0.6, rate: 1.25 });

      return "phased";
    }

    let mitigated = amount;

    if (this.wears("bulwark")) {
      let rel =
        Math.atan2(fromY - this.pilot.shipY, fromX - this.pilot.shipX) - this.pilot.shipAngle;

      rel = Math.atan2(Math.sin(rel), Math.cos(rel));

      if (Math.abs(rel) <= ((BULWARK_CONE_DEG / 2) * Math.PI) / 180) {
        mitigated *= this.shieldMod === "bulwark" ? BULWARK_FRONT_MULT : PLATE_FRONT_MULT;
        this.plateFx();
      }
    }

    const wasLow = this.shieldHp < this.max * SHIELD_LOW_FRACTION;
    let rest = mitigated;

    if (this.overHp > 0) {
      const fromOver = Math.min(this.overHp, rest);
      this.overHp -= fromOver;
      rest -= fromOver;
    }

    this.shieldHp -= rest;
    this.lastDamageAt = now;
    this.pilot.foughtAt = now;
    this.regenActive = false;

    if (this.shieldHp <= 0 && this.link.trailer?.deathless === true) {
      this.shieldHp = 1;
    }

    if (this.shieldHp <= 0) {
      this.die(now, killerId, cause);

      return "dead";
    }

    this.shieldHitFx(now, fromX, fromY, amount);
    this.gasp(now);

    if (!wasLow && this.shieldHp < this.max * SHIELD_LOW_FRACTION) {
      this.trauma.add(0.15);
    }

    return "drained";
  }

  private gasp(now: number) {
    if (!gasps(this.pilot, this.shieldHp + this.overHp, this.gaspedAt, now)) {
      return;
    }

    this.gaspedAt = now;
    this.fx.vanish(this.pilot.shipX, this.pilot.shipY, TREES.raider.tint);
    sfx.play("shield_break", { gain: 0.6, priority: "local", rate: 1.5 });
  }

  private plateFx() {
    const { shipAngle, shipX, shipY } = this.pilot;
    const facing = shipAngle / DEG;
    const { tint } = SHIELD_MOD_SPECS.bulwark;

    for (const side of [-0.6, 0, 0.6]) {
      const at = shipAngle + side;
      this.fx.sparks(shipX + Math.cos(at) * 22, shipY + Math.sin(at) * 22, 5, tint, {
        angleMax: facing + 80,
        angleMin: facing - 80,
        importance: "important",
        lifeMax: 320,
        lifeMin: 160,
        speedMax: 240,
        speedMin: 80,
      });
    }

    sfx.play("shield_hit", { gain: 0.5, priority: "local", rate: 0.7 });
  }

  /** Base regen (Halo grammar) + overheal decay + mod/booster expiry. */
  tickShield(now: number, dt: number) {
    if (this.shieldMod && now >= this.shieldModUntil) {
      this.shieldMod = null;
      this.overHp = 0;
    }

    for (const [kind, until] of this.pilot.boosts) {
      if (now >= until) {
        this.pilot.boosts.delete(kind);
      }
    }

    if (!this.pilot.alive) {
      return;
    }

    if (this.shieldHp > this.max) {
      this.shieldHp = Math.max(this.max, this.shieldHp - SIPHON_OVERHEAL_DECAY_PER_S * dt);
    }

    const wait = this.shieldMod === "aegis" ? AEGIS_REGEN_DELAY_MS : SHIELD_REGEN_DELAY_MS;
    const delay = wait * regenWait(this.pilot.skills);

    if (this.shieldHp < this.max && now - this.lastDamageAt >= delay) {
      if (!this.regenActive) {
        this.regenActive = true;
        sfx.play("shield_regen");
      }

      const rate =
        (this.max / (SHIELD_REGEN_FULL_MS / 1000)) *
        shieldRegen(this.pilot.skills) *
        (this.shieldMod === "aegis" ? AEGIS_REGEN_MULT : 1);

      this.shieldHp = Math.min(this.max, this.shieldHp + rate * dt);

      if (this.shieldHp >= this.max) {
        this.regenActive = false;
      }
    } else if (this.shieldHp >= this.max) {
      this.regenActive = false;
    }

    if (
      this.shieldHp > 0 &&
      this.shieldHp < this.max * SHIELD_LOW_FRACTION &&
      !this.regenActive &&
      now - this.lastShieldLowAt >= 1200
    ) {
      this.lastShieldLowAt = now;
      sfx.play("shield_low");
    }
  }

  private consumeShot(shot: EnemyShotState) {
    const idx = this.world.enemyShots.findIndex((s) => s.id === shot.id);

    if (idx !== -1) {
      this.world.enemyShots.splice(idx, 1);
    }

    this.recentConsumedShots.set(shot.id, simNow());
    this.intents.shotConsumed(shot.id);
  }

  private fireReflectBeam(angle: number, now: number) {
    this.reflectReadyAt = now + REFLECT_REST_MS;
    this.weapons.fireBolt("reflect", { x: this.pilot.shipX, y: this.pilot.shipY }, angle, now);
  }

  /** Full shield, no mod, no pending immunity: a run rebuilt from nothing (the playtest seed hook). */
  restart() {
    this.recentConsumedShots.clear();
    this.shieldHp = this.max;
    this.overHp = 0;
    this.lastDamageAt = 0;
    this.regenActive = false;
    this.shieldMod = null;
    this.shieldModUntil = 0;
    this.phasedUntil = 0;
    this.phaseReadyAt = 0;
    this.gaspedAt = -Infinity;
    this.openVolleys.clear();
    this.contactIframeUntil = 0;
    this.ramImmunity.clear();
    this.impactArcs = [];
  }

  detectIncomingDamage(now: number, dt: number) {
    if (!this.pilot.alive || !this.pilot.spawned) {
      return;
    }

    if (now < this.phasedUntil) {
      return;
    }

    if (now < this.pilot.invulnUntil) {
      return;
    }

    if (!this.asteroidContactDamage(now) || !this.pilot.alive) {
      return;
    }

    if (!this.enemyContactDamage(now) || !this.pilot.alive) {
      return;
    }

    if (!this.enemyShotDamage(now, dt) || !this.pilot.alive) {
      return;
    }

    if (!this.ufoContactDamage(now) || !this.pilot.alive) {
      return;
    }

    this.playerDamage(now);
  }

  private asteroidContactDamage(now: number) {
    for (const a of this.world.asteroids) {
      if (dist2(a.x, a.y, this.pilot.shipX, this.pilot.shipY) > a.radius * a.radius) {
        continue;
      }

      if (this.ramArmed()) {
        const imm = this.ramImmunity.get(a.id);

        if (imm !== undefined && now < imm) {
          continue;
        }

        this.ramImmunity.set(a.id, now + RAM_IMMUNITY_MS);
        this.hooks.onRam(now);

        if (a.radius <= RAM_ASTEROID_DESTROY_R) {
          this.hits.predictKill(a.id, POINTS.ASTEROID_DESTROY, "asteroid", a.x, a.y, now);
          this.intents.asteroidHit(a.id, 1);
          this.fx.sparks(a.x, a.y, 8, SHIELD_MOD_SPECS.ram.tint, {
            lifeMax: 250,
            lifeMin: 150,
          });
          sfx.play("hit_spark");
          this.trauma.add(0.1);
          continue;
        }

        this.progress.addPoints(POINTS.ASTEROID_CHIP);
        this.intents.asteroidHit(a.id, RAM_ASTEROID_CHIP);
        bounceOff(this.pilot, a, 0.6);

        if (this.applyDamage(RAM_SELF_DRAIN, a.x, a.y, "ASTEROID", null, now) !== "drained") {
          return false;
        }

        continue;
      }

      if (now < this.contactIframeUntil) {
        continue;
      }

      const res = this.applyDamage(
        asteroidContactDamage(a.radius),
        a.x,
        a.y,
        "ASTEROID",
        null,
        now,
      );

      if (res !== "drained") {
        return false;
      }

      bounceOff(this.pilot, a, 0.5);
      this.contactIframeUntil = now + CONTACT_IFRAME_MS;
      break;
    }

    return true;
  }

  private enemyContactDamage(now: number) {
    for (const e of this.world.enemies) {
      if (e.graceUntil > now) {
        continue;
      }

      const charging = e.kind === "lancer" && e.chargeUntil > now;
      const r = charging ? LANCER_CHARGE_HIT_RADIUS : ENEMY_SPECS[e.kind].hitRadius;

      if (dist2(e.x, e.y, this.pilot.shipX, this.pilot.shipY) > r * r) {
        continue;
      }

      let nx = e.x - this.pilot.shipX;
      let ny = e.y - this.pilot.shipY;
      const nlen = Math.hypot(nx, ny) || 1;
      nx /= nlen;
      ny /= nlen;

      if (this.ramArmed()) {
        const imm = this.ramImmunity.get(e.id);

        if (imm !== undefined && now < imm) {
          continue;
        }

        this.ramImmunity.set(e.id, now + RAM_IMMUNITY_MS);
        this.hooks.onRam(now);

        if (e.hp - RAM_DAMAGE <= 0) {
          this.hits.predictKill(e.id, enemyPoints(e), "enemy", e.x, e.y, now);
        }

        this.intents.enemyHit(e.id, RAM_DAMAGE, nx * RAM_KNOCKBACK, ny * RAM_KNOCKBACK);
        e.blinkUntil = now + 150;

        if (charging) {
          bounceOff(this.pilot, e, 0.6);
          this.trauma.add(0.3);
        }

        const drain = charging ? RAM_LANCER_DRAIN : RAM_SELF_DRAIN;

        if (this.applyDamage(drain, e.x, e.y, ENEMY_SPECS[e.kind].name, null, now) !== "drained") {
          return false;
        }

        continue;
      }

      if (now < this.contactIframeUntil) {
        continue;
      }

      const amount = charging ? DMG.LANCER_CHARGE : hullContactDamage(e.kind);
      const res = this.applyDamage(amount, e.x, e.y, ENEMY_SPECS[e.kind].name, null, now);

      if (res !== "drained") {
        return false;
      }

      bounceOff(this.pilot, e, 0.5);
      this.intents.enemyHit(e.id, 0, nx * RAM_KNOCKBACK * 0.5, ny * RAM_KNOCKBACK * 0.5);
      this.contactIframeUntil = now + CONTACT_IFRAME_MS;
      break;
    }

    return true;
  }

  private enemyShotDamage(now: number, dt: number) {
    for (let i = this.world.enemyShots.length - 1; i >= 0; i -= 1) {
      const s = this.world.enemyShots[i];

      if (!s || this.recentConsumedShots.has(s.id)) {
        continue;
      }

      const hit = segHitsCircle(
        s.x - s.vx * dt,
        s.y - s.vy * dt,
        s.x,
        s.y,
        this.pilot.shipX,
        this.pilot.shipY,
        SHIP_RADIUS,
      );

      if (!hit) {
        continue;
      }

      const { cause, dmg } = enemyShotHit(Math.hypot(s.vx, s.vy));
      this.consumeShot(s);

      if (this.reflectArmed()) {
        this.fireReflectBeam(Math.atan2(-s.vy, -s.vx), now);

        if (this.applyDamage(REFLECT_BOUNCE_COST, s.x, s.y, cause, null, now) !== "drained") {
          return false;
        }

        continue;
      }

      const res = this.applyDamage(dmg, s.x, s.y, cause, null, now);

      if (res !== "drained") {
        return false;
      }
    }

    return true;
  }

  private ufoContactDamage(now: number) {
    const u = this.world.ufo;

    if (!u || dist2(u.x, u.y, this.pilot.shipX, this.pilot.shipY) > UFO_RADIUS * UFO_RADIUS) {
      return true;
    }

    if (this.ramArmed()) {
      const imm = this.ramImmunity.get(u.id);

      if (imm === undefined || now >= imm) {
        this.ramImmunity.set(u.id, now + RAM_IMMUNITY_MS);
        this.hooks.onRam(now);

        if (u.hp - RAM_DAMAGE <= 0) {
          this.hits.predictKill(u.id, POINTS.UFO_DESTROY, "ufo", u.x, u.y, now);
        }

        this.intents.ufoHit(RAM_DAMAGE / 100);

        if (this.applyDamage(RAM_SELF_DRAIN, u.x, u.y, "UFO", null, now) !== "drained") {
          return false;
        }
      }
    } else if (now >= this.contactIframeUntil) {
      const res = this.applyDamage(DMG.UFO_HULL, u.x, u.y, "UFO", null, now);

      if (res !== "drained") {
        return false;
      }

      bounceOff(this.pilot, u, 0.5);
      this.contactIframeUntil = now + CONTACT_IFRAME_MS;
    }

    return true;
  }

  private playerDamage(now: number) {
    const { myId } = this.link;

    for (const [id, st] of this.link.peerStates) {
      if (id === myId) {
        continue;
      }

      if (!st || !st.alive) {
        continue;
      }

      if (!this.playerRamDamage(id, st, now)) {
        return;
      }

      if (!this.playerVolleyDamage(id, st, now)) {
        return;
      }
    }
  }

  private playerRamDamage(id: string, st: PlayerNetState, now: number) {
    const contact2 = SHIP_RADIUS * 2 * (SHIP_RADIUS * 2);
    const touching = dist2(st.x, st.y, this.pilot.shipX, this.pilot.shipY) <= contact2;

    if (touching && rams(st) && !st.invuln && now >= this.contactIframeUntil) {
      const res = this.applyDamage(RAM_PVP_DRAIN, st.x, st.y, "PLAYER", id, now);

      if (res !== "drained") {
        return false;
      }

      bounceOff(this.pilot, st, 0.5);
      this.contactIframeUntil = now + CONTACT_IFRAME_MS;
    }

    if (touching && this.ramArmed()) {
      const imm = this.ramImmunity.get(id);

      if (imm === undefined || now >= imm) {
        this.ramImmunity.set(id, now + RAM_IMMUNITY_MS);
        this.hooks.onRam(now);

        if (this.applyDamage(RAM_SELF_DRAIN, st.x, st.y, "PLAYER", id, now) !== "drained") {
          return false;
        }
      }
    }

    return true;
  }

  private landing(id: string, now: number) {
    const open = this.openVolleys.get(id);

    return open && open.left > 0 && now < open.until ? open : null;
  }

  private openVolley(id: string, heavy: boolean, now: number) {
    const open = {
      beams: new Array<Beam>(),
      left: isRival(id) ? RIVAL_MAX_SINGLE_HIT : PVP_MAX_SINGLE_HIT,
      until: heavy ? 0 : now + PVP_VOLLEY_MS,
    };

    this.pvpIframeUntil.set(id, now + (heavy ? PVP_EXPLOSION_IFRAME_MS : PVP_HIT_IFRAME_MS));
    this.openVolleys.set(id, open);

    return open;
  }

  private playerVolleyDamage(id: string, st: PlayerNetState, now: number) {
    const spared = now < (this.pvpIframeUntil.get(id) ?? 0);
    const landing = spared ? this.landing(id, now) : null;

    if (spared && !landing) {
      return true;
    }

    const flown = this.remoteFire.beamsOf(id);

    const volley = landing
      ? this.collectVolley(
          { ...st, tesla: false },
          flown.filter((b) => !b.exploding && !landing.beams.includes(b)),
        )
      : this.collectVolley(st, flown);

    if (!volley.impact) {
      return true;
    }

    const heavy = volley.anyExploding || volley.anyGlaive || volley.maxPower >= 0.9;

    if (landing && heavy) {
      return true;
    }

    const open = landing ?? this.openVolley(id, heavy, now);
    open.beams.push(...volley.beams);
    let { beamDrain } = volley;

    if (beamDrain > 0 && this.reflectArmed()) {
      this.fireReflectBeam(volley.reflectAngle, now);
      beamDrain = REFLECT_BOUNCE_COST;
    }

    const total = Math.min(open.left, beamDrain + volley.aoeDrain);
    open.left -= total;
    const res = this.applyDamage(total, volley.impact.x, volley.impact.y, "PLAYER", id, now);

    if (res === "drained" && st.skills.has("steal")) {
      this.cargo.knock(st, now);
    }

    return res === "drained";
  }

  private collectVolley(st: PlayerNetState, beams: readonly Beam[]) {
    const v: Volley = {
      anyExploding: false,
      anyGlaive: false,
      aoeDrain: 0,
      beamDrain: 0,
      beams: [],
      impact: null,
      maxPower: 0,
      reflectAngle: 0,
    };

    if (
      st.tesla &&
      dist2(st.x, st.y, this.pilot.shipX, this.pilot.shipY) <= TESLA_RANGE * TESLA_RANGE
    ) {
      v.beamDrain += TESLA_POWER * 100 * PVP_DAMAGE_MULT;
      v.maxPower = Math.max(v.maxPower, TESLA_POWER);
      v.impact = { x: st.x, y: st.y };
      v.reflectAngle = Math.atan2(st.y - this.pilot.shipY, st.x - this.pilot.shipX);
    }

    for (const b of beams) {
      if (b.vanished || b.fizzle || (b.mine && !b.exploding)) {
        continue;
      }

      if (b.weapon.singularity && !b.exploding) {
        continue;
      }

      if (b.weapon.aura) {
        continue;
      }

      const chainSeg = beamHitSeg(b, this.pilot.shipX, this.pilot.shipY);

      if (chainSeg === null) {
        continue;
      }

      v.beams.push(b);
      const { power } = b.weapon;
      v.maxPower = Math.max(v.maxPower, power);
      const hopMult = b.chain ? (b.weapon.arc?.falloff ?? 1) ** chainSeg : 1;
      const drain = power * 100 * PVP_DAMAGE_MULT * hopMult;

      if (b.exploding) {
        v.aoeDrain += drain;
        v.anyExploding = true;
      } else {
        if (b.glaive) {
          v.anyGlaive = true;
        }

        v.beamDrain += drain;
        v.reflectAngle = Math.atan2(b.tail.y - b.head.y, b.tail.x - b.head.x);
      }

      v.impact ??= b.exploding ? { ...b.head } : { ...b.tail };
    }

    return v;
  }

  die(now: number, killerId: string | null, cause: string) {
    this.fx.battle.burst(
      this.pilot.shipX,
      this.pilot.shipY,
      110,
      this.hooks.myTint(),
      "death",
      this.pilot.shipAngle,
      "important",
    );
    this.view.splinterBurst(this.pilot.shipX, this.pilot.shipY, 50, 30, now);
    this.fx.shatter(
      this.pilot.shipX,
      this.pilot.shipY,
      shipHullPoints(),
      this.pilot.shipAngle,
      this.hooks.myTint(),
      "important",
    );
    this.fx.ring(this.pilot.shipX, this.pilot.shipY, 10, 90, 400, 0xff_ff_ff, 0.7, "important");
    this.screenFlash();
    this.trauma.add(0.55);
    sfx.play("shield_break");
    sfx.play("player_death");
    this.pilot.alive = false;
    this.pilot.respawnAt = now + RESPAWN_DELAY_MS;
    this.pilot.invulnUntil = 0;
    this.weapons.beams = [];
    this.weapons.sentry = null;
    this.cargo.spill(now);
    this.pilot.specialBase = null;
    this.pilot.weaponUntil = 0;
    this.progress.applyBaseLoadout(now);
    this.shieldHp = 0;
    this.overHp = 0;
    this.shieldMod = null;
    this.shieldModUntil = 0;
    this.pilot.boosts.clear();
    this.weapons.dropCharge();
    this.regenActive = false;
    this.impactArcs = [];
    this.phasedUntil = 0;
    this.progress.streak = 0;
    this.progress.comboTier = 1;
    this.deathCause = cause;
    this.killedBy = killerId;
    const count = (this.deathCounts.get(cause) ?? 0) + 1;
    this.deathCounts.set(cause, count);
    this.deathHint = count >= 3 ? (DEATH_HINTS.get(cause) ?? "") : "";
    const { myId } = this.link;

    if (killerId !== null && killerId !== "" && myId !== null && myId !== "") {
      const news = { cause, killerId, victimId: myId };

      if (isRival(killerId)) {
        this.link.toHost("player_killed", news);
      } else {
        this.link.sendTo(killerId, "player_killed", news);
      }
    }

    this.hooks.pushMyState(now);
  }

  private screenFlash() {
    this.layers.flashRect.setSize(this.scale.width + 8, this.scale.height + 8);
    this.layers.flashRect.setAlpha(REDUCED_MOTION.matches ? 0 : 0.25);
    this.tweens.killTweensOf(this.layers.flashRect);
    this.tweens.add({
      alpha: 0,
      delay: 50,
      duration: 200,
      targets: this.layers.flashRect,
    });
  }

  /** Wire shape of my shield mod: `active` = ram-armed / reflect->40 / phase-ready. */
  shieldModNetState(now: number) {
    const mod = this.shieldMod ?? this.fittedMod();

    if (!mod) {
      return null;
    }

    return {
      active: this.shieldModArmed(mod, now),
      kind: mod,
      phased: now < this.phasedUntil,
    };
  }

  private shieldModArmed(mod: ShieldModKind, now: number) {
    if (mod === "ram") {
      return this.ramArmed();
    }

    if (mod === "reflect") {
      return this.reflectArmed();
    }

    if (mod === "phase") {
      return now >= this.phaseReadyAt;
    }

    return true;
  }
}
