import { FixedRate } from "@vibedgames/multiplayer";
import { Math as PhaserMath } from "phaser";
import { now as simNow } from "../shared/clock.ts";
import {
  BEACON_ACTIVE_S,
  BEACON_CHARGE_S,
  BEACON_LURE_FRACTION,
  BEACON_LURE_RING_MAX,
  BEACON_LURE_RING_MIN,
  BEACON_MIN_INTERVAL_S,
  BEACON_MIN_T_S,
  BEACON_PLAYER_CLEARANCE,
  BEACON_RADIUS,
  BEACON_SPAWN_WINDOW_S,
  BEACON_TROUGH_PERIOD_S,
  BOSS_SPAWN_COOLDOWN_MS,
  BOSS_SPAWN_INTENSITY,
  BOSS_SPAWN_MIN_PLAYERS,
  DRIFT_RING_MAX,
  DRIFT_RING_MIN,
  EARLY_FODDER_KINDS,
  EARLY_FODDER_SEED_COUNT,
  EARLY_SEED_RING_MAX,
  EARLY_SPAWN_INTERVAL_MS,
  EARLY_SPAWN_RING_MAX,
  EARLY_SPAWN_WINDOW_S,
  ENEMY_DEBUT_SUPPRESS_MS,
  ENEMY_DESPAWN_INTERVAL_MS,
  ENEMY_DESPAWN_MIN_DIST,
  ENEMY_DESPAWN_SLACK,
  ENEMY_KINDS,
  ENEMY_SPAWN_CLEARANCE,
  ITEM_SPEED,
  LEFT_BEHIND_DIST,
  MAGNET_PULL_SPEED,
  ROUND_BOSS_AT_S,
  SHARD_DRIFT_SPEED,
  SHARD_MAGNET_PULL_SPEED,
  SINGULARITY_PULL_RANGE,
  SINGULARITY_PULL_SPEED,
  STANDINGS_RELAY_HZ,
  UFO_RADIUS,
  UFO_SPAWN_RATE,
  WORLD_NET_HZ,
  arenaIntensity,
  asteroidCap,
  asteroidSpawnIntervalMs,
  bossHp,
  enemyCap,
  enemySpawnIntervalMs,
  enemySpawnWeight,
  exposed,
  playerPressure,
  spawnAsteroidState,
  spawnEnemyState,
  spawnUfoState,
  wavePulse,
} from "../shared/constants.ts";
import type { EnemyKind, SharedState, UfoState, Vec } from "../shared/constants.ts";
import { NOISE_LOUD, dangerOf } from "../shared/noise.ts";
import type { Quarry } from "../shared/noise.ts";
import { rand } from "../shared/rng.ts";
import type { Link } from "../state/link.ts";
import type { Pilot } from "../state/pilot.ts";
import type { EnemyAi } from "../sys/enemy-ai.ts";
import { inWorld, magnetPull } from "../sys/geometry.ts";
import { itemClaimKey, shardClaimKey } from "../sys/pickups.ts";
import type { Progression } from "../sys/progression.ts";
import { isVeiled } from "../sys/perks.ts";
import type { Rocks } from "../sys/rocks.ts";
import type { HostCombat } from "./host-combat.ts";
import { HostRock } from "./host-rock.ts";
import type { PeerRoster } from "./peer-roster.ts";
import { Swarms, freshEnemy } from "./swarms.ts";
import type { WireRecord, WireValue } from "./wire-read.ts";
import { LOUD_KEY, STANDINGS_KEY, encodeLoud, encodeWorld } from "./world-wire.ts";

/** Late-built collaborators the director consults. */
export interface HostDirectorHooks {
  /** WorldSync.prepareHost — adopt the accepted room world before any host tick/command (sync is built after the director). */
  prepareHost: () => boolean;
  /** The rivals this host flies, for the room (rivals/rivals.ts). */
  rivals: () => WireRecord;
  /** My PHASE shield-mod window end (Shield is built after the director). */
  phasedUntil: () => number;
}

/** Host suppresses enemy spawns for the arena's first seconds (safe opening). */
export const ARENA_SAFE_MS = 6000;

