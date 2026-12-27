import { Math as PhaserMath } from "phaser";
import {
  BEACON_RETARGET_RANGE,
  BOSS_BROOD_CAP,
  BOSS_LANCE_SHOT_SPEED,
  BOSS_ORBIT_RADIUS,
  BOSS_P1_CYCLE_MS,
  BOSS_P1_SPREAD_COUNT,
  BOSS_P1_SPREAD_DEG,
  BOSS_P1_TELEGRAPH_MS,
  BOSS_P2_AIM_MS,
  BOSS_P2_CYCLE_MS,
  BOSS_P2_LANCES,
  BOSS_P3_CYCLE_MS,
  BOSS_P3_MITES,
  BOSS_P3_NOVA_COUNT,
  BOSS_P3_TELEGRAPH_MS,
  BOSS_SHOT_SPEED,
  BOSS_SPEED,
  DRONE_COOLDOWN_MS,
  DRONE_FIRE_CONE_DEG,
  DRONE_SHOT_SPEED,
  DRONE_SPEED,
  DRONE_TELEGRAPH_MS,
  DRONE_TURN_DEG_PER_S,
  ENEMY_FIRE_RANGE,
  ENEMY_SHOT_TTL_MS,
  ENEMY_SPECS,
  LANCER_CHARGE_MS,
  LANCER_CHARGE_RANGE,
  LANCER_CHARGE_SPEED,
  LANCER_CRUISE_SPEED,
  LANCER_RECOVER_MS,
  LANCER_WINDUP_MS,
  MITE_GRACE_MS,
  SNIPER_AIM_MS,
  SNIPER_COOLDOWN_MS,
  SNIPER_FIRE_RANGE,
  SNIPER_KEEP_DIST,
  SNIPER_SHOT_SPEED,
  SNIPER_SPEED,
  SPAWNER_BROOD_CAP,
  SPAWNER_BROOD_PER_PULSE,
  SPAWNER_PULSE_MS,
  SPAWNER_SPEED,
  SPAWNER_TELEGRAPH_MS,
  SPLITTER_CHILD_SPEED,
  SPLITTER_SPEED,
  WARDEN_COOLDOWN_MS,
  WARDEN_FIRE_RANGE,
  WARDEN_SHOT_SPEED,
  WARDEN_SPEED,
  WARDEN_TELEGRAPH_MS,
  WARDEN_TURN_DEG_PER_S,
  WARDEN_VENT_MS,
  WASP_BURST_COUNT,
  WASP_BURST_GAP_MS,
  WASP_COOLDOWN_MS,
  WASP_ORBIT_RADIUS,
  WASP_SHOT_SPEED,
  WASP_SPEED,
  WASP_TELEGRAPH_MS,
  WASP_WOBBLE_AMP,
  WASP_WOBBLE_HZ,
  bossPhase,
  entityId,
  spawnEnemyState,
} from "../shared/constants.ts";
import type { EnemyState, SharedState, Vec } from "../shared/constants.ts";
import { callerOr, seemsNearest } from "../shared/noise.ts";
import type { Quarry } from "../shared/noise.ts";
import { rand } from "../shared/rng.ts";
import { FlowField } from "./flow-field.ts";
import { DEG, nearestOf, nearestPlayers, rotateToward, wrapAngle } from "./geometry.ts";
import type { Rocks } from "./rocks.ts";

/** Host-private per-enemy AI bookkeeping (lost on migration — acceptable). */
export interface EnemySim {
  nextAttackAt: number;
  /** Telegraphed action lands at this time (0 = none pending). */
  fireAt: number;
  burstLeft: number;
  nextBurstShotAt: number;
  lancerPhase: "cruise" | "windup" | "charge" | "recover";
  phaseUntil: number;
  orbitDir: 1 | -1;
  wobblePhase: number;
  /** RAM/barrier knockback velocity. Steering rewrites e.vx/vy every tick, so
   *  impulses live here, decay, and ride on top (LANCER takes direct vx/vy). */
  kbVx: number;
  kbVy: number;
  /** SPAWNER/BOSS: live mites attributed to this parent (self-caps the brood). */
  broodCount: number;
  /** Mites: the spawner/boss they belong to (decrements broodCount on death). */
  broodParent: string | null;
  /** BOSS: last phase seen by the damage clamp (0 = none yet) + when the
   *  current phase's minimum-duration window ends. Host-local by design: a
   *  migrated host restarts the window from inherited HP, which can only
   *  lengthen the fight, never shorten or desync it (phase itself stays
   *  derived from HP). */
  bossPhaseSeen: 0 | 1 | 2 | 3;
  bossPhaseFloorUntil: number;
  /** Whether rock hides its target, re-checked every LOOK_MS. */
  blind: boolean;
  lookAt: number;
  /** Where it last made headway, and when: no headway means it is jammed. */
  wentX: number;
  wentY: number;
  wentAt: number;
  chewAt: number;
  /** Part of a swarm, still racing in. */
  rushUntil: number;
  /** The ship it was called by. */
  caller: string;
}

