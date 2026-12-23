import type * as THREE from "three";

import { V, bearing, clamp, forward } from "../core/math.ts";
import { GUN_BASES, MINE_SPOTS, closestCover, hullSpace } from "./arena.ts";
import type { Hull } from "./arena.ts";
import {
  damageFoe,
  planSquadron,
  spawnCore,
  spawnEngine,
  spawnFighter,
  spawnMine,
  spawnTurret,
  stepFoes,
} from "./foes.ts";
import type { Foe, FoeShot, FoeWorld, Prey } from "./foes.ts";
import { ACE, BOMBER, CONTRACTS, HUNTER, PATROLS, RAMMER, levelAt } from "./planes.ts";
import {
  CORE_MOUNT,
  ENGINE_MOUNTS,
  FINALE_TIME,
  mountPoint,
  shipEntry,
  shipPosition,
} from "./ship.ts";
import type { ShipPlan } from "./ship.ts";
import type { FoeView, HitKind } from "./types.ts";

export type Phase = "launch" | "fly" | "clear" | "finale" | "won" | "lost";

export const LAUNCH_TIME = 2.637;
export const CLEAR_TIME = 1.79;
export const CHAIN_TIME = 6.7;
export const STEPS = CONTRACTS[0]?.steps ?? [];

/** The run as every page reads it from shared state. */
export interface Run {
  id: number;
  level: number;
  phase: Phase;
  stage: number;
  stageAt: number;
  phaseAt: number;
  wave: number;
  pending: number;
  side: number;
  score: number;
  chain: number;
  chainUntil: number;
  kills: number;
  ship: ShipPlan | null;
  startAt: number;
  crew: number;
}

const WEAPON_PURSES = {
  bump: { max: 200, rate: 25 },
  burn: { max: 300, rate: 40 },
  fire: { max: 300, rate: 40 },
  gun: { max: 700, rate: 85 },
  hook: { max: 400, rate: 40 },
  mine: { max: 0, rate: 0 },
  ram: { max: 2000, rate: 120 },
  rocket: { max: 160, rate: 32 },
  zap: { max: 240, rate: 45 },
} satisfies Record<HitKind | "bump", { max: number; rate: number }>;

const PILOT_PURSE = { max: 700, rate: 75 };

const STUN_RATE = 0.8;
const STUN_MAX = 4;
const TOW_GAP = 3.5;

export const POINTS = { core: 2200, engine: 770, fighter: 300, mine: 40, turret: 540 } as const;

export const patrolTotal = (level: number) =>
  (PATROLS[level] ?? PATROLS[1] ?? []).reduce((n, flight) => n + flight.length, 0);

export const newRun = (id: number, level: number, clock: number, crew: number) =>
  ({
    chain: 0,
    chainUntil: 0,
    crew,
    id,
    kills: 0,
    level,
    pending: 0,
    phase: "launch",
    phaseAt: clock,
    score: 0,
    ship: null,
    side: Math.random() < 0.5 ? -1 : 1,
    stage: 0,
    stageAt: clock,
    startAt: clock,
    wave: 0,
  }) satisfies Run;

export const hullOf = (run: Run | null, clock: number) => {
  if (!run?.ship || run.stage < 2) {
    return null;
  }

  const hull: Hull = {
    pos: shipPosition(run.ship, run.phase === "finale" ? run.phaseAt : clock),
    visible: run.phase !== "won",
    yaw: run.ship.yaw,
  };

  return hull;
};

/** Who earned what from a kill: points (with the chain), a heal for the killer, a comic word. */
export interface Reward {
  by: string;
  kind: Foe["kind"];
  points: number;
  heal: number;
  at: THREE.Vector3;
  leader: boolean;
}

export interface DirectorHooks {
  fire: (e: Foe, shots: FoeShot[], at: THREE.Vector3) => void;
  reward: (r: Reward) => void;
  info: (text: string, time: number) => void;
  alarm: () => void;
}

const FORMATION = [
  [-17, 54, 268],
  [135, 86, 195],
  [-200, 44, 194],
  [-101, 98, 185],
  [75, 46, 253],
  [208, 123, 112],
] as const;