export const weightedEnemyRoll = (kinds: readonly EnemyKind[], intensity: number) => {
  let total = 0;

  for (const k of kinds) {
    total += enemySpawnWeight(k, intensity);
  }

  if (total <= 0) {
    return null;
  }

  let roll = rand() * total;

  for (const k of kinds) {
    roll -= enemySpawnWeight(k, intensity);

    if (roll <= 0) {
      return k;
    }
  }

  return kinds.at(-1) ?? null;
};

export interface HostDirectorDeps {
  world: SharedState;
  pilot: Pilot;
  link: Link;
  roster: PeerRoster;
  ai: EnemyAi;
  hostCombat: HostCombat;
  progress: Progression;
  rocks: Rocks;
  hooks: HostDirectorHooks;
}

const NOISE_DRAW = 4;
const RIVAL_BAIT_R = 1600;
const UFO_HOP_MIN = 500;
const UFO_HOP_MAX = 1500;
const BEACON_RING_MAX = 2600;

const BEACON_CRATER = { cuts: 3, power: 62, radius: 460 };
const LEFT_BEHIND_EVERY_MS = 1000;
const UFO_FOLLOW_PX = 60;
const BOSS_ENTRY_MIN = 1000;
const BOSS_ENTRY_MAX = 1600;
const BOSS_ENTRY_CLEAR = 900;

const meanDanger = (players: readonly Quarry[], tSec: number) =>
  players.length === 0
    ? dangerOf(0, tSec)
    : players.reduce((sum, p) => sum + dangerOf(p.noise, tSec), 0) / players.length;

const drawOf = (p: Quarry) => 1 + p.noise * NOISE_DRAW;

const pickQuarry = (players: readonly Quarry[]) => {
  let roll = rand() * players.reduce((sum, p) => sum + drawOf(p), 0);

  const picked = players.find((p) => {
    roll -= drawOf(p);

    return roll <= 0;
  });

  return picked ?? players.at(-1) ?? null;
};

/** Host-only world director: the authoritative tick (asteroid/UFO/enemy spawn cadence, pulls, magnets, breathers, boss guarantee, BEACON control) and the fixed-rate delta share of the world to guests. */
export class HostDirector {
  bossAlive = false;

  lastBossKilledAt = 0;

  private readonly shareRate = new FixedRate(WORLD_NET_HZ);

  private readonly standingsRate = new FixedRate(STANDINGS_RELAY_HZ);

  lastAsteroidSpawnAt = 0;

  lastEnemySpawnAt = 0;

  /** False until our first hostTick — promotion stamps the spawn clocks. */
  wasHost = false;

  private lastBreatherDespawnAt = 0;

  private debuted = new Set<EnemyKind>();

  private debutSuppressUntil = 0;

  private lastBeaconStartedAt = 0;

  private readonly world: SharedState;

  private readonly pilot: Pilot;

  private readonly link: Link;

  private readonly roster: PeerRoster;

  private readonly ai: EnemyAi;

  private readonly hostCombat: HostCombat;

  private readonly progress: Progression;

  private readonly rocks: Rocks;

  private readonly hostRock: HostRock;

  private readonly swarms: Swarms;

  private leftBehindAt = 0;

  private ufoLooksAt = 0;

  private readonly hooks: HostDirectorHooks;

  constructor(deps: HostDirectorDeps) {
    this.world = deps.world;
    this.pilot = deps.pilot;
    this.link = deps.link;
    this.roster = deps.roster;
    this.ai = deps.ai;
    this.hostCombat = deps.hostCombat;
    this.progress = deps.progress;
    this.rocks = deps.rocks;
    this.hostRock = new HostRock(deps.world, deps.rocks);
    this.swarms = new Swarms({ ...deps, roll: weightedEnemyRoll });
    this.hooks = deps.hooks;
  }

  /** Back to a never-hosted director, for a run rebuilt from nothing (the
   *  playtest seed hook): the next hostTick re-adopts every clock. */
  restart() {
    this.bossAlive = false;
    this.lastBossKilledAt = 0;
    this.shareRate.reset();
    this.standingsRate.reset();
    this.wasHost = false;
    this.lastBreatherDespawnAt = 0;
    this.debuted = new Set();
    this.debutSuppressUntil = 0;
    this.lastBeaconStartedAt = 0;
    this.leftBehindAt = 0;
    this.ufoLooksAt = 0;
  }

