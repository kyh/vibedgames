import { isRival } from "../rivals/rival-id.ts";
import type Phaser from "phaser";
import { sfx } from "../audio/sfx.ts";
import type { PlayOpts } from "../audio/sfx.ts";
import { weaponSound } from "../audio/weapon-sound.ts";
import {
  FIRE_CRATER,
  FIRE_QUAKE,
  FIRE_REFLECT,
  FIRE_SHRAPNEL,
  FIRE_TURRET,
  encodeFire,
  weaponCode,
} from "../net/fire-wire.ts";
import type { HostIntents } from "../net/intents.ts";
import { weaponLook } from "../render/combat-visuals.ts";
import type { WeaponLook } from "../render/combat-visuals.ts";
import type { FxPool } from "../render/fx-pool.ts";
import type { TraumaCamera } from "../render/trauma-camera.ts";
import type { WorldView } from "../render/world-view.ts";
import { now as simNow } from "../shared/clock.ts";
import {
  ARC_CAST_CONE_DEG,
  ARC_FIZZLE_LEN,
  ARC_RENDER_MS,
  HOMING_LOCK_CONE_DEG,
  OVERDRIVE_RATE_MULT,
  SENTRY_FIRE_MS,
  SENTRY_LIFETIME_MS,
  SENTRY_RANGE,
  SHIP_RADIUS,
  TWIN_ORBIT_DEG_PER_S,
  WEAPONS_SPECIAL,
  POINTS,
  asteroidDestroyedBy,
  enemyPoints,
  PVP_DAMAGE_MULT,
  exposed,
} from "../shared/constants.ts";
import type { SharedState, Vec, Weapon, PlayerNetState } from "../shared/constants.ts";
import { BARE_GUNS, SPIN_MS, chargeMs, gunsOf, ownGun, spinGap } from "../shared/guns.ts";
import type { Opening } from "../shared/guns.ts";
import { rand } from "../shared/rng.ts";
import { TREES, digBore } from "../shared/upgrades.ts";
import type { Link } from "../state/link.ts";
import type { Pilot } from "../state/pilot.ts";
import { newBeam, targetKey } from "./beam.ts";
import type { Beam, TargetRef } from "./beam.ts";
import type { BeamOwner, BeamSim } from "./beam-sim.ts";
import { DEG, dist2, wrapAngle } from "./geometry.ts";
import { breakCover, opensWith } from "./perks.ts";
import type { Progression } from "./progression.ts";
import { bitePower, rockBite } from "./rock-bite.ts";
import type { Rocks } from "./rocks.ts";
import type { Shield } from "./shield.ts";
import type { ShooterHits } from "./shooter-hits.ts";
import {
  CRATER_WEAPON,
  QUAKE_WEAPON,
  REFLECT_WEAPON,
  SENTRY_WEAPON,
  SHRAPNEL_WEAPON,
  buildVolley,
  isNova,
  twinOrigin,
} from "./volley.ts";
import type { FireSpec } from "./volley.ts";

/** Scene input + late-built collaborators weapons reports into. */
export interface WeaponsHooks {
  /** In a shop: nothing of mine opens fire. */
  docked: () => boolean;
  /** Scene input: is the trigger held this frame. */
  isFiring: () => boolean;
  /** Built after weapons; resolved at call time. */
  hits: () => ShooterHits;
  /** Built after weapons; resolved at call time. */
  shield: () => Shield;
}

/** Transient muzzle flash strokes (1–2 frames), drawn additively. */
export interface MuzzleFlash {
  x: number;
  y: number;
  angle: number;
  size: number;
  tint: number;
  diesAt: number;
  kind: "cross" | "line" | "ring";
}

export const SINGULARITY_TINT = WEAPONS_SPECIAL.find((w) => w.singularity)?.tint ?? 0x7c_3a_ed;

/** TWIN orbit phase — derived from the wall clock with the exact formula
 *  remotes use, so the owner's drone and every remote render agree. */
export const twinAngle = () => (simNow() / 1000) * TWIN_ORBIT_DEG_PER_S * DEG;

/** Muzzle burst radius per weapon family (§9). */
export const muzzleBurstSize = (look: WeaponLook) => {
  if (look === "rail") {
    return 36;
  }

  if (look === "heavy" || look === "scatter") {
    return 25;
  }

  if (look === "rapid" || look === "plasma") {
    return 13;
  }

  return 19;
};

export interface WeaponsDeps {
  world: SharedState;
  pilot: Pilot;
  link: Link;
  fx: FxPool;
  trauma: TraumaCamera;
  clock: Phaser.Time.Clock;
  view: WorldView;
  progress: Progression;
  sim: BeamSim;
  intents: HostIntents;
  rocks: Rocks;
  hooks: WeaponsHooks;
}