/** The host's half of the game: the run, every foe, waves and the airship. */
export class Director {
  run: Run;
  foes: Foe[] = [];
  private nextWave = 0;
  private flakReinforced = false;
  private planAt = 0;
  private readonly purses = new Map<string, { at: number; left: number }>();
  private readonly stuns = new Map<string, { at: number; left: number }>();
  private readonly tows = new Map<string, number>();
  private readonly hooks: DirectorHooks;

  constructor(run: Run, hooks: DirectorHooks) {
    this.run = run;
    this.hooks = hooks;
  }

  get level() {
    return levelAt(this.run.level);
  }

  private get toughness() {
    return 1 + 0.3 * Math.max(0, this.run.crew - 1);
  }

  private airLimit() {
    return ([5, 7, 9][this.run.level] ?? 7) + 2 * Math.max(0, this.run.crew - 1);
  }

  private airborne() {
    return this.foes.filter((e) => e.kind === "fighter" && e.hp > 0).length;
  }

  /** Pick up the pacing a new host cannot read from the run. */
  resume(clock: number) {
    this.nextWave = clock - this.run.stageAt + 10;
    const turrets = this.foes.filter((t) => t.kind === "turret" && t.hp > 0).length;
    this.flakReinforced = this.run.stage === 1 && turrets <= 2;
  }

  /** Carry on a foe the previous host left behind, from where this page drew it. */
  adoptView(view: FoeView, clock: number) {
    const armor = this.level.armor * this.toughness;
    let e: Foe;

    if (view.kind === "fighter") {
      e = spawnFighter(3, view.p, view.role, view.objective, view.yaw, this.level, 1);
      e.pitch = view.pitch;
      e.escape = 0.6;
    } else if (view.kind === "mine") {
      e = spawnMine(view.p);
    } else if (view.kind === "turret") {
      e = spawnTurret(view.p, Math.round(274 * armor));
    } else if (view.kind === "engine") {
      const slot = this.run.ship
        ? ENGINE_MOUNTS.findIndex(
            (m) =>
              this.run.ship !== null && mountPoint(this.run.ship, clock, m).distanceTo(view.p) < 8,
          )
        : 0;

      e = spawnEngine(view.p, Math.round(260 * armor), Math.max(0, slot));
    } else {
      e = spawnCore(view.p, Math.round(640 * armor));
    }

    e.id = view.id;
    e.max = view.max;
    e.hp = view.hp;
    e.leader = view.leader;
    e.prev.p.copy(view.p);
    this.foes.push(e);
  }

  /** Test hook: skip ahead to a stage. */
  jump(stage: number, clock: number, lead: Prey | null) {
    this.foes = [];
    this.run.phase = "fly";
    this.run.phaseAt = clock;
    this.run.pending = 0;
    this.openStage(clamp(stage, 0, 3), clock, lead);

    if (stage === 3 && !this.run.ship) {
      this.openStage(2, clock, lead);
      this.foes = this.foes.filter((e) => e.kind !== "engine");
      this.openStage(3, clock, lead);
    }
  }

  begin(clock: number, lead: Prey | null) {
    this.openStage(0, clock, lead);
  }

  private launchPoint(
    p: THREE.Vector3,
    dir: number,
    distance: number,
    height: number,
    hull: Hull | null,
  ) {
    for (const offset of [0, 0.43, -0.49, 0.89, -1.1, 1.62, -1.7, 2.3, -2.55, Math.PI]) {
      const v = p.clone().addScaledVector(forward(dir + offset, 0), distance);
      v.y = clamp(height, 51, 199);

      if (Math.hypot(v.x, v.z) > 558 || closestCover(v, v, 24)) {
        continue;
      }

      if (hull?.visible === true && hullSpace(hull, v).lengthSq() < 2.4) {
        continue;
      }

      if (!this.foes.some((e) => e.hp > 0 && e.p.distanceToSquared(v) < 45 ** 2)) {
        return v;
      }
    }

    return V(p.x * 0.34, 196, p.z * 0.34);
  }