  /** A new round's map is up: nothing of the last one is left on it. */
  turnRound(now: number) {
    const w = this.world;
    w.round = this.rocks.round;
    w.asteroids = [];
    w.enemies = [];
    w.enemyShots = [];
    w.items = [];
    w.shards = [];
    w.pulls = [];
    w.ufo = null;
    w.beacon = null;
    this.ai.enemySim.clear();
    this.swarms.reset();
    this.bossAlive = false;
    this.lastBossKilledAt = 0;
    this.lastBeaconStartedAt = 0;
    this.lastAsteroidSpawnAt = now;
    this.lastEnemySpawnAt = now;
    this.debuted = new Set();
    this.debutSuppressUntil = 0;
  }

  /** One fixed step of the host sim at sim time `now`. */
  hostTick(now: number, dt: number) {
    if (!this.hooks.prepareHost()) {
      return;
    }

    if (!this.wasHost) {
      this.hostAdoptClocks(now);
      this.swarms.reset();
    }

    if (this.world.round !== this.rocks.round) {
      this.turnRound(now);
    }

    const w = this.world;
    const tSec = Math.max(0, (now - this.rocks.roundStart) / 1000);
    const intensity = arenaIntensity(tSec);
    const pc = Math.max(1, Object.keys(this.link.peers).length);
    const pressure = playerPressure(pc);
    const wave = wavePulse(tSec);
    const players = this.livingPlayers();
    this.hostRock.step(now);
    this.hostDropLeftBehind(now, players);
    this.hostTickAsteroids(now, intensity, pressure, wave, players);
    this.hostTickUfo(now, dt, players);
    this.hostTickPickups(now);

    this.hostTickBeacon(now, tSec, players);
    const rivals = this.rivalsNear(players);
    const danger = meanDanger(players, tSec);
    const cap = enemyCap(danger, pressure);

    if (!this.swarms.waiting) {
      this.hostSpawnEnemies(now, tSec, danger, cap, players);
    }

    if (tSec * 1000 >= ARENA_SAFE_MS && !this.link.trailer) {
      this.swarms.tick(now, tSec, [...players, ...rivals], players, this.debuted);
    }

    this.hostMaybeSpawnBoss(now, tSec, intensity, players);
    this.ai.hostSimEnemies(now, dt, players, rivals);
    this.hostApplyPulls(now);
    w.pulls = w.pulls.filter((p) => p.until > now);

    if (!this.link.trailer) {
      this.hostDespawnBreather(now, cap);
    }

    w.enemyShots = w.enemyShots.filter(
      (s) => s.diesAt > now && inWorld(s.x, s.y, 60, w.playW, w.playH),
    );
  }

  /** Once per frame, after the steps: share the world as of its newest step
   *  (`simAt`) when the send clock, fed wall-clock `elapsedMs`, is due. */
  hostShare(elapsedMs: number, simAt: number) {
    if (this.link.offline || !this.hooks.prepareHost()) {
      return;
    }

    if (this.shareRate.due(elapsedMs)) {
      this.share(simAt);
    }

    if (this.standingsRate.due(elapsedMs)) {
      this.relayStandings();
    }
  }

  /** Share the world right now (a freshly seeded room: every row is new). */
  shareNow(now: number) {
    this.share(now);
  }

  private share(now: number) {
    const stamp = Math.round(this.link.serverAt(now));
    this.link.patchShared({
      ...encodeWorld(this.world, now, stamp, this.link.sharedState ?? {}),
      ...this.hooks.rivals(),
    });
  }

  private hostAdoptClocks(now: number) {
    this.wasHost = true;
    this.lastAsteroidSpawnAt = now;
    this.lastEnemySpawnAt = now;
    const b = this.world.beacon;

    if (b) {
      this.lastBeaconStartedAt = b.activeAt - BEACON_CHARGE_S * 1000;
    } else if ((now - this.rocks.roundStart) / 1000 >= BEACON_MIN_T_S) {
      this.lastBeaconStartedAt = now;
    }
  }