const SENTRY_DIG_RANGE = 220;

const ARC_GROUND_RANGE = 240;

const CRATER_GAP_MS = 3000;

const PREY_RANGE = 460;
const PREY_ROCK_RANGE = 170;

const SHRAPNEL_BEAMS_MAX = 160;

const BOLTS = {
  crater: { code: FIRE_CRATER, weapon: CRATER_WEAPON },
  reflect: { code: FIRE_REFLECT, weapon: REFLECT_WEAPON },
  turret: { code: FIRE_TURRET, weapon: SENTRY_WEAPON },
} as const;

/** My arsenal: trigger cadence and windup, every fire mode (pellets, arc, tesla aura, mines, cluster, nova, sentry), and the muzzle feedback. Each trigger pull becomes a FireSpec that builds my beams here and goes out as a `fire` event; flight is the shared BeamSim's. */
export class Weapons {
  shootCooldown = 0;

  beams: Beam[] = [];

  /** RAILGUN charge accumulator, ms (resets on release). */
  windupAcc = 0;

  private chargeAcc = 0;

  private heldMs = 0;

  private craterIn = 0;

  /** SENTRY turret (owner-simulated; remotes place theirs from my SENTRY volleys). */
  sentry: { x: number; y: number; until: number; nextFireAt: number } | null = null;

  muzzleFlashes: MuzzleFlash[] = [];

  /** My beams' owner record for the shared beam simulation. */
  readonly owner: BeamOwner;

  private readonly world: SharedState;

  private readonly pilot: Pilot;

  private readonly link: Link;

  private readonly fx: FxPool;

  private readonly trauma: TraumaCamera;

  private readonly clock: Phaser.Time.Clock;

  private readonly view: WorldView;

  private readonly progress: Progression;

  private readonly sim: BeamSim;

  private readonly intents: HostIntents;

  private readonly rocks: Rocks;

  private readonly hooks: WeaponsHooks;

  constructor(deps: WeaponsDeps) {
    this.world = deps.world;
    this.pilot = deps.pilot;
    this.link = deps.link;
    this.fx = deps.fx;
    this.trauma = deps.trauma;
    this.clock = deps.clock;
    this.view = deps.view;
    this.progress = deps.progress;
    this.sim = deps.sim;
    this.intents = deps.intents;
    this.rocks = deps.rocks;
    this.hooks = deps.hooks;
    const { link, pilot } = deps;
    this.owner = {
      bore: () => digBore(pilot.skills),
      cut: (x, y, radius, power) => {
        this.rocks.cut(x, y, radius, power, simNow());
      },
      hull: () => (pilot.alive ? { x: pilot.shipX, y: pilot.shipY } : null),
      get id() {
        return link.myId;
      },
      local: true,
      pull: (x, y, ms) => {
        this.intents.pull(x, y, ms);
      },
    };
  }

  handleShooting(delta: number, now: number) {
    if (!this.pilot.alive || !this.pilot.spawned) {
      return;
    }

    const rateMult = this.pilot.boosts.has("overdrive") ? OVERDRIVE_RATE_MULT : 1;
    const { skills, weapon } = this.pilot;
    const hurry = rateMult * spinGap(skills, this.heldMs);
    const interval = weapon.intervalMs * hurry;
    this.shootCooldown = Math.max(-interval, this.shootCooldown - delta);

    if (!this.pilot.alive || !this.pilot.spawned || now < this.hooks.shield().phasedUntil) {
      this.windupAcc = 0;

      return;
    }

    if (!this.hooks.isFiring()) {
      this.heldMs = Math.max(0, this.heldMs - delta);
      this.windupAcc = 0;
      this.saveCharge(delta);

      return;
    }

    this.heldMs = Math.min(SPIN_MS, this.heldMs + delta);
    this.lobCraters(delta, now);

    const windupMs = this.pilot.weapon.windupMs * hurry;

    if (windupMs > 0) {
      this.windupAcc = Math.min(windupMs, this.windupAcc + delta);

      if (this.windupAcc < windupMs || this.shootCooldown > 0) {
        return;
      }

      this.windupAcc = 0;
    } else {
      this.windupAcc = 0;

      if (this.shootCooldown > 0) {
        return;
      }
    }

    this.shootCooldown += interval;
    this.fireWeapon(now);
  }

  private get ownGunUp() {
    return this.pilot.specialBase === null;
  }