  private spawnWing(
    roles: readonly number[],
    objective: boolean,
    offset: number,
    lead: Prey | null,
    clock: number,
  ) {
    const from = lead?.p ?? V(0, 60, 300);
    const a = from.clone().setY(0);
    const dir = a.length() > 365 || !lead ? bearing(a.negate()) : bearing(lead.f);
    const hull = hullOf(this.run, clock);

    for (const [i, role] of roles.entries()) {
      const angle =
        dir + this.run.side * (offset + ([0.23, -0.63, 1.05, -1.29, 0.62, -0.18][i] ?? 0));

      const at = this.launchPoint(
        from,
        angle,
        288 + i * 24,
        from.y + ([24, 1, -22, -45, 67, 42][i] ?? 0),
        hull,
      );

      const heading = lead ? bearing(lead.p.clone().sub(at)) : bearing(at.clone().negate());
      this.foes.push(
        spawnFighter(i + 3, at, role, objective, heading, this.level, objective ? 1 : 1),
      );
    }
  }

  private coverFlight(roles: readonly number[], angle: number, lead: Prey | null, clock: number) {
    const room = Math.max(0, this.airLimit() - this.airborne());
    const extra = Math.max(0, this.run.crew - 1);
    const wing = [...roles, ...roles].slice(0, roles.length + extra);

    if (room) {
      this.spawnWing(wing.slice(0, room), false, angle, lead, clock);
    }
  }

  private openPatrol() {
    const { side } = this.run;
    const patrol = PATROLS[this.run.level] ?? PATROLS[1] ?? [];
    const first = patrol[0] ?? [];

    for (const [i, role] of first.entries()) {
      const [x, y, z] = FORMATION[i] ?? FORMATION[0];

      const e = spawnFighter(
        i,
        V(x * side, y, z),
        role,
        true,
        i < 2 ? 0.2 * (i - 1) : Math.PI,
        this.level,
        1,
      );

      if (i >= 3) {
        e.yaw = side * (i % 2 ? -1 : 1) * 0.46;
        e.v.copy(forward(e.yaw, 0)).multiplyScalar(e.speed);
        e.escape = 0.8 + i * 0.095;
      }

      this.foes.push(e);
    }

    this.run.wave = 1;
    this.run.pending = patrolTotal(this.run.level) - first.length;
    this.nextWave = 9;
  }

  private sendPatrol(lead: Prey | null, clock: number) {
    const patrol = PATROLS[this.run.level] ?? PATROLS[1] ?? [];
    const roles = patrol[this.run.wave];

    if (!roles) {
      this.run.pending = 0;

      return;
    }

    const count = this.airborne();
    const age = clock - this.run.stageAt;

    if (
      count + roles.length > this.airLimit() ||
      (count > this.run.level + 1 && age < this.nextWave)
    ) {
      return;
    }

    this.spawnWing(roles, true, this.run.wave % 2 ? -0.31 : 0.52, lead, clock);
    this.run.wave += 1;
    this.run.pending = Math.max(0, this.run.pending - roles.length);
    this.nextWave = age + 10;
    this.hooks.info(`FLIGHT ${this.run.wave}  ·  ${roles.length} BANDITS`, 1.6);
    this.hooks.alarm();
  }

  private openStage(id: number, clock: number, lead: Prey | null) {
    const { run } = this;
    run.stage = id;
    run.stageAt = clock;
    this.flakReinforced = false;
    this.foes = this.foes.filter((e) => e.kind === "fighter" && e.hp > 0 && !e.objective);
    const lv = this.run.level;
    const armor = this.level.armor * this.toughness;

    if (id === 0) {
      this.openPatrol();

      for (const p of MINE_SPOTS) {
        this.foes.push(spawnMine(p));
      }
    } else if (id === 1) {
      for (const [x, y, z] of GUN_BASES) {
        this.foes.push(spawnTurret(V(x, y, z), Math.round(274 * armor)));
      }

      this.coverFlight([RAMMER, BOMBER, HUNTER, HUNTER, ACE].slice(0, 3 + lv), 0.26, lead, clock);
    } else if (id === 2) {
      run.ship = shipEntry(lead?.p ?? V(0, 60, 300), lead ? bearing(lead.f) : 0, clock);

      for (const [i, m] of ENGINE_MOUNTS.entries()) {
        this.foes.push(spawnEngine(mountPoint(run.ship, clock, m), Math.round(260 * armor), i));
      }

      this.coverFlight([HUNTER, ACE, HUNTER, HUNTER].slice(0, 2 + lv), 0.84, lead, clock);
    } else if (id === 3 && run.ship) {
      this.foes = this.foes.filter((e) => e.kind !== "engine");
      this.foes.push(spawnCore(mountPoint(run.ship, clock, CORE_MOUNT), Math.round(640 * armor)));
      this.coverFlight([ACE, HUNTER, HUNTER, ACE].slice(0, 2 + lv), -1.02, lead, clock);
    }
  }

