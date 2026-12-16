import {
  CREEPS,
  PASSIVE_GOLD_PER_SEC,
  SIM_DT,
  STRUCTS,
  TEAMS,
  TOWER_RAMP_PER_HIT,
  WAVE,
} from "../data/config.ts";
import type { CreepKind, Team } from "../data/config.ts";
import { DEFAULT_HERO, HERO_BY_ID } from "../data/heroes.ts";
import { SIEGE, emptyUpgrades } from "../data/siege.ts";
import {
  BASES,
  LANE_IDS,
  NEUTRAL_CAMPS,
  TOWERS,
  WORLD,
  cellElev,
  isBlockedHighCell,
  isCliffCell,
  isRampCell,
  isWater,
  lanePath,
} from "../data/map.ts";
import type { LaneId, NeutralCampSpec, NeutralKind } from "../data/map.ts";
import {
  acquireTarget,
  dealDamage,
  tryAimedAttack,
  isEnemy,
  resolvePendingAttacks,
  stepProjectiles,
  targetable,
  tryAttack,
  updateStructureGating,
} from "./combat.ts";
import { recomputeHeroStats } from "./herokit.ts";
import { dist, moveToward } from "./math.ts";
import type { Vec2 } from "./math.ts";
import { findPath } from "./nav.ts";
import {
  disabled,
  effectiveMoveSpeed,
  expireStatuses,
  rooted,
  tauntTarget,
  untargetable,
} from "./stats.ts";
import { tickAbilities, breakChannel } from "./abilities.ts";
import { tickBots } from "./ai.ts";
import {
  applySiegeRanks,
  armGuardian,
  bossTarget,
  kitedFromOutside,
  makeBoss,
  seedCrystals,
  tickBosses,
  tickCrystals,
  tickTelegraphs,
} from "./siege.ts";
import type { Mine, Unit, World } from "./types.ts";
import { nextId, rand, warp } from "./types.ts";

export { enemyOf } from "../data/config.ts";

export { issueOrder } from "./orders.ts";

const SEPARATION_PUSH = 0.5;
const ARRIVE_RADIUS = 14;
const CELL = WORLD.cell;

const legalMove = (fromX: number, fromY: number, toX: number, toY: number) => {
  if (isWater(toX, toY)) {
    return false;
  }

  const tc = Math.floor(toX / CELL);
  const tr = Math.floor(toY / CELL);

  if (isBlockedHighCell(tc, tr) || isCliffCell(tc, tr)) {
    return false;
  }

  const fc = Math.floor(fromX / CELL);
  const fr = Math.floor(fromY / CELL);

  if (cellElev(fc, fr) !== cellElev(tc, tr) && !isRampCell(fc, fr) && !isRampCell(tc, tr)) {
    return false;
  }

  return true;
};

const collide = (u: Unit, toX: number, toY: number) => {
  if (legalMove(u.x, u.y, toX, toY)) {
    return { x: toX, y: toY };
  }

  if (legalMove(u.x, u.y, toX, u.y)) {
    return { x: toX, y: u.y };
  }

  if (legalMove(u.x, u.y, u.x, toY)) {
    return { x: u.x, y: toY };
  }

  return { x: u.x, y: u.y };
};

const clearLine = (u: Unit, to: Vec2) => {
  const d = dist(u, to);
  const steps = Math.ceil(d / 24);
  let px = u.x;
  let py = u.y;

  for (let i = 1; i <= steps; i += 1) {
    const nx = u.x + ((to.x - u.x) * i) / steps;
    const ny = u.y + ((to.y - u.y) * i) / steps;

    if (!legalMove(px, py, nx, ny)) {
      return false;
    }

    px = nx;
    py = ny;
  }

  return true;
};

const LANE_ARRIVE = 110;
const CREEP_AGGRO = 480;

export const baseUnit: (
  id: string,
  kind: Unit["kind"],
  team: Team,
  x: number,
  y: number,
  radius: number,
) => Unit = (id, kind, team, x, y, radius) => ({
  alive: true,
  armor: 0,
  attackRange: 0,
  attackSpeedBase: 0,
  baseDamage: 0,
  facing: team === "radiant" ? 1 : -1,
  hp: 1,
  hpRegen: 0,
  id,
  kind,
  lastAttackAt: 0,
  magicResist: 0,
  maxHp: 1,
  moveSpeedBase: 0,
  order: { type: "idle" },
  path: [],
  pathIdx: 0,
  pendingAttack: null,
  projectileSpeed: 0,
  radius,
  repathAt: 0,
  statuses: [],
  team,
  vx: 0,
  vy: 0,
  x,
  y,
});