const LOOK_MS = 120;

const OUT_OF_SIGHT = 5000;

const BOSS_CROWD_R = 2200;

const BOSS_RAM_MULT = 2.4;
const JAM_MS = 600;
const JAM_PX = 14;
const CHEW_EVERY_MS = 170;
const CHEW_POWER = 9;
const CHEW_MARGIN = 14;

const RUSH_SPEED = 330;
const RUSH_MS = 12_000;
const RUSH_UNTIL_PX = 520;
const TRACK_MS = 2000;

/** One enemy's steering frame: the chosen target and the vector to it. */
export interface EnemyAim {
  target: Vec;
  dx: number;
  dy: number;
  dist: number;
  desired: number;
}

export interface EnemyAiDeps {
  world: SharedState;
  rocks: Rocks;
}

const breakThrough = (e: EnemyState, sim: EnemySim, aim: EnemyAim, dt: number) => {
  e.angle = rotateToward(e.angle, aim.desired, 90 * DEG * dt);
  e.vx = (aim.dx / aim.dist) * BOSS_SPEED * BOSS_RAM_MULT;
  e.vy = (aim.dy / aim.dist) * BOSS_SPEED * BOSS_RAM_MULT;
  e.telegraphUntil = 0;
  e.lances = [];
  sim.fireAt = 0;
};

/** Host-side enemy steering and attack patterns per kind (drone, wasp, lancer, warden, sniper, spawner) and the three dreadnought phases. Per-enemy bookkeeping is host-private and rebuilt on migration. */
export class EnemyAi {
  enemySim = new Map<string, EnemySim>();

  private readonly world: SharedState;

  private readonly rocks: Rocks;

  readonly flow: FlowField;

  private readonly tracks = new Map<string, { field: FlowField; usedAt: number }>();

  constructor(deps: EnemyAiDeps) {
    this.world = deps.world;
    this.rocks = deps.rocks;
    this.flow = new FlowField(deps.rocks.terrain);
  }

  simFor(id: string) {
    let sim = this.enemySim.get(id);

    if (!sim) {
      sim = {
        blind: false,
        bossPhaseFloorUntil: 0,
        bossPhaseSeen: 0,
        broodCount: 0,
        broodParent: null,
        burstLeft: 0,
        chewAt: 0,
        fireAt: 0,
        kbVx: 0,
        kbVy: 0,
        lancerPhase: "cruise",
        lookAt: 0,
        nextAttackAt: 0,
        nextBurstShotAt: 0,
        orbitDir: rand() < 0.5 ? 1 : -1,
        phaseUntil: 0,
        rushUntil: 0,
        caller: "",
        wentAt: 0,
        wentX: 0,
        wentY: 0,
        wobblePhase: rand() * Math.PI * 2,
      };
      this.enemySim.set(id, sim);
    }

    return sim;
  }

  /** Have a new enemy race in after `caller`, whatever its kind, until it is near. */
  rush(id: string, caller: string, now: number) {
    const sim = this.simFor(id);
    sim.rushUntil = now + RUSH_MS;
    sim.caller = caller;
  }

  /** The way to this ship alone, for the swarm it called. */
  track(ship: Quarry, now: number) {
    const track = this.tracks.get(ship.id) ?? {
      field: new FlowField(this.rocks.terrain),
      usedAt: now,
    };

    track.usedAt = now;
    track.field.update([ship], now);
    this.tracks.set(ship.id, track);

    return track.field;
  }