  /** Let go of any charge being built, a weapon's or OVERCHARGE's. */
  dropCharge() {
    this.windupAcc = 0;
    this.chargeAcc = 0;
    this.heldMs = 0;
  }

  /** Something worth a shot sits ahead: a ship, a rock close by. */
  preyAhead() {
    const { shipAngle, shipX, shipY } = this.pilot;

    const nose = {
      x: shipX + Math.cos(shipAngle) * SHIP_RADIUS,
      y: shipY + Math.sin(shipAngle) * SHIP_RADIUS,
    };

    const face = {
      x: shipX + Math.cos(shipAngle) * PREY_ROCK_RANGE,
      y: shipY + Math.sin(shipAngle) * PREY_ROCK_RANGE,
    };

    return (
      this.acquireHomingTarget(nose, PREY_RANGE) !== null ||
      this.rocks.terrain.trace(nose.x, nose.y, face.x, face.y) !== null
    );
  }

  private saveCharge(delta: number) {
    if (!this.pilot.skills.has("charge") || !this.ownGunUp) {
      this.chargeAcc = 0;

      return;
    }

    const before = this.chargeAcc;
    const full = chargeMs(this.pilot.skills);
    this.chargeAcc = Math.min(full, before + delta);

    if (before < full && this.chargeAcc === full) {
      sfx.play("shield_regen", { gain: 0.5, priority: "local", rate: 1.8 });
      this.fx.converge(this.pilot.shipX, this.pilot.shipY, 8, 34, 220, TREES.gunner.tint);
    }
  }

  private lobCraters(delta: number, now: number) {
    this.craterIn = Math.max(0, this.craterIn - delta);

    if (this.craterIn > 0 || !this.pilot.skills.has("crater")) {
      return;
    }

    this.craterIn = CRATER_GAP_MS;
    const { shipX, shipY, shipAngle } = this.pilot;

    const nose = {
      x: shipX + Math.cos(shipAngle) * SHIP_RADIUS,
      y: shipY + Math.sin(shipAngle) * SHIP_RADIUS,
    };

    this.fireBolt("crater", nose, shipAngle, now);
    this.fx.battle.burst(nose.x, nose.y, 30, CRATER_WEAPON.tint, "muzzle", shipAngle);
    this.kick(4);
    sfx.play("fire_heavy", { gain: 0.8, priority: "local", rate: 0.8 });
  }

  /** 0–1 charge fraction: a windup weapon's, or OVERCHARGE's. */
  windupFrac() {
    if (this.pilot.skills.has("charge") && this.ownGunUp) {
      return this.chargeAcc / chargeMs(this.pilot.skills);
    }

    if (opensWith(this.pilot, false, simNow()) === "ambush") {
      return 1;
    }

    const rateMult = this.pilot.boosts.has("overdrive") ? OVERDRIVE_RATE_MULT : 1;
    const windupMs = this.pilot.weapon.windupMs * rateMult;

    return windupMs > 0 ? Math.min(1, this.windupAcc / windupMs) : 0;
  }

  /** One volley of the current weapon (pellets / arc cast / mine / nova). */
  fireWeapon(now: number) {
    const opening = opensWith(this.pilot, this.chargeAcc >= chargeMs(this.pilot.skills), now);
    breakCover(this.pilot, now);

    const nose = {
      x: this.pilot.shipX + Math.cos(this.pilot.shipAngle) * SHIP_RADIUS,
      y: this.pilot.shipY + Math.sin(this.pilot.shipAngle) * SHIP_RADIUS,
    };

    const w = this.pilot.weapon;
    const { arc } = w;
    let gainScale = 1;

    if (arc && w.aura) {
      if (!this.fireAuraZap(now, arc)) {
        return;
      }
    } else if (arc) {
      if (this.fireArc(now, nose, arc)) {
        gainScale = 0.5;
      }
    } else {
      if (w.sentry) {
        this.placeSentry(now);
      }

      if (w.mine) {
        this.sim.capMines(this.beams);
      }

      this.chargeAcc = 0;
      this.fire(this.volleySpec(now, w, opening));

      if (opening === "ambush") {
        this.fx.battle.burst(nose.x, nose.y, 34, TREES.raider.tint, "muzzle", this.pilot.shipAngle);
        sfx.play("fire_heavy", { gain: 0.7, priority: "local", rate: 1.2 });
      }

      if (isNova(w)) {
        this.fx.battle.burst(
          this.pilot.shipX,
          this.pilot.shipY,
          Math.min(260, (w.explosion?.range ?? 0) * 0.85),
          w.tint,
          "detonation",
          0,
          "important",
        );
      }

      const { cluster } = w;

      if (cluster) {
        for (let i = 1; i < cluster.missiles; i += 1) {
          this.clock.delayedCall(cluster.staggerMs * i, () => {
            if (this.pilot.alive && this.pilot.spawned && !this.hooks.docked()) {
              this.fire(this.volleySpec(simNow(), w));
            }
          });
        }
      }
    }

    this.muzzleFx(nose, now, gainScale);
  }