  private hostTickAsteroids(
    now: number,
    intensity: number,
    pressure: number,
    wave: number,
    players: readonly Vec[],
  ) {
    const w = this.world;

    if (
      w.asteroids.length >= asteroidCap(intensity, pressure, wave) ||
      now - this.lastAsteroidSpawnAt <= asteroidSpawnIntervalMs(intensity)
    ) {
      return;
    }

    this.lastAsteroidSpawnAt = now;
    const anchor = this.anchor(players);
    const at = this.rocks.openRing(anchor, DRIFT_RING_MIN, DRIFT_RING_MAX, 60, rand, 12);

    if (at) {
      const inward = Math.atan2(anchor.y - at.y, anchor.x - at.x);
      w.asteroids.push(spawnAsteroidState(at, inward + (rand() - 0.5) * 1.4));
    }
  }

  private hostTickUfo(now: number, dt: number, players: readonly Vec[]) {
    const w = this.world;
    const weaponItemsInFlight = w.items.filter((it) => it.kind === "weapon").length;

    if (!w.ufo && !this.link.trailer && weaponItemsInFlight < 2 && rand() < UFO_SPAWN_RATE * dt) {
      const at = this.arrival(players, DRIFT_RING_MAX, UFO_RADIUS);
      w.ufo = at ? spawnUfoState(at) : null;
    }

    const u = w.ufo;

    if (u && u.x === u.destX && u.y === u.destY && now >= this.ufoLooksAt) {
      this.ufoLooksAt = now + 200;
      this.sendUfo(u, players);
    }
  }

  private sendUfo(u: UfoState, players: readonly Vec[]) {
    const way = this.ai.flow.heading(u.x, u.y);

    if (way && !players.some((p) => this.rocks.terrain.clear(u, p))) {
      u.destX = u.x + way.x * UFO_FOLLOW_PX;
      u.destY = u.y + way.y * UFO_FOLLOW_PX;

      return;
    }

    for (let i = 0; i < 10; i += 1) {
      const to =
        i < 5
          ? this.around(this.anchor(players), 100, UFO_HOP_MIN, 60)
          : this.around(u, UFO_HOP_MIN / 2, UFO_HOP_MAX, 60);

      if (this.rocks.terrain.clear(u, to)) {
        u.destX = to.x;
        u.destY = to.y;

        return;
      }
    }
  }

  private hostTickPickups(now: number) {
    const w = this.world;
    w.items = w.items.filter((it) => it.diesAt > now && !this.link.claimed(itemClaimKey(it.id)));
    w.shards = w.shards.filter((s) => s.diesAt > now && !this.link.claimed(shardClaimKey(s.id)));
    this.hostMagnetItems(now);
  }

  private relayStandings() {
    const board: WireValue[] = [];
    const { myId } = this.link;

    if (myId !== null && myId !== "" && this.pilot.spawned) {
      board.push(myId, Math.round(this.progress.roundScore));
    }

    for (const [id, st] of this.link.peerStates) {
      if (id !== myId && st?.present === true) {
        board.push(id, Math.round(st.roundScore));
      }
    }

    this.link.patchShared({
      [LOUD_KEY]: encodeLoud(
        [...this.livingPlayers(), ...this.livingRivals()].filter((s) => s.noise >= NOISE_LOUD),
      ),
      [STANDINGS_KEY]: board,
    });
  }

  /** Boss down: free the arena-wide slot and arm the spawn cooldown. */
  noteBossKilled(now: number) {
    this.bossAlive = false;
    this.lastBossKilledAt = now;
  }

  private beaconOccupants(cx: number, cy: number) {
    const out: string[] = [];
    const { myId } = this.link;

    if (
      myId !== null &&
      myId !== "" &&
      this.pilot.alive &&
      this.pilot.spawned &&
      Math.hypot(this.pilot.shipX - cx, this.pilot.shipY - cy) <= BEACON_RADIUS
    ) {
      out.push(myId);
    }

    const t = performance.now();

    for (const [id, st] of this.link.peerStates) {
      if (id === myId || this.link.rivals.has(id) || !st || !st.alive || !st.present) {
        continue;
      }

      const p = this.roster.lead(id, t);

      if (p && Math.hypot(p.x - cx, p.y - cy) <= BEACON_RADIUS) {
        out.push(id);
      }
    }

    return out;
  }