  private keepTracks(targets: readonly Quarry[], now: number) {
    const callers = new Set<string>();

    for (const sim of this.enemySim.values()) {
      if (sim.rushUntil > now) {
        callers.add(sim.caller);
      }
    }

    for (const ship of targets) {
      if (callers.has(ship.id)) {
        this.track(ship, now);
      }
    }

    for (const [id, { usedAt }] of this.tracks) {
      if (Math.abs(now - usedAt) > TRACK_MS) {
        this.tracks.delete(id);
      }
    }
  }

  rushing(id: string, now: number) {
    return (this.enemySim.get(id)?.rushUntil ?? 0) > now;
  }

  private hostSpawnShot(enemy: EnemyState, angle: number, speed: number, now: number) {
    enemy.attackAt = now;
    this.world.enemyShots.push({
      diesAt: now + ENEMY_SHOT_TTL_MS,
      id: entityId(),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      x: enemy.x,
      y: enemy.y,
    });
  }

  /** Host AI: steering, telegraphs and firing for every enemy (§6.1). */
  hostSimEnemies(now: number, dt: number, players: Quarry[], others: readonly Quarry[]) {
    const targets = [...players, ...others];
    this.flow.update(targets, now);
    this.keepTracks(targets, now);

    for (const e of this.world.enemies) {
      const sim = this.simFor(e.id);
      const kbDecay = Math.exp(-4 * dt);
      sim.kbVx *= kbDecay;
      sim.kbVy *= kbDecay;
      const target = this.enemyTarget(e, targets, now);

      if (!target) {
        e.vx *= Math.exp(-1 * dt);
        e.vy *= Math.exp(-1 * dt);
        continue;
      }

      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;

      const blind = this.blind(e, sim, target, now);

      const aim =
        blind && e.kind !== "dreadnought"
          ? this.wayRound(e, sim, target, now)
          : { desired: Math.atan2(dy, dx), dist, dx, dy, target };

      if (dist < RUSH_UNTIL_PX) {
        sim.rushUntil = 0;
      }

      if (blind && e.kind === "dreadnought") {
        breakThrough(e, sim, aim, dt);
      } else if (sim.rushUntil > now) {
        e.angle = aim.desired;
        e.vx = Math.cos(aim.desired) * RUSH_SPEED;
        e.vy = Math.sin(aim.desired) * RUSH_SPEED;
      } else {
        this.simEnemyKind(e, sim, aim, players, now, dt);
      }

      if (e.kind !== "lancer" && e.kind !== "dreadnought") {
        e.vx += sim.kbVx;
        e.vy += sim.kbVy;
      }
    }

    if (this.enemySim.size > this.world.enemies.length + 8) {
      const live = new Set(this.world.enemies.map((e) => e.id));

      for (const id of this.enemySim.keys()) {
        if (!live.has(id)) {
          this.enemySim.delete(id);
        }
      }
    }
  }

  private blind(e: EnemyState, sim: EnemySim, target: Vec, now: number) {
    if (now >= sim.lookAt || sim.lookAt - now > LOOK_MS) {
      sim.lookAt = now + LOOK_MS;
      sim.blind = !this.rocks.terrain.clear(e, target);
    }

    return sim.blind;
  }

  private wayRound(e: EnemyState, sim: EnemySim, target: Vec, now: number) {
    if (Math.hypot(e.x - sim.wentX, e.y - sim.wentY) > JAM_PX || now < sim.wentAt) {
      sim.wentX = e.x;
      sim.wentY = e.y;
      sim.wentAt = now;
    }

    const track = sim.rushUntil > now ? this.tracks.get(sim.caller) : undefined;
    const way = (track?.field ?? this.flow).heading(e.x, e.y);
    const desired = way ? Math.atan2(way.y, way.x) : Math.atan2(target.y - e.y, target.x - e.x);

    if (way === null || now - sim.wentAt > JAM_MS) {
      this.chew(e, sim, desired, now);
    }

    return {
      desired,
      dist: OUT_OF_SIGHT,
      dx: Math.cos(desired) * OUT_OF_SIGHT,
      dy: Math.sin(desired) * OUT_OF_SIGHT,
      target,
    } satisfies EnemyAim;
  }