  private isClear() {
    return (
      this.run.stage < 3 && !this.run.pending && !this.foes.some((e) => e.objective && e.hp > 0)
    );
  }

  /** Apply a pilot's hit. `by` is the pilot's id. */
  hit(id: string, damage: number, by: string, kind: HitKind, clock: number) {
    const e = this.foes.find((f) => f.id === id);

    if (!e || this.run.phase !== "fly") {
      return;
    }

    if (kind === "mine" && e.kind !== "mine") {
      return;
    }

    const dealt = this.spend(
      by,
      kind === "ram" && e.kind !== "fighter" ? "bump" : kind,
      kind === "mine" ? 0 : Math.min(999, Math.max(0, damage)),
      clock,
    );

    if (kind === "mine" || dealt > 0) {
      this.landHit(e, kind === "mine" ? 999 : dealt, by, clock);
    }
  }

  private spend(by: string, kind: HitKind | "bump", damage: number, clock: number) {
    const group = kind === "burn" ? "fire" : kind;
    const { max, rate } = WEAPON_PURSES[group];
    const purse = this.refill(`${by}:${group}`, max, rate, clock);
    const total = this.refill(`${by}:all`, PILOT_PURSE.max, PILOT_PURSE.rate, clock);
    const dealt = Math.min(damage, purse.left, total.left);
    purse.left -= dealt;
    total.left -= dealt;

    return dealt;
  }

  private refill(key: string, max: number, rate: number, clock: number) {
    const purse = this.purses.get(key) ?? { at: clock, left: max };
    purse.left = Math.min(max, purse.left + Math.max(0, clock - purse.at) * rate);
    purse.at = clock;
    this.purses.set(key, purse);

    return purse;
  }

  private spendStun(by: string, clock: number) {
    const purse = this.stuns.get(by) ?? { at: clock, left: STUN_MAX };
    purse.left = Math.min(STUN_MAX, purse.left + Math.max(0, clock - purse.at) * STUN_RATE);
    purse.at = clock;
    this.stuns.set(by, purse);

    if (purse.left < 1) {
      return false;
    }

    purse.left -= 1;

    return true;
  }

  private landHit(e: Foe, damage: number, by: string, clock: number) {
    if (damageFoe(e, damage, by, clock)) {
      this.award(e, clock);
    }
  }

  stun(id: string, seconds: number, by: string, clock: number) {
    const e = this.foes.find((f) => f.id === id);

    if (!e || e.hp <= 0 || !this.spendStun(by, clock)) {
      return;
    }

    e.stun = Math.max(e.stun, clamp(seconds, 0, 1.5));
    e.wind = 0;
    e.aimAt = null;
    e.charge = 0;
    e.run = 0;
    e.cool = Math.max(e.cool, 1.36);
  }

  tow(id: string, by: string, seconds: number, clock: number) {
    const e = this.foes.find((f) => f.id === id);

    if (!e || e.hp <= 0 || e.kind !== "fighter") {
      return;
    }

    if (seconds > 0) {
      if (clock - (this.tows.get(by) ?? -TOW_GAP) < TOW_GAP) {
        return;
      }

      this.tows.set(by, clock);
    } else if (e.tow !== by) {
      return;
    }

    e.tow = seconds > 0 ? by : null;
    e.towLeft = clamp(seconds, 0, 1.2);
    e.prey = by;

    if (!seconds) {
      e.stun = 0.43;
      e.escape = 1.45;
    }
  }

  sought(ids: readonly string[], clock: number) {
    for (const e of this.foes) {
      if (ids.includes(e.id)) {
        e.sought = clock + 1.6;
      }
    }
  }