const spawnStructures = (w: World) => {
  for (const t of TOWERS) {
    const def = STRUCTS[t.tier];
    const u: Unit = baseUnit(t.id, "structure", t.team, t.x, t.y, def.radius);
    const hp = Math.round(def.hp * SIEGE.towerHpMult);
    u.maxHp = hp;
    u.hp = hp;
    u.armor = def.armor;
    u.baseDamage = def.damage;
    u.attackRange = def.attackRange;
    u.attackSpeedBase = def.attackSpeed;
    u.projectileSpeed = def.projectileSpeed;
    u.structure = {
      attackable: t.tier === "t1",
      lane: t.lane,
      rampStacks: 0,
      rampTargetId: null,
      structId: t.id,
      tier: t.tier,
    };
    w.units.set(u.id, u);
  }

  for (const team of TEAMS) {
    const b = BASES[team];
    const def = STRUCTS.ancient;
    const id = team === "radiant" ? "r-ancient" : "d-ancient";
    const u: Unit = baseUnit(id, "structure", team, b.ancient.x, b.ancient.y, def.radius);
    u.maxHp = def.hp;
    u.hp = def.hp;
    u.armor = def.armor;
    u.structure = {
      attackable: false,
      lane: "base",
      rampStacks: 0,
      rampTargetId: null,
      structId: id,
      tier: "ancient",
    };

    armGuardian(w, u);

    w.units.set(u.id, u);
  }

  updateStructureGating(w);
};

export const createWorld = (seed: number) => {
  const w: World = {
    campRespawnAt: {},
    telegraphs: [],
    fx: [],
    gameTime: 0,
    groundEffects: [],
    mines: new Map(),
    nextWaveAt: WAVE.firstWaveSec,
    now: 0,
    phase: "playing",
    projectiles: new Map(),
    rngState: seed,
    seq: 0,
    units: new Map(),
    waveCount: 0,
    winner: null,
  };

  spawnStructures(w);

  for (const c of NEUTRAL_CAMPS) {
    w.campRespawnAt[c.id] = c.kind === "boss" ? SIEGE.bossFirstAt : 60;
  }

  seedCrystals(w);

  return w;
};

export const spawnHero: (
  w: World,
  defId: string,
  team: Team,
  ownerId: string,
  isBot: boolean,
  slot: number,
) => Unit = (w, defId, team, ownerId, isBot, slot) => {
  const def = HERO_BY_ID[defId] ?? DEFAULT_HERO;
  const b = BASES[team];
  const spread = (slot - 2) * 70;
  const u = baseUnit(`h-${ownerId}`, "hero", team, b.heroSpawn.x + spread, b.heroSpawn.y, 30);
  u.hero = {
    abilities: {
      E: { rank: 0, readyAt: 0 },
      Q: { rank: 0, readyAt: 0 },
      R: { rank: 0, readyAt: 0 },
      W: { rank: 0, readyAt: 0 },
    },
    aimX: team === "radiant" ? 1 : -1,
    aimY: 0,
    assists: 0,
    botLane: slot % 2 === 0 ? "top" : "bottom",
    botNextDecisionAt: 0,
    botRetreating: false,
    channel: null,
    dashReadyAt: 0,
    dashUntil: 0,
    dashX: 1,
    dashY: 0,
    deaths: 0,
    defId: def.id,
    firing: false,
    gold: SIEGE.startingGold,
    isBot,
    killStreak: 0,
    kills: 0,
    ownerId,
    recentDamageFrom: {},
    respawnAt: 0,
    slot,
    upgrades: emptyUpgrades(),
  };

  applySiegeRanks(u);
  recomputeHeroStats(u);
  u.hp = u.maxHp;
  w.units.set(u.id, u);

  return u;
};

const forwardWaypoint = (wps: Vec2[], at: Vec2) => {
  let best = 0;
  let bestD = Infinity;

  for (let i = 0; i < wps.length; i += 1) {
    const p = wps[i];

    if (!p) {
      continue;
    }

    const d = (p.x - at.x) ** 2 + (p.y - at.y) ** 2;

    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }

  return Math.min(best + 1, Math.max(0, wps.length - 1));
};