  private chew(e: EnemyState, sim: EnemySim, angle: number, now: number) {
    if (now < sim.chewAt && sim.chewAt - now <= CHEW_EVERY_MS) {
      return;
    }

    sim.chewAt = now + CHEW_EVERY_MS;
    const r = Math.max(12, ENEMY_SPECS[e.kind].hitRadius);
    const x = e.x + Math.cos(angle) * r;
    const y = e.y + Math.sin(angle) * r;
    this.rocks.cut(x, y, r + CHEW_MARGIN, CHEW_POWER, now, false);
  }

  private prey(e: EnemyState, ships: Quarry[], now: number) {
    if (e.kind === "dreadnought") {
      return nearestOf(ships, e.x, e.y);
    }

    const sim = this.enemySim.get(e.id);

    return sim && sim.rushUntil > now ? callerOr(ships, e, sim.caller) : seemsNearest(ships, e);
  }

  private enemyTarget(e: EnemyState, players: Quarry[], now: number) {
    const target = this.prey(e, players, now);

    const { beacon } = this.world;

    if (beacon && !this.rushing(e.id, now) && (e.kind === "drone" || e.kind === "wasp")) {
      const bd = Math.hypot(beacon.x - e.x, beacon.y - e.y);

      if (
        bd < BEACON_RETARGET_RANGE &&
        (!target || bd < Math.hypot(target.x - e.x, target.y - e.y))
      ) {
        return { x: beacon.x, y: beacon.y };
      }
    }

    return target;
  }

  private simEnemyKind(
    e: EnemyState,
    sim: EnemySim,
    aim: EnemyAim,
    players: Vec[],
    now: number,
    dt: number,
  ) {
    switch (e.kind) {
      case "drone": {
        this.simDrone(e, sim, aim, now, dt);
        break;
      }

      case "wasp": {
        this.simWasp(e, sim, aim, now);
        break;
      }

      case "lancer": {
        this.simLancer(e, sim, aim, now, dt);
        break;
      }

      case "splitter": {
        e.angle = rotateToward(e.angle, aim.desired, 60 * DEG * dt);
        e.vx = Math.cos(e.angle) * SPLITTER_SPEED;
        e.vy = Math.sin(e.angle) * SPLITTER_SPEED;
        break;
      }

      case "warden": {
        this.simWarden(e, sim, aim, now, dt);
        break;
      }

      case "sniper": {
        this.simSniper(e, sim, aim, now);
        break;
      }

      case "spawner": {
        this.simSpawner(e, sim, aim, now, dt);
        break;
      }

      case "dreadnought": {
        this.hostSimBoss(e, sim, players, aim.desired, now, dt);
        break;
      }

      default: {
        e.kind satisfies never;
      }
    }
  }

  private simDrone(e: EnemyState, sim: EnemySim, aim: EnemyAim, now: number, dt: number) {
    const { desired, dist } = aim;
    e.angle = rotateToward(e.angle, desired, DRONE_TURN_DEG_PER_S * DEG * dt);
    e.vx = Math.cos(e.angle) * DRONE_SPEED;
    e.vy = Math.sin(e.angle) * DRONE_SPEED;

    if (sim.fireAt > 0) {
      if (now >= sim.fireAt) {
        sim.fireAt = 0;
        sim.nextAttackAt = now + DRONE_COOLDOWN_MS;

        if (dist < ENEMY_FIRE_RANGE) {
          this.hostSpawnShot(e, desired, DRONE_SHOT_SPEED, now);
        }
      }
    } else if (
      now >= sim.nextAttackAt &&
      e.graceUntil <= now &&
      dist < ENEMY_FIRE_RANGE &&
      Math.abs(wrapAngle(desired - e.angle)) < DRONE_FIRE_CONE_DEG * DEG
    ) {
      e.telegraphUntil = now + DRONE_TELEGRAPH_MS;
      sim.fireAt = e.telegraphUntil;
    }
  }