  private hostTickBeacon(now: number, tSec: number, players: Vec[]) {
    const w = this.world;
    const b = w.beacon;

    if (b) {
      if (now >= b.diesAt) {
        if (b.controllerId !== null && !b.contested) {
          this.hostCombat.hostRollLoot(b.x, b.y, 1, true, true);
        }

        w.beacon = null;

        return;
      }

      if (now >= b.activeAt) {
        const occ = this.beaconOccupants(b.x, b.y);
        const controllerId = occ.length === 1 ? (occ[0] ?? null) : null;
        const contested = occ.length >= 2;

        if (controllerId !== b.controllerId || contested !== b.contested) {
          b.controllerId = controllerId;
          b.contested = contested;
        }
      }

      return;
    }

    if (tSec < BEACON_MIN_T_S) {
      return;
    }

    if (w.enemies.some((e) => e.kind === "dreadnought")) {
      return;
    }

    if (tSec % BEACON_TROUGH_PERIOD_S > BEACON_SPAWN_WINDOW_S) {
      return;
    }

    if (
      this.lastBeaconStartedAt > 0 &&
      now - this.lastBeaconStartedAt < BEACON_MIN_INTERVAL_S * 1000
    ) {
      return;
    }

    const at = this.beaconSpot(players);

    if (at) {
      this.hostSpawnBeacon(at.x, at.y, now);
    }
  }

  private beaconSpot(players: readonly Vec[]) {
    let best: Vec | null = null;
    let bestClearance = -1;

    for (let i = 0; i < 12; i += 1) {
      const c = this.around(this.anchor(players), BEACON_PLAYER_CLEARANCE, BEACON_RING_MAX, 600);
      let nearest = Infinity;

      if (this.rocks.terrain.shopAt(c.x, c.y, BEACON_RADIUS + 60)) {
        continue;
      }

      for (const p of players) {
        nearest = Math.min(nearest, Math.hypot(p.x - c.x, p.y - c.y));
      }

      if (nearest > bestClearance) {
        bestClearance = nearest;
        best = c;
      }

      if (nearest >= BEACON_PLAYER_CLEARANCE) {
        break;
      }
    }

    return best;
  }

  /** Create the shared beacon entry (also the dev-hook entrypoint; custom
   *  charge/active lengths are for compressed-timer e2e probes only). */
  hostSpawnBeacon(
    x: number,
    y: number,
    now: number,
    chargeS = BEACON_CHARGE_S,
    activeS = BEACON_ACTIVE_S,
  ) {
    this.world.beacon = {
      activeAt: now + chargeS * 1000,
      contested: false,
      controllerId: null,
      diesAt: now + (chargeS + activeS) * 1000,
      x,
      y,
    };
    this.lastBeaconStartedAt = now;

    for (let i = 0; i < BEACON_CRATER.cuts; i += 1) {
      this.rocks.cut(x, y, BEACON_CRATER.radius, BEACON_CRATER.power, now, false);
    }
  }

  private anchor(players: readonly Vec[]) {
    return (
      players[Math.floor(rand() * players.length)] ?? {
        x: this.world.playW / 2,
        y: this.world.playH / 2,
      }
    );
  }

  private around(c: Vec, minR: number, maxR: number, margin: number) {
    const a = rand() * Math.PI * 2;
    const r = minR + rand() * (maxR - minR);

    return {
      x: PhaserMath.Clamp(c.x + Math.cos(a) * r, margin, this.world.playW - margin),
      y: PhaserMath.Clamp(c.y + Math.sin(a) * r, margin, this.world.playH - margin),
    } satisfies Vec;
  }

  private bossEntry(players: readonly Vec[]) {
    let best = this.around(this.anchor(players), BOSS_ENTRY_MIN, BOSS_ENTRY_MAX, 60);
    let bestGap = -1;

    for (let i = 0; i < 12 && bestGap < BOSS_ENTRY_CLEAR; i += 1) {
      const p = this.around(this.anchor(players), BOSS_ENTRY_MIN, BOSS_ENTRY_MAX, 60);
      const gap = Math.min(...players.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));

      if (gap > bestGap) {
        bestGap = gap;
        best = p;
      }
    }