  private award(e: Foe, clock: number) {
    const { run } = this;

    if (e.kind !== "mine") {
      run.kills += 1;
      run.chain = clock < run.chainUntil ? Math.min(5, run.chain + 1) : 1;
      run.chainUntil = clock + CHAIN_TIME;
    }

    const points = Math.round(
      POINTS[e.kind] * (e.kind === "mine" ? 1 : run.chain) * this.level.points,
    );

    run.score += points;
    const heal = e.kind === "mine" ? 0 : ([10, 5, 2][run.level] ?? 5) + (e.objective ? 0 : 2);
    this.hooks.reward({
      at: e.p.clone(),
      by: e.killer,
      heal,
      kind: e.kind,
      leader: e.leader,
      points,
    });

    if (e.kind === "core") {
      run.phase = "finale";
      run.phaseAt = clock;
    }
  }

  private advancePhase(clock: number, allOut: boolean) {
    const { run } = this;

    if (run.phase === "launch" && clock - run.phaseAt >= LAUNCH_TIME) {
      run.phase = "fly";
      run.phaseAt = clock;
      run.stageAt = clock;
    }

    if (run.phase === "finale" && clock - run.phaseAt >= FINALE_TIME) {
      run.phase = "won";
      run.phaseAt = clock;
    }

    if (run.phase === "fly" && allOut) {
      run.phase = "lost";
      run.phaseAt = clock;
    }

    return run.phase !== "won" && run.phase !== "lost";
  }

  private pinMounts(clock: number) {
    const { ship, stage } = this.run;

    if (!ship || stage < 2) {
      return;
    }

    for (const e of this.foes) {
      if (e.kind === "engine") {
        e.p.copy(mountPoint(ship, clock, ENGINE_MOUNTS[e.slot] ?? ENGINE_MOUNTS[0]));
      } else if (e.kind === "core") {
        e.p.copy(mountPoint(ship, clock, CORE_MOUNT));
      }
    }
  }

  private reap(clock: number) {
    for (const e of this.foes) {
      if (e.hp <= 0 && !e.deadAt) {
        e.deadAt = clock;
      }

      if (e.hp <= 0 && e.deadAt === clock && e.kind === "fighter" && !e.killer) {
        this.award(e, clock);
      }
    }

    this.foes = this.foes.filter((e) => e.hp > 0 || clock - e.deadAt < 1.5);
  }

  private progress(clock: number, lead: Prey | null) {
    const { run } = this;

    if (run.phase === "clear" && clock - run.phaseAt >= CLEAR_TIME) {
      run.phase = "fly";
      run.phaseAt = clock;
      this.openStage(run.stage + 1, clock, lead);

      return;
    }

    if (run.phase !== "fly") {
      return;
    }

    if (run.stage === 0 && run.pending) {
      this.sendPatrol(lead, clock);
    }

    const turrets = this.foes.filter((t) => t.kind === "turret" && t.hp > 0).length;

    if (run.stage === 1 && !this.flakReinforced && turrets === 2) {
      this.flakReinforced = true;
      this.coverFlight([HUNTER, ACE, HUNTER].slice(0, 1 + run.level), -0.98, lead, clock);
      this.hooks.info("FLAK REINFORCEMENTS", 1.36);
    }

    if (this.isClear()) {
      run.phase = "clear";
      run.phaseAt = clock;
      this.hooks.info("SECTOR CLEAR", 1.47);
    }
  }

  step(dt: number, clock: number, prey: Prey[], allOut: boolean) {
    const { run } = this;

    if (!this.advancePhase(clock, allOut) || run.phase === "lost") {
      return;
    }

    this.pinMounts(clock);

    const world: FoeWorld = {
      clock,
      fire: this.hooks.fire,
      foes: this.foes,
      hull: hullOf(run, clock),
      level: this.level,
      levelIndex: run.level,
      prey,
      quiet: run.phase !== "fly",
      stageAge: clock - run.stageAt,
    };

    if (clock >= this.planAt) {
      this.planAt = clock + ([0.73, 0.45, 0.29][run.level] ?? 0.45);
      planSquadron(world);
    }

    stepFoes(world, dt, 1, run.stage);
    this.reap(clock);
    this.progress(clock, prey.find((q) => q.alive) ?? prey[0] ?? null);
  }
}