  private simWasp(e: EnemyState, sim: EnemySim, aim: EnemyAim, now: number) {
    const { desired, dist, dx, dy } = aim;
    e.angle = desired;

    if (dist > WASP_ORBIT_RADIUS + 80) {
      e.vx = (dx / dist) * WASP_SPEED;
      e.vy = (dy / dist) * WASP_SPEED;
    } else {
      const wobble =
        Math.sin((now / 1000) * WASP_WOBBLE_HZ * Math.PI * 2 + sim.wobblePhase) * WASP_WOBBLE_AMP;

      const radialErr = dist - (WASP_ORBIT_RADIUS + wobble);
      const inX = dx / dist;
      const inY = dy / dist;
      let mx = -inY * sim.orbitDir + inX * PhaserMath.Clamp(radialErr / 80, -1, 1);
      let my = inX * sim.orbitDir + inY * PhaserMath.Clamp(radialErr / 80, -1, 1);
      const mlen = Math.hypot(mx, my) || 1;
      mx /= mlen;
      my /= mlen;
      e.vx = mx * WASP_SPEED;
      e.vy = my * WASP_SPEED;
    }

    if (sim.burstLeft > 0) {
      if (now >= sim.nextBurstShotAt) {
        this.hostSpawnShot(e, desired, WASP_SHOT_SPEED, now);
        sim.burstLeft -= 1;
        sim.nextBurstShotAt = now + WASP_BURST_GAP_MS;

        if (sim.burstLeft === 0) {
          sim.nextAttackAt = now + WASP_COOLDOWN_MS;
        }
      }
    } else if (sim.fireAt > 0) {
      if (now >= sim.fireAt) {
        sim.fireAt = 0;
        sim.burstLeft = WASP_BURST_COUNT;
        sim.nextBurstShotAt = now;
      }
    } else if (now >= sim.nextAttackAt && dist < ENEMY_FIRE_RANGE) {
      e.telegraphUntil = now + WASP_TELEGRAPH_MS;
      sim.fireAt = e.telegraphUntil;
    }
  }

  private simLancer(e: EnemyState, sim: EnemySim, aim: EnemyAim, now: number, dt: number) {
    const { desired, dist } = aim;

    switch (sim.lancerPhase) {
      case "cruise": {
        e.angle = rotateToward(e.angle, desired, 120 * DEG * dt);
        e.vx = Math.cos(e.angle) * LANCER_CRUISE_SPEED;
        e.vy = Math.sin(e.angle) * LANCER_CRUISE_SPEED;

        if (dist < LANCER_CHARGE_RANGE + 80 && now >= sim.nextAttackAt) {
          sim.lancerPhase = "windup";
          sim.phaseUntil = now + LANCER_WINDUP_MS;
          e.telegraphUntil = sim.phaseUntil;
          e.angle = desired;
          e.vx = 0;
          e.vy = 0;
        }

        break;
      }

      case "windup": {
        if (now >= sim.phaseUntil) {
          sim.lancerPhase = "charge";
          sim.phaseUntil = now + LANCER_CHARGE_MS;
          e.chargeUntil = sim.phaseUntil;
          e.vx = Math.cos(e.angle) * LANCER_CHARGE_SPEED;
          e.vy = Math.sin(e.angle) * LANCER_CHARGE_SPEED;
        }

        break;
      }

      case "charge": {
        if (
          now >= sim.phaseUntil ||
          e.x <= 0 ||
          e.x >= this.world.playW ||
          e.y <= 0 ||
          e.y >= this.world.playH
        ) {
          sim.lancerPhase = "recover";
          sim.phaseUntil = now + LANCER_RECOVER_MS;
          e.chargeUntil = 0;
        }

        break;
      }

      case "recover": {
        const decay = Math.exp(-3 * dt);
        e.vx *= decay;
        e.vy *= decay;

        if (now >= sim.phaseUntil) {
          sim.lancerPhase = "cruise";
          sim.nextAttackAt = now;
        }

        break;
      }

      default: {
        sim.lancerPhase satisfies never;
      }
    }
  }

  private simWarden(e: EnemyState, sim: EnemySim, aim: EnemyAim, now: number, dt: number) {
    const { desired, dist } = aim;
    e.angle = rotateToward(e.angle, desired, WARDEN_TURN_DEG_PER_S * DEG * dt);
    e.vx = Math.cos(e.angle) * WARDEN_SPEED;
    e.vy = Math.sin(e.angle) * WARDEN_SPEED;

    if (sim.fireAt > 0) {
      if (now >= sim.fireAt) {
        sim.fireAt = 0;
        sim.nextBurstShotAt = now + WARDEN_VENT_MS;
        sim.nextAttackAt = now + WARDEN_COOLDOWN_MS;
        e.shielded = false;

        if (dist < WARDEN_FIRE_RANGE) {
          this.hostSpawnShot(e, desired, WARDEN_SHOT_SPEED, now);
        }
      }
    } else if (now < sim.nextBurstShotAt) {
      e.shielded = false;
    } else if (now >= sim.nextAttackAt && dist < WARDEN_FIRE_RANGE) {
      e.telegraphUntil = now + WARDEN_TELEGRAPH_MS;
      sim.fireAt = e.telegraphUntil;
      e.shielded = true;
    } else {
      e.shielded = true;
    }
  }