    return best;
  }

  private arrival(players: readonly Vec[], maxR: number, r: number, near: Vec | null = null) {
    let walledOff: (Vec & { ang: number }) | null = null;

    for (let i = 0; i < 6; i += 1) {
      const anchor = near ?? this.anchor(players);
      const p = this.rocks.openRing(anchor, ENEMY_SPAWN_CLEARANCE, maxR, r, rand, 6);

      if (p && players.every((q) => Math.hypot(q.x - p.x, q.y - p.y) >= ENEMY_SPAWN_CLEARANCE)) {
        const at = { ...p, ang: Math.atan2(anchor.y - p.y, anchor.x - p.x) };

        if (this.ai.flow.reaches(p.x, p.y)) {
          return at;
        }

        walledOff ??= at;
      }
    }

    return walledOff;
  }

  private hostDropLeftBehind(now: number, players: readonly Vec[]) {
    if (
      players.length === 0 ||
      this.link.trailer ||
      now - this.leftBehindAt < LEFT_BEHIND_EVERY_MS
    ) {
      return;
    }

    this.leftBehindAt = now;
    const w = this.world;

    const near = (e: Vec) =>
      players.some((p) => Math.hypot(p.x - e.x, p.y - e.y) <= LEFT_BEHIND_DIST);

    w.asteroids = w.asteroids.filter(near);
    w.ufo = w.ufo && near(w.ufo) ? w.ufo : null;
    w.enemies = w.enemies.filter((e) => e.kind === "dreadnought" || near(e));
    const boss = w.enemies.find((e) => !near(e));

    if (boss) {
      const p = this.bossEntry(players);
      boss.x = p.x;
      boss.y = p.y;
    }
  }

  /** Position of a player by id: me from the live ship, a remote where it
   *  is drawn. Null when unknown/absent. */
  playerPos(id: string) {
    if (id === this.link.myId) {
      return this.pilot.spawned && this.pilot.alive
        ? { x: this.pilot.shipX, y: this.pilot.shipY }
        : null;
    }

    const st = this.link.peerStates.get(id);

    return st && st.alive ? { x: st.x, y: st.y } : null;
  }

  private hostApplyPulls(now: number) {
    for (const p of this.world.pulls) {
      if (p.until <= now) {
        continue;
      }

      for (const a of this.world.asteroids) {
        const d = Math.hypot(p.x - a.x, p.y - a.y);

        if (d > SINGULARITY_PULL_RANGE || d < 1) {
          continue;
        }

        const sp = SINGULARITY_PULL_SPEED * Math.min(1, Math.max(0.15, d / 100));
        a.vx = ((p.x - a.x) / d) * sp;
        a.vy = ((p.y - a.y) / d) * sp;
      }

      for (const e of this.world.enemies) {
        const d = Math.hypot(p.x - e.x, p.y - e.y);

        if (d > SINGULARITY_PULL_RANGE || d < 1) {
          continue;
        }

        const sp = SINGULARITY_PULL_SPEED * Math.min(1, Math.max(0.15, d / 100));
        e.vx = ((p.x - e.x) / d) * sp;
        e.vy = ((p.y - e.y) / d) * sp;
      }
    }
  }

  private hostMagnetItems(now: number) {
    const w = this.world;

    if (w.items.length === 0 && w.shards.length === 0) {
      return;
    }

    const holders = this.magnetHolders(now);

    if (holders.length === 0) {
      return;
    }

    for (const it of w.items) {
      magnetPull(it, holders, MAGNET_PULL_SPEED, ITEM_SPEED);
    }

    for (const sd of w.shards) {
      magnetPull(sd, holders, SHARD_MAGNET_PULL_SPEED, SHARD_DRIFT_SPEED);
    }
  }

  private magnetHolders(now: number) {
    const holders: Vec[] = [];
    const mine = this.pilot.boosts.get("magnet");

    if (mine !== undefined && mine > now && this.pilot.alive && this.pilot.spawned) {
      holders.push({ x: this.pilot.shipX, y: this.pilot.shipY });
    }

    const { myId } = this.link;
    const t = performance.now();

    for (const [id, st] of this.link.peerStates) {
      if (id === myId || !st || !st.alive || !st.magnet) {
        continue;
      }

      const p = this.roster.lead(id, t);

      if (p) {
        holders.push(p);
      }
    }

    return holders;
  }

  private presentShips() {
    const { myId, peerStates, rivals } = this.link;
    const { shipX, shipY, spawned } = this.pilot;
    const out: Vec[] = spawned ? [{ x: shipX, y: shipY }] : [];

    for (const [id, st] of peerStates) {
      if (id !== myId && !rivals.has(id) && st?.present === true) {
        out.push({ x: st.x, y: st.y });
      }
    }

    return out;
  }

  private livingPlayers() {
    const { terrain } = this.rocks;
    const out: Quarry[] = [];

    const now = simNow();
    const seen = now >= this.hooks.phasedUntil() && !isVeiled(this.pilot, now);

    if (this.pilot.alive && this.pilot.spawned && seen) {
      out.push({
        id: this.link.myId ?? "",
        noise: this.pilot.noise.level,
        x: this.pilot.shipX,
        y: this.pilot.shipY,
      });
    }

    const { myId } = this.link;
    const t = performance.now();

    for (const [id, st] of this.link.peerStates) {
      const hidden = !st || !st.alive || st.veiled || st.shieldMod?.phased === true;

      if (id === myId || hidden || this.link.rivals.has(id)) {
        continue;
      }

      const p = this.roster.lead(id, t);

      if (p) {
        out.push({ id, noise: st.round === this.rocks.round ? st.noise : 0, ...p });
      }
    }

    return out.filter((p) => !terrain.shopAt(p.x, p.y));
  }

  private rivalsNear(players: readonly Vec[]) {
    return this.livingRivals().filter((r) =>
      players.some((p) => Math.hypot(p.x - r.x, p.y - r.y) < RIVAL_BAIT_R),
    );
  }

  private livingRivals() {
    const out: Quarry[] = [];

    for (const id of this.link.rivals) {
      const st = this.link.peerStates.get(id);

      if (!st || !exposed(st) || st.veiled || this.rocks.terrain.shopAt(st.x, st.y)) {
        continue;
      }

      out.push({ id, noise: st.noise, x: st.x, y: st.y });
    }

    return out;
  }

  private hostSpawnEnemies(
    now: number,
    tSec: number,
    danger: number,
    cap: number,
    players: readonly Quarry[],
  ) {
    if (tSec * 1000 < ARENA_SAFE_MS) {
      return;
    }

    if (now < this.debutSuppressUntil) {
      return;
    }

    const w = this.world;
    const early = tSec < EARLY_SPAWN_WINDOW_S;

    if (early && !this.debuted.has("drone") && w.enemies.length === 0 && players.length > 0) {
      this.hostSeedDebutWave(now, players);

      return;
    }

    if (w.enemies.length >= cap) {
      return;
    }

    const interval = early
      ? Math.min(enemySpawnIntervalMs(danger), EARLY_SPAWN_INTERVAL_MS)
      : enemySpawnIntervalMs(danger);

    if (now - this.lastEnemySpawnAt < interval) {
      return;
    }

    const near = pickQuarry(players);
    const pick = this.pickSpawnKind(dangerOf(near?.noise ?? 0, tSec));

    if (!pick) {
      return;
    }

    const { kind, isDebut } = pick;
    const placed = this.placeEnemySpawn(kind, early, players, near);

    if (!placed) {
      return;
    }

    w.enemies.push(freshEnemy(kind, placed, placed.ang, tSec));
    this.lastEnemySpawnAt = now;

    if (isDebut) {
      this.debuted.add(kind);
      this.debutSuppressUntil = now + ENEMY_DEBUT_SUPPRESS_MS;
    }
  }

  private hostSeedDebutWave(now: number, players: readonly Vec[]) {
    const w = this.world;

    for (let i = 0; i < EARLY_FODDER_SEED_COUNT; i += 1) {
      const placed = this.arrival(players, EARLY_SEED_RING_MAX, 16);

      if (!placed) {
        break;
      }

      const e = spawnEnemyState("drone", placed.x, placed.y);
      e.angle = placed.ang;
      w.enemies.push(e);
    }

    this.debuted.add("drone");
    this.debutSuppressUntil = now + ENEMY_DEBUT_SUPPRESS_MS;
    this.lastEnemySpawnAt = now;
  }

  private pickSpawnKind(intensity: number) {
    const avail = ENEMY_KINDS.filter((k) => enemySpawnWeight(k, intensity) > 0);

    if (avail.length === 0) {
      return null;
    }

    const debut = avail.find((k) => !this.debuted.has(k));

    if (debut) {
      return { isDebut: true, kind: debut };
    }

    const kind = weightedEnemyRoll(avail, intensity);

    return kind ? { isDebut: false, kind } : null;
  }

  private placeEnemySpawn(
    kind: EnemyKind,
    early: boolean,
    players: readonly Vec[],
    near: Vec | null,
  ) {
    const w = this.world;
    let placed: { x: number; y: number; ang: number } | null = null;

    if (early && EARLY_FODDER_KINDS.includes(kind) && players.length > 0) {
      placed = this.arrival(players, EARLY_SPAWN_RING_MAX, 16, near);
    }

    const { beacon } = w;

    if (!placed && beacon && rand() < BEACON_LURE_FRACTION) {
      const ang = rand() * Math.PI * 2;
      const r = BEACON_LURE_RING_MIN + rand() * (BEACON_LURE_RING_MAX - BEACON_LURE_RING_MIN);
      const x = PhaserMath.Clamp(beacon.x + Math.cos(ang) * r, 30, w.playW - 30);
      const y = PhaserMath.Clamp(beacon.y + Math.sin(ang) * r, 30, w.playH - 30);
      const clear = players.every((p) => Math.hypot(p.x - x, p.y - y) >= ENEMY_SPAWN_CLEARANCE);

      if (clear && this.rocks.terrain.openAround(x, y, 16)) {
        placed = { ang: Math.atan2(beacon.y - y, beacon.x - x), x, y };
      }
    }

    return placed ?? this.arrival(players, EARLY_SPAWN_RING_MAX, 26, near);
  }

  private hostDespawnBreather(now: number, cap: number) {
    const w = this.world;

    if (w.enemies.length <= cap + ENEMY_DESPAWN_SLACK) {
      return;
    }

    if (now - this.lastBreatherDespawnAt < ENEMY_DESPAWN_INTERVAL_MS) {
      return;
    }

    const ships = this.presentShips();
    let farIdx = -1;
    let farDist = -1;

    for (let i = 0; i < w.enemies.length; i += 1) {
      const e = w.enemies[i];

      if (!e) {
        continue;
      }

      if (e.kind === "dreadnought" || this.ai.rushing(e.id, now)) {
        continue;
      }

      let minD = Infinity;

      for (const p of ships) {
        minD = Math.min(minD, Math.hypot(e.x - p.x, e.y - p.y));
      }

      if (minD > farDist) {
        farDist = minD;
        farIdx = i;
      }
    }

    if (ships.length === 0 || farIdx === -1 || farDist <= ENEMY_DESPAWN_MIN_DIST) {
      return;
    }

    const e = w.enemies[farIdx];

    if (!e) {
      return;
    }

    w.enemies.splice(farIdx, 1);
    this.ai.enemySim.delete(e.id);
    this.lastBreatherDespawnAt = now;
  }

  private hostMaybeSpawnBoss(now: number, tSec: number, intensity: number, players: Vec[]) {
    const w = this.world;
    this.bossAlive = w.enemies.some((e) => e.kind === "dreadnought");

    if (this.bossAlive) {
      return;
    }

    const { round } = this.rocks;

    if (tSec >= ROUND_BOSS_AT_S && w.roundBossIdx < round && players.length > 0) {
      this.hostSpawnBoss(players);
      w.roundBossIdx = round;

      return;
    }

    if (intensity < BOSS_SPAWN_INTENSITY) {
      return;
    }

    if (this.lastBossKilledAt !== 0 && now - this.lastBossKilledAt < BOSS_SPAWN_COOLDOWN_MS) {
      return;
    }

    if (players.length === 0) {
      return;
    }

    const busy = Object.keys(this.link.peers).length >= BOSS_SPAWN_MIN_PLAYERS;

    if (!busy && this.lastBossKilledAt === 0 && now < BOSS_SPAWN_COOLDOWN_MS) {
      return;
    }

    this.hostSpawnBoss(players);
    w.roundBossIdx = round;
  }

  private hostSpawnBoss(players: Vec[]) {
    const anchor = this.anchor(players);
    const at = this.bossEntry(players);
    const e = spawnEnemyState("dreadnought", at.x, at.y);
    e.angle = Math.atan2(anchor.y - at.y, anchor.x - at.x);
    e.hp = bossHp(Math.max(1, Object.keys(this.link.peers).length));
    e.maxHp = e.hp;
    this.world.enemies.push(e);
    this.bossAlive = true;
  }
}