const spawnCreep: (
  w: World,
  team: Team,
  lane: LaneId,
  ckind: CreepKind,
  idx: number,
  at?: Vec2,
) => Unit = (w, team, lane, ckind, idx, at?) => {
  const def = CREEPS[ckind];
  const wps = lanePath(lane, team);
  const start = at ?? wps[0] ?? BASES[team].creepSpawn;
  const jitter = (n: number) => (rand(w) - 0.5) * (at ? 24 : n);

  const u = baseUnit(
    nextId(w, "c"),
    "creep",
    team,
    start.x + jitter(90) + (at ? 0 : idx * 12),
    start.y + jitter(90),
    def.radius,
  );

  const minutes = w.gameTime / 60;
  const hpRamp = Math.floor(minutes) * WAVE.hpRampPer60s;
  const dmgRamp = Math.floor(minutes) * WAVE.dmgRampPer60s;
  const enemyPrefix = team === "radiant" ? "d" : "r";
  const laneCode = lane === "bottom" ? "bot" : lane;
  const enemyT2 = w.units.get(`${enemyPrefix}-${laneCode}-t2`);
  const mega = enemyT2 ? !enemyT2.alive : false;
  const megaHp = mega ? 1.6 : 1;
  const megaDmg = mega ? 1.5 : 1;
  u.maxHp = (def.hp + hpRamp) * megaHp;
  u.hp = u.maxHp;
  u.armor = def.armor + (mega ? 4 : 0);
  u.baseDamage = (def.damage + dmgRamp) * megaDmg;
  u.attackRange = def.attackRange;
  u.attackSpeedBase = def.attackSpeed;
  u.projectileSpeed = def.projectileSpeed;
  u.moveSpeedBase = def.moveSpeed;
  u.order = { type: "lane" };
  u.creep = {
    ckind,
    lane,
    spawnWave: w.waveCount,
    waypoints: wps,
    wpIdx: at ? forwardWaypoint(wps, at) : 1,
  };
  w.units.set(u.id, u);

  return u;
};

/** Staging hook (trailer/director): spawn a single lane creep at an arbitrary
 *  world point, already marching its lane. Uses the exact wave-creep stat path
 *  (ramps, megacreeps) so a staged creep is indistinguishable from a real one. */
export const spawnCreepAt: (
  w: World,
  team: Team,
  lane: LaneId,
  ckind: CreepKind,
  x: number,
  y: number,
) => Unit = (w, team, lane, ckind, x, y) => spawnCreep(w, team, lane, ckind, 0, { x, y });

const spawnWave = (w: World) => {
  w.waveCount += 1;
  const siege = w.waveCount % WAVE.siegeEveryNthWave === 0;

  for (const team of TEAMS) {
    for (const lane of LANE_IDS) {
      let i = 0;

      for (let m = 0; m < WAVE.melee; m += 1) {
        spawnCreep(w, team, lane, "melee", i);
        i += 1;
      }

      for (let r = 0; r < WAVE.ranged; r += 1) {
        spawnCreep(w, team, lane, "ranged", i);
        i += 1;
      }

      if (siege) {
        spawnCreep(w, team, lane, "siege", i);
        i += 1;
      }
    }
  }
};

const CAMP_ALIVE = -1;

const CAMP_RESPAWN_SEC = {
  large: 90,
  medium: 80,
  boss: SIEGE.bossRespawnSec,
  small: 70,
} satisfies Record<NeutralKind, number>;

interface NeutralStat {
  hp: number;
  damage: number;
  armor: number;
  attackRange: number;
  moveSpeed: number;
  attackSpeed: number;
  projectileSpeed: number;
  gold: [number, number];
  radius: number;
}

export const N_SMALL: NeutralStat = {
  armor: 2,
  attackRange: 80,
  attackSpeed: 0.8,
  damage: 20,
  gold: [20, 28],
  hp: 240,
  moveSpeed: 200,
  projectileSpeed: 0,
  radius: 26,
};

export const N_LARGE: NeutralStat = {
  armor: 5,
  attackRange: 95,
  attackSpeed: 0.7,
  damage: 36,
  gold: [55, 72],
  hp: 720,
  moveSpeed: 185,
  projectileSpeed: 0,
  radius: 34,
};

export const N_BOSS: NeutralStat = {
  armor: 12,
  attackRange: 130,
  attackSpeed: 0.95,
  damage: 95,
  gold: [200, 260],
  hp: 5200,
  moveSpeed: 150,
  projectileSpeed: 0,
  radius: 56,
};

const CAMP_PACK = {
  large: [N_LARGE, N_SMALL, N_SMALL],
  medium: [N_LARGE, N_SMALL],
  boss: [N_BOSS],
  small: [N_SMALL, N_SMALL],
} satisfies Record<NeutralKind, NeutralStat[]>;