  private fire(spec: FireSpec) {
    for (const b of buildVolley(spec)) {
      b.mastery = this.link.trailer ? null : this.pilot.mastery.shot(b.weapon.name, spec.t);
      this.beams.push(b);
    }

    this.link.broadcast("fire", encodeFire({ ...spec, t: this.link.serverNow() }));
  }

  private volleySpec(now: number, held: Weapon, opening: Opening = null) {
    const guns = gunsOf(this.pilot.skills, opening);
    const w = opening ? ownGun(guns) : held;
    const { shipX: x, shipY: y, shipAngle: angle } = this.pilot;
    const nose = { x: x + Math.cos(angle) * SHIP_RADIUS, y: y + Math.sin(angle) * SHIP_RADIUS };
    const twin = this.droneOut() ? twinAngle() : null;
    const { homing } = w;

    return {
      angle,
      chain: null,
      code: weaponCode(w),
      guns,
      kind: "volley",
      lock: homing ? this.acquireHomingTarget(nose, homing.acquireRange) : null,
      seed: Math.floor(rand() * 0x1_00_00),
      t: now,
      twin,
      twinLock:
        homing && twin !== null
          ? this.acquireHomingTarget(twinOrigin(x, y, twin), homing.acquireRange)
          : null,
      weapon: w,
      x,
      y,
    } satisfies FireSpec;
  }

  /** Is a drone flying with me: bought, or picked up. */
  droneOut() {
    return this.pilot.boosts.has("twin") || this.pilot.skills.has("drone");
  }

  /** A single bolt that isn't my weapon's volley: a SENTRY turret shot, a
   *  REFLECT return or a DEMOLITION charge. */
  fireBolt(which: keyof typeof BOLTS, origin: Vec, angle: number, now: number) {
    this.fireExtra({ ...BOLTS[which], angle, kind: "bolt", ...origin }, now);
  }

  /** What I destroyed at `at` bursts into bolts that fly on. */
  fireShrapnel(at: Vec, from: TargetRef, now: number) {
    if (this.beams.length > SHRAPNEL_BEAMS_MAX) {
      return;
    }

    this.fireExtra(
      {
        angle: rand() * Math.PI * 2,
        code: FIRE_SHRAPNEL,
        kind: "burst",
        lock: from,
        weapon: SHRAPNEL_WEAPON,
        x: at.x,
        y: at.y,
      },
      now,
    );
    this.fx.ring(at.x, at.y, 6, 44, 180, SHRAPNEL_WEAPON.tint, 0.8);

    if (this.view.onScreen(at.x, at.y)) {
      sfx.play("fire_scatter", { gain: 0.6, rate: 1.1 });
    }
  }

  /** SHOCKWAVE: a blast round my hull. */
  fireQuake(now: number) {
    const { shipAngle: angle, shipX: x, shipY: y } = this.pilot;
    this.fireExtra({ angle, code: FIRE_QUAKE, kind: "volley", weapon: QUAKE_WEAPON, x, y }, now);
    this.fx.battle.burst(x, y, 150, QUAKE_WEAPON.tint, "detonation", 0, "important");
    this.trauma.add(0.18);
    sfx.play("fire_heavy", { gain: 1, priority: "local", rate: 0.6 });
  }

  private fireExtra(
    spec: Pick<FireSpec, "angle" | "code" | "kind" | "weapon" | "x" | "y"> &
      Partial<Pick<FireSpec, "lock">>,
    now: number,
  ) {
    breakCover(this.pilot, now);
    this.fire({
      chain: null,
      guns: BARE_GUNS,
      lock: null,
      seed: 0,
      t: now,
      twin: null,
      twinLock: null,
      ...spec,
    });
  }

  private fireChain(chain: Vec[], now: number) {
    this.fire({
      angle: this.pilot.shipAngle,
      chain,
      code: weaponCode(this.pilot.weapon),
      guns: gunsOf(this.pilot.skills),
      kind: "chain",
      lock: null,
      seed: 0,
      t: now,
      twin: null,
      twinLock: null,
      weapon: this.pilot.weapon,
      x: this.pilot.shipX,
      y: this.pilot.shipY,
    });
  }