  private simSniper(e: EnemyState, sim: EnemySim, aim: EnemyAim, now: number) {
    const { desired, dist, dx, dy, target } = aim;
    e.angle = desired;
    const err = dist - SNIPER_KEEP_DIST;

    if (Math.abs(err) > 40) {
      const sgn = err > 0 ? 1 : -1;
      e.vx = (dx / dist) * SNIPER_SPEED * sgn;
      e.vy = (dy / dist) * SNIPER_SPEED * sgn;
    } else {
      e.vx = -(dy / dist) * SNIPER_SPEED * sim.orbitDir;
      e.vy = (dx / dist) * SNIPER_SPEED * sim.orbitDir;
    }

    if (sim.fireAt > 0) {
      if (now >= sim.fireAt) {
        sim.fireAt = 0;
        sim.nextAttackAt = now + SNIPER_COOLDOWN_MS;
        const [lance] = e.lances;
        e.lances = [];

        if (lance && dist < SNIPER_FIRE_RANGE) {
          this.hostSpawnShot(e, Math.atan2(lance.y - e.y, lance.x - e.x), SNIPER_SHOT_SPEED, now);
        }
      } else {
        e.vx *= 0.2;
        e.vy *= 0.2;
      }
    } else if (now >= sim.nextAttackAt && dist < SNIPER_FIRE_RANGE) {
      e.telegraphUntil = now + SNIPER_AIM_MS;
      sim.fireAt = e.telegraphUntil;
      e.lances = [{ x: target.x, y: target.y }];
    }
  }

  private simSpawner(e: EnemyState, sim: EnemySim, aim: EnemyAim, now: number, dt: number) {
    e.angle = rotateToward(e.angle, aim.desired, 30 * DEG * dt);
    e.vx = Math.cos(e.angle) * SPAWNER_SPEED;
    e.vy = Math.sin(e.angle) * SPAWNER_SPEED;

    if (sim.fireAt > 0) {
      if (now >= sim.fireAt) {
        sim.fireAt = 0;
        sim.nextAttackAt = now + SPAWNER_PULSE_MS;
        this.hostBirthMites(e, SPAWNER_BROOD_PER_PULSE, now);
      }
    } else if (now >= sim.nextAttackAt && sim.broodCount < SPAWNER_BROOD_CAP) {
      e.telegraphUntil = now + SPAWNER_TELEGRAPH_MS;
      sim.fireAt = e.telegraphUntil;
    }
  }

  private hostSimBoss(
    e: EnemyState,
    sim: EnemySim,
    players: Vec[],
    desired: number,
    now: number,
    dt: number,
  ) {
    const phase = bossPhase(e.hp, e.maxHp);
    e.angle = rotateToward(e.angle, desired, 60 * DEG * dt);
    let cx = 0;
    let cy = 0;

    const near = players.filter((p) => Math.hypot(p.x - e.x, p.y - e.y) <= BOSS_CROWD_R);
    const crowd = near.length > 0 ? near : nearestPlayers(players, e, 1);

    for (const p of crowd) {
      cx += p.x / crowd.length;
      cy += p.y / crowd.length;
    }

    const dC = Math.hypot(cx - e.x, cy - e.y) || 1;
    const inX = (cx - e.x) / dC;
    const inY = (cy - e.y) / dC;

    if (phase === 1) {
      this.simBossPhase1(e, sim, desired, dC, inX, inY, now);
    } else if (phase === 2) {
      this.simBossPhase2(e, sim, players, inX, inY, now);
    } else {
      this.simBossPhase3(e, sim, now, dt);
    }
  }