const spawnNeutralUnit: (
  w: World,
  camp: NeutralCampSpec,
  st: NeutralStat,
  idx: number,
  boss: boolean,
) => void = (w, camp, st, idx, boss) => {
  const jitter = (n: number) => (rand(w) - 0.5) * n;
  const ox = boss ? 0 : (idx - 0.5) * 70 + jitter(40);
  const oy = boss ? 0 : jitter(60);
  const u = baseUnit(nextId(w, "n"), "creep", "dire", camp.x + ox, camp.y + oy, st.radius);
  const minutes = w.gameTime / 60;
  u.neutral = true;
  u.homeX = camp.x + ox;
  u.homeY = camp.y + oy;
  u.maxHp = st.hp + minutes * (boss ? 180 : 12);
  u.hp = u.maxHp;
  u.armor = st.armor;
  u.baseDamage = st.damage + (boss ? minutes * 4 : minutes * 1);
  u.attackRange = st.attackRange;
  u.attackSpeedBase = st.attackSpeed;
  u.projectileSpeed = st.projectileSpeed;
  u.moveSpeedBase = st.moveSpeed;
  u.order = { type: "neutral" };
  u.creep = {
    boss,
    camp: camp.id,
    ckind: "melee",
    goldOverride: st.gold,
    lane: "top",
    spawnWave: w.waveCount,
    waypoints: [],
    wpIdx: 0,
  };

  if (boss) {
    u.boss = makeBoss("grimhorn", w.now);
  }

  w.units.set(u.id, u);
};

const spawnCamp = (w: World, camp: NeutralCampSpec) => {
  for (const [i, st] of CAMP_PACK[camp.kind].entries()) {
    spawnNeutralUnit(w, camp, st, i, camp.kind === "boss");
  }
};

const tickNeutrals = (w: World) => {
  const aliveByCamp: Record<string, number> = {};

  for (const u of w.units.values()) {
    if (
      u.neutral === true &&
      u.alive &&
      u.creep !== undefined &&
      u.creep.camp !== undefined &&
      u.creep.camp !== ""
    ) {
      aliveByCamp[u.creep.camp] = (aliveByCamp[u.creep.camp] ?? 0) + 1;
    }
  }

  for (const camp of NEUTRAL_CAMPS) {
    const alive = aliveByCamp[camp.id] ?? 0;

    if (alive > 0) {
      w.campRespawnAt[camp.id] = CAMP_ALIVE;
      continue;
    }

    const due = w.campRespawnAt[camp.id] ?? 0;

    if (due === CAMP_ALIVE) {
      const wait = CAMP_RESPAWN_SEC[camp.kind];

      w.campRespawnAt[camp.id] = w.gameTime + wait;
    } else if (w.gameTime >= due) {
      spawnCamp(w, camp);
      w.campRespawnAt[camp.id] = CAMP_ALIVE;
    }
  }
};

const cleanupDead = (w: World) => {
  for (const [id, u] of w.units) {
    if (u.kind === "creep" && !u.alive) {
      w.units.delete(id);
    }
  }
};

const regen = (w: World, u: Unit, dt: number) => {
  if (u.kind === "structure") {
    return;
  }

  if (u.hp < u.maxHp) {
    u.hp = Math.min(u.maxHp, u.hp + u.hpRegen * dt);
  }
};

const respawnHero = (w: World, u: Unit) => {
  const h = u.hero;

  if (!h) {
    return;
  }

  const b = BASES[u.team];
  h.respawnAt = 0;
  u.alive = true;
  u.x = b.heroSpawn.x + (h.slot - 2) * 70;
  u.y = b.heroSpawn.y;
  warp(u);
  u.hp = u.maxHp;
  u.statuses = u.statuses.filter((s) => s.kind === "might" && s.until > w.now);
  u.order = { type: "idle" };
  u.path = [];
  u.pendingAttack = null;
  h.dashUntil = 0;
  h.firing = false;
};

const tickHero = (w: World, u: Unit, dt: number) => {
  const h = u.hero;

  if (!h) {
    return;
  }

  if (!u.alive) {
    if (h.respawnAt > 0 && w.now >= h.respawnAt) {
      respawnHero(w, u);
    }

    return;
  }

  const b = BASES[u.team];

  if (dist(u, b.fountain) <= b.fountainRadius) {
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.06 * dt);
  }

  h.recentDamageFrom = Object.fromEntries(
    Object.entries(h.recentDamageFrom).filter(([, t]) => w.now - t <= 15_000),
  );
};

const DASH_SPEED = 1150;