  private fireAuraZap(now: number, spec: NonNullable<Weapon["arc"]>) {
    const r2 = spec.castRange * spec.castRange;
    let best: { ref: TargetRef; x: number; y: number } | null = null;
    let bestD = Infinity;

    for (const e of this.world.enemies) {
      const d = dist2(e.x, e.y, this.pilot.shipX, this.pilot.shipY);

      if (d <= r2 && d < bestD && this.sees(this.pilotAt(), e)) {
        bestD = d;
        best = { ref: { id: e.id, kind: "enemy" }, x: e.x, y: e.y };
      }
    }

    const u = this.world.ufo;

    if (u) {
      const d = dist2(u.x, u.y, this.pilot.shipX, this.pilot.shipY);

      if (d <= r2 && d < bestD && this.sees(this.pilotAt(), u)) {
        bestD = d;
        best = { ref: { kind: "ufo" }, x: u.x, y: u.y };
      }
    }

    for (const a of this.world.asteroids) {
      const d = dist2(a.x, a.y, this.pilot.shipX, this.pilot.shipY);

      if (d <= r2 && d < bestD && this.sees(this.pilotAt(), a)) {
        bestD = d;
        best = { ref: { id: a.id, kind: "asteroid" }, x: a.x, y: a.y };
      }
    }

    if (!best) {
      return this.groundBolt(this.pilotAt(), this.nearRock(spec.castRange), now);
    }

    this.applyArcDamage(best.ref, best.x, best.y, this.pilot.weapon.power * 100, now);
    this.fireChain(
      [
        { x: this.pilot.shipX, y: this.pilot.shipY },
        { x: best.x, y: best.y },
      ],
      now,
    );

    return true;
  }

  private pilotAt() {
    return { x: this.pilot.shipX, y: this.pilot.shipY } satisfies Vec;
  }

  private sees(from: Vec, to: Vec) {
    return this.rocks.terrain.clear(from, to);
  }

  private nearRock(reach: number) {
    return this.rocks.terrain.nearestRock(this.pilot.shipX, this.pilot.shipY, reach);
  }

  private groundBolt(from: Vec, rock: Vec | null, now: number) {
    if (!rock) {
      return false;
    }

    const w = this.pilot.weapon;
    this.rocks.cut(rock.x, rock.y, rockBite(w).radius, bitePower(w), now);
    this.fx.battle.burst(rock.x, rock.y, 20, w.tint, "impact", this.pilot.shipAngle);
    this.fx.sparks(rock.x, rock.y, 5, w.tint, { lifeMax: 260, lifeMin: 120 });
    this.fireChain([{ ...from }, rock], now);

    return true;
  }

  private placeSentry(now: number) {
    const prev = this.sentry;
    const moved = !prev || dist2(prev.x, prev.y, this.pilot.shipX, this.pilot.shipY) > 100 * 100;
    this.sentry = {
      nextFireAt: prev?.nextFireAt ?? 0,
      until: now + SENTRY_LIFETIME_MS,
      x: this.pilot.shipX,
      y: this.pilot.shipY,
    };

    if (moved) {
      sfx.play("sentry_place", { priority: "local" });
      this.fx.ring(this.pilot.shipX, this.pilot.shipY, 4, 18, 200, SENTRY_WEAPON.tint, 0.6);
    }
  }

  /** SENTRY turret sim: every SENTRY_FIRE_MS fire a bolt (ordinary owner
   *  beam — hits, score and the fire event all ride the normal pipelines)
   *  at the nearest enemy it can see, else the nearest asteroid, else it digs
   *  the nearest rock. */
  tickSentry(now: number) {
    const s = this.sentry;

    if (!s) {
      return;
    }

    if (!this.pilot.alive || now >= s.until) {
      this.sentry = null;

      return;
    }

    if (now < s.nextFireAt || this.hooks.docked()) {
      return;
    }

    const r2 = SENTRY_RANGE * SENTRY_RANGE;
    let best: Vec | null = null;
    let bestD = Infinity;

    for (const e of this.world.enemies) {
      const d = dist2(e.x, e.y, s.x, s.y);

      if (d <= r2 && d < bestD && this.sees(s, e)) {
        bestD = d;
        best = { x: e.x, y: e.y };
      }
    }

    if (!best) {
      for (const a of this.world.asteroids) {
        const d = dist2(a.x, a.y, s.x, s.y);

        if (d <= r2 && d < bestD && this.sees(s, a)) {
          bestD = d;
          best = { x: a.x, y: a.y };
        }
      }
    }

    best ??= this.rocks.terrain.nearestRock(s.x, s.y, SENTRY_DIG_RANGE);

    if (!best) {
      return;
    }

    const ang = Math.atan2(best.y - s.y, best.x - s.x);
    this.fireBolt("turret", s, ang, now);
    s.nextFireAt = now + SENTRY_FIRE_MS;
    this.fx.battle.burst(s.x, s.y, 18, SENTRY_WEAPON.tint, "muzzle", ang);
    this.fx.sparks(s.x, s.y, 2, SENTRY_WEAPON.tint, {
      lifeMax: 140,
      lifeMin: 80,
      scale: 0.4,
    });

    if (this.view.onScreen(s.x, s.y)) {
      sfx.play("fire_pulse", { gain: 0.35, rate: 1.15 });
    }
  }