  private simBossPhase1(
    e: EnemyState,
    sim: EnemySim,
    desired: number,
    dC: number,
    inX: number,
    inY: number,
    now: number,
  ) {
    const radial = PhaserMath.Clamp((dC - BOSS_ORBIT_RADIUS) / 200, -1, 1);
    const mx = -inY * sim.orbitDir + inX * radial;
    const my = inX * sim.orbitDir + inY * radial;
    const ml = Math.hypot(mx, my) || 1;
    e.vx = (mx / ml) * BOSS_SPEED;
    e.vy = (my / ml) * BOSS_SPEED;

    if (sim.fireAt > 0) {
      if (now >= sim.fireAt) {
        sim.fireAt = 0;
        sim.nextAttackAt = now + BOSS_P1_CYCLE_MS;
        const base = desired - (BOSS_P1_SPREAD_DEG * DEG) / 2;
        const step = (BOSS_P1_SPREAD_DEG * DEG) / (BOSS_P1_SPREAD_COUNT - 1);

        for (let i = 0; i < BOSS_P1_SPREAD_COUNT; i += 1) {
          this.hostSpawnShot(e, base + step * i, BOSS_SHOT_SPEED, now);
        }
      }
    } else if (now >= sim.nextAttackAt) {
      e.telegraphUntil = now + BOSS_P1_TELEGRAPH_MS;
      sim.fireAt = e.telegraphUntil;
    }
  }

  private simBossPhase2(
    e: EnemyState,
    sim: EnemySim,
    players: Vec[],
    inX: number,
    inY: number,
    now: number,
  ) {
    e.vx = -inY * BOSS_SPEED * 1.4 * sim.orbitDir;
    e.vy = inX * BOSS_SPEED * 1.4 * sim.orbitDir;

    if (sim.fireAt > 0) {
      if (now >= sim.fireAt) {
        sim.fireAt = 0;
        sim.nextAttackAt = now + BOSS_P2_CYCLE_MS;

        for (const aim of e.lances) {
          this.hostSpawnShot(e, Math.atan2(aim.y - e.y, aim.x - e.x), BOSS_LANCE_SHOT_SPEED, now);
        }

        e.lances = [];
      }
    } else if (now >= sim.nextAttackAt) {
      e.lances = nearestPlayers(players, e, BOSS_P2_LANCES);
      e.telegraphUntil = now + BOSS_P2_AIM_MS;
      sim.fireAt = e.telegraphUntil;
    }
  }

  private simBossPhase3(e: EnemyState, sim: EnemySim, now: number, dt: number) {
    e.vx *= Math.exp(-3 * dt);
    e.vy *= Math.exp(-3 * dt);

    if (sim.fireAt > 0) {
      if (now >= sim.fireAt) {
        sim.fireAt = 0;
        sim.nextAttackAt = now + BOSS_P3_CYCLE_MS;

        for (let i = 0; i < BOSS_P3_NOVA_COUNT; i += 1) {
          this.hostSpawnShot(e, (Math.PI * 2 * i) / BOSS_P3_NOVA_COUNT, BOSS_SHOT_SPEED, now);
        }

        if (sim.broodCount < BOSS_BROOD_CAP) {
          this.hostBirthMites(e, BOSS_P3_MITES, now);
        }
      }
    } else if (now >= sim.nextAttackAt) {
      e.telegraphUntil = now + BOSS_P3_TELEGRAPH_MS;
      sim.fireAt = e.telegraphUntil;
    }
  }

  private hostBirthMites(parent: EnemyState, n: number, now: number) {
    const w = this.world;
    const psim = this.simFor(parent.id);

    if (n > 0) {
      parent.attackAt = now;
    }

    for (let i = 0; i < n; i += 1) {
      const ang = parent.angle + (Math.PI * 2 * i) / Math.max(1, n) + rand() * 0.4;

      const m = spawnEnemyState(
        "drone",
        parent.x + Math.cos(ang) * 18,
        parent.y + Math.sin(ang) * 18,
      );

      m.angle = ang;
      m.vx = Math.cos(ang) * SPLITTER_CHILD_SPEED;
      m.vy = Math.sin(ang) * SPLITTER_CHILD_SPEED;
      m.graceUntil = now + MITE_GRACE_MS;
      const msim = this.simFor(m.id);
      msim.nextAttackAt = m.graceUntil + 400;
      msim.broodParent = parent.id;
      w.enemies.push(m);
      psim.broodCount += 1;
    }
  }
}