const acquireNearbyEnemy = (w: World, u: Unit, radius: number) => {
  let best: Unit | null = null;
  let bestD = radius * radius;

  for (const t of w.units.values()) {
    if (!isEnemy(u, t) || !t.alive) {
      continue;
    }

    if (t.kind === "structure" && t.structure?.attackable !== true) {
      continue;
    }

    if (t.creep?.crystal !== undefined) {
      continue;
    }

    if (t.statuses.some((s) => s.kind === "untargetable")) {
      continue;
    }

    const dx = t.x - u.x;
    const dy = t.y - u.y;
    const d2 = dx * dx + dy * dy;

    if (d2 < bestD) {
      bestD = d2;
      best = t;
    }
  }

  return best;
};

const neutralRegen = (w: World, u: Unit) => {
  if (!u.boss) {
    return 0.5;
  }

  if (kitedFromOutside(w, u)) {
    return 0.12;
  }

  for (const t of w.units.values()) {
    if (t.kind === "hero" && t.alive && dist(t, u) < 760) {
      return 0;
    }
  }

  return 0.04;
};

const creepTarget = (w: World, u: Unit) => {
  if (u.neutral !== true) {
    return acquireNearbyEnemy(w, u, CREEP_AGGRO);
  }

  const home = { x: u.homeX ?? u.x, y: u.homeY ?? u.y };

  if (dist(u, home) > 360) {
    return null;
  }

  const acq = acquireNearbyEnemy(w, u, 420);

  return acq && dist(acq, home) < 540 ? acq : null;
};

const pickCombatTarget = (w: World, u: Unit) => {
  const taunt = tauntTarget(u);

  if (taunt !== null && taunt !== "") {
    const t = w.units.get(taunt);

    if (t && t.alive) {
      return t;
    }
  }

  if (u.hero && !u.hero.isBot) {
    return null;
  }

  if (u.order.type === "attackUnit") {
    const t = w.units.get(u.order.targetId);

    if (t && isEnemy(u, t) && targetable(t, { allowStructure: true })) {
      return t;
    }

    u.order = { type: "idle" };
  }

  if (u.boss?.kind === "grimhorn") {
    return bossTarget(w, u);
  }

  if (u.kind === "creep") {
    return creepTarget(w, u);
  }

  if (u.order.type === "hold" || u.order.type === "attackMove" || u.order.type === "idle") {
    return acquireTarget(w, u);
  }

  return null;
};

const steerTo = (w: World, u: Unit, to: Vec2, dt: number, _chase: boolean) => {
  if (rooted(u)) {
    u.vx = 0;
    u.vy = 0;

    return;
  }

  const speed = effectiveMoveSpeed(u);
  const dx = to.x - u.x;
  const dy = to.y - u.y;
  const d = Math.hypot(dx, dy);

  if (d < 1) {
    return;
  }

  const nx = dx / d;
  const ny = dy / d;
  u.vx = nx * speed;
  u.vy = ny * speed;
  const next = moveToward(u, to, speed * dt);
  const resolved = collide(u, next.x, next.y);
  u.x = resolved.x;
  u.y = resolved.y;

  if (Math.abs(nx) > 0.2) {
    u.facing = nx >= 0 ? 1 : -1;
  }
};

const followPath = (w: World, u: Unit, dt: number, goal: Vec2) => {
  if (dist(u, goal) < ARRIVE_RADIUS) {
    u.order = { type: "idle" };
    u.path = [];
    u.vx = 0;
    u.vy = 0;

    return;
  }

  if (u.path.length === 0 || u.pathIdx >= u.path.length || w.now >= u.repathAt) {
    const last = u.path.at(-1);

    if (!last || dist(last, goal) > 60 || u.pathIdx >= u.path.length) {
      u.path = findPath(u, goal);
      u.pathIdx = 0;
      u.repathAt = w.now + 1500;
    }
  }

  let node = u.path[u.pathIdx];

  while (node && dist(u, node) < ARRIVE_RADIUS) {
    u.pathIdx += 1;
    node = u.path[u.pathIdx];
  }

  if (!node) {
    steerTo(w, u, goal, dt, false);

    return;
  }

  steerTo(w, u, node, dt, false);
};

const chaseTo = (w: World, u: Unit, to: Vec2, dt: number) => {
  if (u.kind !== "hero" || clearLine(u, to)) {
    steerTo(w, u, to, dt, true);

    return;
  }

  const last = u.path.at(-1);

  if (!last || u.pathIdx >= u.path.length || w.now >= u.repathAt || dist(last, to) > 96) {
    u.path = findPath(u, to);
    u.pathIdx = 0;
    u.repathAt = w.now + 600;
  }

  let node = u.path[u.pathIdx];

  while (node && dist(u, node) < ARRIVE_RADIUS) {
    u.pathIdx += 1;
    node = u.path[u.pathIdx];
  }

  steerTo(w, u, node ?? to, dt, true);
};

const DASH_STEP = 12;