  /** TESLA AURA live = weapon held and able to fire (mirrored to the wire). */
  teslaActive(now: number) {
    return (
      this.pilot.weapon.aura &&
      this.pilot.alive &&
      this.pilot.spawned &&
      this.hooks.isFiring() &&
      now >= this.hooks.shield().phasedUntil
    );
  }

  /** Fly my beams one frame. */
  updateBeams(dt: number, now: number) {
    this.beams = this.sim.step(this.beams, this.owner, dt, now);
  }

  /** Detonate my armed mines that something hostile wandered into. */
  tickMines(now: number) {
    this.sim.tickMines(this.beams, this.owner, now);
  }

  private muzzleFx(nose: Vec, now: number, gainScale = 1) {
    const w = this.pilot.weapon;
    const sound = weaponSound(w.sfx);
    const playOpts: PlayOpts = { gain: sound.gain * gainScale, priority: "local" };

    if (sound.rate !== undefined) {
      playOpts.rate = sound.rate;
    }

    sfx.play(sound.name, playOpts);
    const glow = this.view.hullGlow();
    const look = weaponLook(w);

    if (look !== "nova") {
      const size = muzzleBurstSize(look);
      this.fx.battle.burst(
        nose.x,
        nose.y,
        size * glow,
        w.tint,
        "muzzle",
        this.pilot.shipAngle,
        "important",
      );
    }

    if (this.pilot.boosts.has("overdrive")) {
      this.fx.sparks(nose.x, nose.y, 2, 0xfa_cc_15, {
        lifeMax: 180,
        lifeMin: 100,
        scale: 0.5 * glow,
        speedMax: 320,
        speedMin: 150,
      });
    }

    this.muzzleSparks(w, nose, now, glow);
  }

  private muzzleSparks(w: Weapon, nose: Vec, now: number, glow: number) {
    const aimDeg = this.pilot.shipAngle / DEG;

    switch (w.sfx) {
      case "mine": {
        this.fx.sparks(nose.x, nose.y, 2, w.tint, {
          lifeMax: 160,
          lifeMin: 100,
          scale: 0.4 * glow,
        });
        break;
      }

      case "nova": {
        break;
      }

      case "rail": {
        this.fx.sparks(nose.x, nose.y, 5, w.tint, {
          angleMax: aimDeg + 12,
          angleMin: aimDeg - 12,
          lifeMax: 200,
          lifeMin: 120,
          scale: 0.5 * glow,
          speedMax: 450,
          speedMin: 250,
        });
        this.muzzleFlashes.push({
          angle: this.pilot.shipAngle,
          diesAt: now + 50,
          kind: "cross",
          size: 12,
          tint: w.tint,
          x: nose.x,
          y: nose.y,
        });
        this.trauma.add(0.08);
        this.kick(5);
        break;
      }

      case "tesla": {
        break;
      }

      case "heavy":
      case "glaive":
      case "drill":
      case "singularity": {
        this.fx.sparks(nose.x, nose.y, 5, w.tint, {
          angleMax: aimDeg + 15,
          angleMin: aimDeg - 15,
          lifeMax: 200,
          lifeMin: 120,
          scale: 0.5 * glow,
          speedMax: 400,
          speedMin: 200,
        });
        this.muzzleFlashes.push({
          angle: this.pilot.shipAngle,
          diesAt: now + 50,
          kind: "cross",
          size: 10,
          tint: w.tint,
          x: nose.x,
          y: nose.y,
        });
        this.trauma.add(0.06);
        this.kick(4);
        break;
      }

      case "zap": {
        this.muzzleFlashes.push({
          angle: this.pilot.shipAngle,
          diesAt: now + 60,
          kind: "line",
          size: 14,
          tint: w.tint,
          x: nose.x,
          y: nose.y,
        });
        this.kick(3);
        break;
      }

      case "arc":
      case "seek": {
        this.fx.sparks(nose.x, nose.y, 4, w.tint, {
          lifeMax: 160,
          lifeMin: 100,
          scale: 0.5 * glow,
          speedMax: 250,
          speedMin: 100,
        });
        this.muzzleFlashes.push({
          angle: 0,
          diesAt: now + 30,
          kind: "ring",
          size: 8,
          tint: w.tint,
          x: nose.x,
          y: nose.y,
        });
        this.kick(2);
        break;
      }

      case "boom":
      case "plasma":
      case "pulse":
      case "rapid":
      case "scatter":
      case "sentry": {
        this.fx.sparks(nose.x, nose.y, 3, w.tint, {
          angleMax: aimDeg + 15,
          angleMin: aimDeg - 15,
          lifeMax: 180,
          lifeMin: 100,
          scale: 0.5 * glow,
          speedMax: 400,
          speedMin: 200,
        });
        this.muzzleFlashes.push({
          angle: this.pilot.shipAngle,
          diesAt: now + 30,
          kind: "cross",
          size: 6,
          tint: w.tint,
          x: nose.x,
          y: nose.y,
        });
        this.kick(2);
        break;
      }

      default: {
        const unhandled: never = w.sfx;
        throw new Error("unhandled case", { cause: unhandled });
      }
    }
  }