const stepDash = (w: World, u: Unit, dx: number, dy: number, dt: number) => {
  const total = DASH_SPEED * dt;
  const steps = Math.max(1, Math.ceil(total / DASH_STEP));
  const sx = (dx * total) / steps;
  const sy = (dy * total) / steps;

  for (let i = 0; i < steps; i += 1) {
    const next = collide(u, u.x + sx, u.y + sy);

    if (next.x === u.x && next.y === u.y) {
      if (u.hero) {
        u.hero.dashUntil = w.now;
      }

      return;
    }

    u.x = next.x;
    u.y = next.y;
  }
};

const followOrder = (w: World, u: Unit, dt: number) => {
  const o = u.order;

  if (o.type === "lane" && u.creep) {
    const wps = u.creep.waypoints;
    let wp = wps[u.creep.wpIdx];

    if (!wp) {
      const enemyAncient = w.units.get(u.team === "radiant" ? "d-ancient" : "r-ancient");

      if (enemyAncient && enemyAncient.alive) {
        steerTo(w, u, enemyAncient, dt, true);
      }

      return;
    }

    if (dist(u, wp) < LANE_ARRIVE) {
      u.creep.wpIdx += 1;
      wp = wps[u.creep.wpIdx] ?? wp;
    }

    steerTo(w, u, wp, dt, true);

    return;
  }

  if (o.type === "moveDir") {
    const len = Math.hypot(o.dx, o.dy);

    if (len < 0.01) {
      u.vx = 0;
      u.vy = 0;

      return;
    }

    steerTo(w, u, { x: u.x + (o.dx / len) * 200, y: u.y + (o.dy / len) * 200 }, dt, false);

    return;
  }

  if (o.type === "move" || o.type === "attackMove") {
    followPath(w, u, dt, o.to);

    return;
  }

  if (o.type === "neutral") {
    const home = { x: u.homeX ?? u.x, y: u.homeY ?? u.y };

    if (dist(u, home) > 360) {
      steerTo(w, u, home, dt, false);
    } else {
      u.vx = 0;
      u.vy = 0;

      if (u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * neutralRegen(w, u) * dt);
      }
    }

    return;
  }

  if (o.type === "fountain") {
    followPath(w, u, dt, BASES[u.team].fountain);

    return;
  }

  u.vx = 0;
  u.vy = 0;
};

/**
 * One tick of a unit's own movement — dash, orders, chase, terrain — returning
 * the enemy it stands in range of, for the caller to swing at. It writes to `u`
 * alone, so a guest can run it on a copy of its own hero to predict the host:
 * the two then disagree only about inputs and other units, never about how a
 * body moves.
 */
export const stepBody = (w: World, u: Unit, dt: number) => {
  if (u.hero && w.now < u.hero.dashUntil) {
    const { dashX, dashY } = u.hero;
    u.vx = dashX * DASH_SPEED;
    u.vy = dashY * DASH_SPEED;
    stepDash(w, u, dashX, dashY, dt);

    if (Math.abs(dashX) > 0.2) {
      u.facing = dashX >= 0 ? 1 : -1;
    }

    return null;
  }

  if (disabled(u) || u.hero?.channel) {
    u.vx = 0;
    u.vy = 0;

    return null;
  }

  const target = pickCombatTarget(w, u);

  if (target) {
    const range = u.attackRange + u.radius + target.radius;

    if (dist(u, target) <= range) {
      u.vx = 0;
      u.vy = 0;
      u.facing = target.x >= u.x ? 1 : -1;

      return target;
    }

    if (!rooted(u)) {
      chaseTo(w, u, { x: target.x, y: target.y }, dt);
    }

    return null;
  }

  followOrder(w, u, dt);

  return null;
};

const botAim = (w: World, u: Unit, t: Unit) => {
  const d = dist(u, t);
  const flight = u.projectileSpeed > 0 ? d / Math.max(950, u.projectileSpeed * 1.25) : 0;
  const lead = flight * 0.85;
  const scatter = (rand(w) - 0.5) * 0.16;
  const tx = t.x + t.vx * lead - u.x;
  const ty = t.y + t.vy * lead - u.y;
  const ang = Math.atan2(ty, tx) + scatter;

  return { x: Math.cos(ang), y: Math.sin(ang) };
};

const heroTrigger = (w: World, u: Unit, target: Unit | null) => {
  const h = u.hero;

  if (!h || w.now < h.dashUntil || disabled(u) || h.channel) {
    return;
  }

  const taunt = tauntTarget(u);
  const forced = taunt !== null && taunt !== "" ? w.units.get(taunt) : undefined;
  const botTarget = h.isBot ? target : null;
  const aimAt = forced?.alive === true ? forced : botTarget;

  if (aimAt) {
    const aim = botAim(w, u, aimAt);
    h.aimX = aim.x;
    h.aimY = aim.y;
    tryAimedAttack(w, u, aim.x, aim.y);

    return;
  }

  if (h.firing && !h.isBot) {
    tryAimedAttack(w, u, h.aimX, h.aimY);
  }
};

const unitTick = (w: World, u: Unit, dt: number) => {
  if (u.creep?.crystal !== undefined) {
    u.vx = 0;
    u.vy = 0;

    return;
  }

  if (u.hero?.channel && disabled(u) && w.now >= u.hero.dashUntil) {
    breakChannel(w, u);
  }

  const target = stepBody(w, u, dt);

  if (u.hero) {
    heroTrigger(w, u, target);

    return;
  }

  if (target) {
    tryAttack(w, u, target);
  }
};

const structureTick = (w: World, u: Unit) => {
  const t = acquireTarget(w, u);

  if (t) {
    u.facing = t.x >= u.x ? 1 : -1;
    const ramp = u.structure ? 1 + TOWER_RAMP_PER_HIT * u.structure.rampStacks : 1;
    const saved = u.baseDamage;
    u.baseDamage = saved * ramp;
    tryAttack(w, u, t);
    u.baseDamage = saved;
  } else if (u.structure) {
    u.structure.rampTargetId = null;
    u.structure.rampStacks = 0;
  }
};

const addSeparation = (a: Unit, b: Unit, push: Vec2) => {
  const minD = b.kind === "structure" ? b.radius + a.radius * 0.6 : (a.radius + b.radius) * 1.05;
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const d2 = dx * dx + dy * dy;

  if (d2 < minD * minD && d2 > 0.01) {
    const d = Math.sqrt(d2);
    const overlap = minD - d;
    push.x += (dx / d) * overlap;
    push.y += (dy / d) * overlap;
  }
};

const applySeparation = (a: Unit, push: Vec2) => {
  const pushed = collide(a, a.x + push.x * SEPARATION_PUSH, a.y + push.y * SEPARATION_PUSH);
  a.x = pushed.x;
  a.y = pushed.y;
};

const separation = (w: World) => {
  const push = { x: 0, y: 0 };

  for (const a of w.units.values()) {
    if (!a.alive || a.kind === "structure" || a.creep?.crystal !== undefined) {
      continue;
    }

    if (a.statuses.some((s) => s.kind === "unstoppable")) {
      continue;
    }

    push.x = 0;
    push.y = 0;

    for (const b of w.units.values()) {
      if (b !== a && b.alive) {
        addSeparation(a, b, push);
      }
    }

    applySeparation(a, push);
  }
};

const detonateMine = (w: World, m: Mine) => {
  w.mines.delete(m.id);
  w.fx.push({ color: 0xff_c2_4d, radius: m.triggerRadius, t: "explosion", x: m.x, y: m.y });
  const owner = w.units.get(m.ownerId) ?? null;

  for (const u of w.units.values()) {
    if ((u.neutral !== true && u.team === m.team) || !u.alive || u.kind === "structure") {
      continue;
    }

    if (untargetable(u)) {
      continue;
    }

    if (dist(u, m) <= m.triggerRadius + 30) {
      dealDamage(w, owner, u, m.damage, "magic", {});
      u.statuses.push({
        id: `mine:${m.id}:${u.id}`,
        kind: "slow",
        pct: m.slowPct,
        until: w.now + 1000,
      });
    }
  }
};

const tickMines = (w: World) => {
  for (const m of w.mines.values()) {
    if (w.now >= m.expireAt) {
      w.mines.delete(m.id);
      continue;
    }

    if (w.now < m.armedAt) {
      continue;
    }

    for (const u of w.units.values()) {
      if ((u.neutral !== true && u.team === m.team) || !u.alive || u.kind === "structure") {
        continue;
      }

      if (untargetable(u)) {
        continue;
      }

      if (dist(u, m) <= m.triggerRadius) {
        detonateMine(w, m);
        break;
      }
    }
  }
};

const structureRegen = (w: World, dt: number) => {
  for (const u of w.units.values()) {
    if (u.kind !== "structure" || !u.alive || !u.structure) {
      continue;
    }

    const def = STRUCTS[u.structure.tier];

    if (def.regenPerSec <= 0 || u.hp >= u.maxHp) {
      continue;
    }

    const guardR = u.structure.tier === "ancient" ? 700 : 900;
    let besieged = false;

    for (const e of w.units.values()) {
      if (
        (e.kind === "creep" || e.kind === "hero") &&
        e.alive &&
        e.neutral !== true &&
        isEnemy(e, u) &&
        dist(e, u) <= guardR
      ) {
        besieged = true;
        break;
      }
    }

    if (!besieged) {
      u.hp = Math.min(u.maxHp, u.hp + def.regenPerSec * dt);
    }
  }
};