  private kick(px: number) {
    this.pilot.kickX -= Math.cos(this.pilot.shipAngle) * px;
    this.pilot.kickY -= Math.sin(this.pilot.shipAngle) * px;
  }

  private exposed(st: PlayerNetState) {
    return exposed(st) && !st.veiled && this.rocks.terrain.shopAt(st.x, st.y) === null;
  }

  private acquireHomingTarget(nose: Vec, range: number) {
    const half = (HOMING_LOCK_CONE_DEG / 2) * DEG;

    const inCone = (x: number, y: number) => {
      const d = Math.hypot(x - nose.x, y - nose.y);

      if (d > range) {
        return null;
      }

      const ang = Math.atan2(y - nose.y, x - nose.x);

      const ahead = Math.abs(wrapAngle(ang - this.pilot.shipAngle)) <= half;

      return ahead && this.sees(nose, { x, y }) ? d : null;
    };

    let bestD = Infinity;
    let best: TargetRef | null = null;

    for (const e of this.world.enemies) {
      const d = inCone(e.x, e.y);

      if (d !== null && d < bestD) {
        bestD = d;
        best = { id: e.id, kind: "enemy" };
      }
    }

    if (best) {
      return best satisfies TargetRef | null;
    }

    const { myId } = this.link;

    for (const [id, st] of this.link.peerStates) {
      if (id === myId) {
        continue;
      }

      if (!st || !this.exposed(st)) {
        continue;
      }

      const d = inCone(st.x, st.y);

      if (d !== null && d < bestD) {
        bestD = d;
        best = { id, kind: "player" };
      }
    }

    if (best) {
      return best satisfies TargetRef | null;
    }

    const u = this.world.ufo;

    if (u && inCone(u.x, u.y) !== null) {
      return { kind: "ufo" } satisfies TargetRef | null;
    }

    for (const a of this.world.asteroids) {
      const d = inCone(a.x, a.y);

      if (d !== null && d < bestD) {
        bestD = d;
        best = { id: a.id, kind: "asteroid" };
      }
    }

    return best satisfies TargetRef | null;
  }