const passiveIncome = (w: World, dt: number) => {
  for (const u of w.units.values()) {
    if (u.kind === "hero" && u.hero) {
      u.hero.gold += PASSIVE_GOLD_PER_SEC * dt;
    }
  }
};

const nudgeToLand = (u: Unit) => {
  for (let r = 32; r <= 256; r += 32) {
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      const x = u.x + Math.cos(a) * r;
      const y = u.y + Math.sin(a) * r;
      const cx = Math.floor(x / CELL);
      const cy = Math.floor(y / CELL);

      if (!isWater(x, y) && !isBlockedHighCell(cx, cy) && !isCliffCell(cx, cy)) {
        u.x += Math.cos(a) * 8;
        u.y += Math.sin(a) * 8;

        return;
      }
    }
  }
};

const clampUnit = (u: Unit) => {
  const pad = 40;
  u.x = Math.max(pad, Math.min(WORLD.width - pad, u.x));
  u.y = Math.max(pad, Math.min(WORLD.height - pad, u.y));

  if (u.alive && isWater(u.x, u.y)) {
    nudgeToLand(u);
  }
};

const clampToWorld = (w: World) => {
  for (const u of w.units.values()) {
    if (u.kind !== "structure") {
      clampUnit(u);
    }
  }
};

/**
 * The end-of-tick pushes on one body that a guest predicting its own hero can
 * know exactly: out of structure footprints (they never move) and back inside
 * the map. Crowding by other units stays the host's call — their positions on a
 * guest are a round trip old — and arrives as a correction.
 */
export const settleBody = (w: World, u: Unit) => {
  if (!u.statuses.some((s) => s.kind === "unstoppable")) {
    const push = { x: 0, y: 0 };

    for (const b of w.units.values()) {
      if (b.kind === "structure" && b.alive) {
        addSeparation(u, b, push);
      }
    }

    applySeparation(u, push);
  }

  clampUnit(u);
};

export const step = (w: World, dt: number = SIM_DT) => {
  if (w.phase === "ended") {
    stepProjectiles(w, dt);

    return;
  }

  w.now += dt * 1000;
  w.gameTime += dt;

  while (w.gameTime >= w.nextWaveAt) {
    spawnWave(w);
    w.nextWaveAt += WAVE.intervalSec;
  }

  tickNeutrals(w);

  tickCrystals(w);

  for (const u of w.units.values()) {
    expireStatuses(u, w.now);

    if (u.kind === "hero") {
      tickHero(w, u, dt);
    }

    if (!u.alive) {
      continue;
    }

    regen(w, u, dt);
  }

  tickBots(w, dt);

  for (const u of w.units.values()) {
    if (!u.alive) {
      continue;
    }

    if (u.kind === "structure") {
      structureTick(w, u);
      continue;
    }

    unitTick(w, u, dt);
  }

  tickBosses(w);
  separation(w);
  resolvePendingAttacks(w);
  stepProjectiles(w, dt);
  tickAbilities(w, dt);
  tickMines(w);
  tickTelegraphs(w);
  updateStructureGating(w);
  structureRegen(w, dt);
  passiveIncome(w, dt);
  clampToWorld(w);
  cleanupDead(w);
};

const DASH_DURATION = 0.18;
const DASH_COOLDOWN = 5000;

/** Universal dodge: a short unstoppable burst in (dx,dy). Host-validated cooldown. */
export const dashHero = (w: World, u: Unit, dx: number, dy: number) => {
  const h = u.hero;

  if (!h || !u.alive || disabled(u)) {
    return;
  }

  if (w.now < h.dashReadyAt) {
    return;
  }

  const len = Math.hypot(dx, dy) || 1;
  h.dashX = dx / len;
  h.dashY = dy / len;
  h.dashUntil = w.now + DASH_DURATION * 1000;
  h.dashReadyAt = w.now + DASH_COOLDOWN;

  if (h.channel) {
    breakChannel(w, u);
  }

  u.facing = h.dashX >= 0 ? 1 : -1;
  u.statuses.push({ kind: "unstoppable", until: h.dashUntil });
  w.fx.push({ t: "blink", x: u.x, x2: u.x + h.dashX * 200, y: u.y, y2: u.y + h.dashY * 200 });
};