  private fireArc(now: number, nose: Vec, spec: NonNullable<Weapon["arc"]>) {
    const candidates = this.arcCandidates();
    const half = (ARC_CAST_CONE_DEG / 2) * DEG;
    let first: { ref: TargetRef; x: number; y: number } | null = null;
    let bestD = Infinity;

    for (const c of candidates) {
      const d = Math.hypot(c.x - nose.x, c.y - nose.y);

      if (d > spec.castRange || d >= bestD) {
        continue;
      }

      const ang = Math.atan2(c.y - nose.y, c.x - nose.x);

      if (Math.abs(wrapAngle(ang - this.pilot.shipAngle)) > half || !this.sees(nose, c)) {
        continue;
      }

      bestD = d;
      first = c;
    }

    if (!first) {
      const reach = Math.min(spec.castRange, ARC_GROUND_RANGE);
      const aim = this.pilot.shipAngle;

      const rock = this.rocks.terrain.trace(
        nose.x,
        nose.y,
        nose.x + Math.cos(aim) * reach,
        nose.y + Math.sin(aim) * reach,
      );

      if (this.groundBolt(nose, rock, now)) {
        return false;
      }

      const jang = this.pilot.shipAngle + (Math.random() * 2 - 1) * 10 * DEG;
      const fizzle = newBeam(nose, this.pilot.shipAngle, this.pilot.weapon, now);
      fizzle.chain = [
        { ...nose },
        {
          x: nose.x + Math.cos(jang) * ARC_FIZZLE_LEN,
          y: nose.y + Math.sin(jang) * ARC_FIZZLE_LEN,
        },
      ];
      fizzle.diesAt = now + ARC_RENDER_MS;
      fizzle.fizzle = true;
      this.beams.push(fizzle);

      return true;
    }

    const hitRefs: { ref: TargetRef; x: number; y: number }[] = [first];
    const used = new Set<string>([targetKey(first.ref)]);
    let cur = first;

    for (let hop = 0; hop < spec.jumps; hop += 1) {
      let next: { ref: TargetRef; x: number; y: number } | null = null;
      let nd = Infinity;

      for (const c of candidates) {
        if (used.has(targetKey(c.ref))) {
          continue;
        }

        const d = Math.hypot(c.x - cur.x, c.y - cur.y);

        if (d <= spec.hopRange && d < nd && this.sees(cur, c)) {
          nd = d;
          next = c;
        }
      }

      if (!next) {
        break;
      }

      used.add(targetKey(next.ref));
      hitRefs.push(next);
      cur = next;
    }

    const chain: Vec[] = [{ ...nose }];
    let dmg = this.pilot.weapon.power * 100;

    for (const t of hitRefs) {
      chain.push({ x: t.x, y: t.y });
      this.applyArcDamage(t.ref, t.x, t.y, dmg, now);
      dmg *= spec.falloff;
    }

    this.fireChain(chain, now);

    return false;
  }

  private arcCandidates() {
    const out: { ref: TargetRef; x: number; y: number }[] = [];

    for (const e of this.world.enemies) {
      out.push({ ref: { id: e.id, kind: "enemy" }, x: e.x, y: e.y });
    }

    const { myId } = this.link;

    for (const [id, st] of this.link.peerStates) {
      if (id === myId) {
        continue;
      }

      if (st && this.exposed(st)) {
        out.push({ ref: { id, kind: "player" }, x: st.x, y: st.y });
      }
    }

    const u = this.world.ufo;

    if (u) {
      out.push({ ref: { kind: "ufo" }, x: u.x, y: u.y });
    }

    for (const a of this.world.asteroids) {
      out.push({ ref: { id: a.id, kind: "asteroid" }, x: a.x, y: a.y });
    }

    return out;
  }

  private applyArcDamage(ref: TargetRef, x: number, y: number, dmgHp: number, now: number) {
    this.fx.battle.burst(
      x,
      y,
      22,
      this.pilot.weapon.tint,
      "impact",
      Math.atan2(y - this.pilot.shipY, x - this.pilot.shipX),
    );
    this.fx.sparks(x, y, 9, this.pilot.weapon.tint, { lifeMax: 300, lifeMin: 150 });
    sfx.play("hit_spark", { gain: 0.4 });

    switch (ref.kind) {
      case "enemy": {
        const e = this.world.enemies.find((en) => en.id === ref.id);

        if (!e) {
          return;
        }

        e.blinkUntil = now + 150;

        if (e.hp - dmgHp <= 0) {
          this.hooks.hits().predictKill(e.id, enemyPoints(e), "enemy", e.x, e.y, now);
        }

        this.intents.enemyHit(e.id, dmgHp);

        return;
      }

      case "asteroid": {
        const a = this.world.asteroids.find((as) => as.id === ref.id);

        if (!a) {
          return;
        }

        const power = dmgHp / 100;

        const predicted =
          asteroidDestroyedBy(a.radius, power) &&
          this.hooks.hits().predictKill(a.id, POINTS.ASTEROID_DESTROY, "asteroid", a.x, a.y, now);

        if (!predicted) {
          this.progress.addPoints(POINTS.ASTEROID_CHIP);
        }

        this.intents.asteroidHit(a.id, power);

        return;
      }

      case "ufo": {
        const u = this.world.ufo;

        if (!u) {
          return;
        }

        if (u.hp - dmgHp <= 0) {
          this.hooks.hits().predictKill(u.id, POINTS.UFO_DESTROY, "ufo", u.x, u.y, now);
        }

        this.intents.ufoHit(dmgHp / 100);
        break;
      }

      case "player": {
        if (isRival(ref.id)) {
          this.intents.rivalHit(ref.id, {
            at: { x: this.pilot.shipX, y: this.pilot.shipY },
            blast: 0,
            heavy: false,
            shot: dmgHp * PVP_DAMAGE_MULT,
          });
        }

        break;
      }

      default: {
        ref satisfies never;
      }
    }
  }
}
