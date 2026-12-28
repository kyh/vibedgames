import { CHAMP_BY_ID, DEFAULT_CHAMP } from "../data/champions.ts";
import {
  ARENA_BOT_FILL,
  FOUNTAIN_HEAL_PER_SEC,
  JUMP_MS,
  JUMP_RECOVER,
  KILL_GOAL_FFA,
  MATCH_TIME,
  NEUTRAL_TEAM,
  SHOP_RADIUS,
  SIM_DT,
  SPAWN_GUARD_DPS,
  SPAWN_GUARD_RADIUS,
  STARTING_GOLD,
} from "../data/config.ts";
import { ITEM_BY_ID, MAX_ITEMS } from "../data/items.ts";
import { BOSS_POS, CAMPS, SPAWNS, clampToArena, resolveObstacles } from "../data/map.ts";
import type { CampSpec } from "../data/map.ts";
import { destructibleProps } from "../data/props.ts";
import { footing, walk } from "./walk.ts";
import { nextId } from "./types.ts";
import type { Unit, World } from "./types.ts";
import {
  effectiveMoveSpeed,
  expireStatuses,
  isDisabled,
  isRooted,
  recomputeStats,
} from "./stats.ts";
import { applyKnockback, dealDamage, resolveAttacks, stepProjectiles } from "./combat.ts";
import { castAbility, tickAbilities } from "./abilities.ts";
import { standings, tickEconomy, updateLeader } from "./economy.ts";
import { tickBots } from "./ai.ts";
import { rand } from "./math.ts";

const BOT_NAMES = ["Ru{}", "Vex", "Kato", "Mire", "Brak", "Nyx", "Orin", "Pyra"];

const BOT_CHAMPS = ["knight", "ranger", "mage", "rogue", "blackknight", "witch"];

const mustGetSpawn = (slot: number) => {
  const sp = SPAWNS[slot % SPAWNS.length];

  if (!sp) {
    throw new Error(`no spawn point for slot ${slot}`);
  }

  return sp;
};

export interface SpawnArgs {
  id: string;
  ownerId: string;
  team: string;
  champId: string;
  name: string;
  isBot: boolean;
  slot: number;
}

/** A fully-zeroed Unit skeleton — the ONE place the 60-field literal lives.
 *  Spawners spread real stats over it; the net codec diffs units against it. */
export const blankCombatant: (
  id: string,
  kind: Unit["kind"],
  team: string,
  ownerId: string,
  champId: string,
  name: string,
) => Unit = (id, kind, team, ownerId, champId, name) => ({
  abilities: {
    DASH: { rank: 0, readyAt: 0 },
    E: { rank: 0, readyAt: 0 },
    JUMP: { rank: 0, readyAt: 0 },
    Q: { rank: 0, readyAt: 0 },
    R: { rank: 0, readyAt: 0 },
    W: { rank: 0, readyAt: 0 },
  },
  abilityPower: 0,
  aimX: 0,
  aimY: 1,
  alive: true,
  ambush: false,
  armor: 0,
  assists: 0,
  attackDamageType: "physical",
  attackHeld: false,
  attackKind: "melee",
  attackRange: 0,
  attackSpeed: 1,
  attackType: "melee",
  attr: { agi: 0, int: 0, str: 0 },
  baseDamage: 0,
  champId,
  dashUntil: 0,
  dashVx: 0,
  dashVy: 0,
  deaths: 0,
  empowerNext: 0,
  facing: 0,
  gold: 0,
  hp: 1,
  hpRegen: 0,
  id,
  isBot: true,
  itemReadyAt: {},
  items: [],
  jumpUntil: 0,
  kbUntil: 0,
  kbx: 0,
  kby: 0,
  killStreak: 0,
  kills: 0,
  kind,
  lastAttackAt: 0,
  lastCastAt: 0,
  lastCastKey: "",
  lastHitAt: 0,
  lastHitDx: 0,
  lastHitDy: 0,
  level: 1,
  lifesteal: 0,
  magicResist: 0,
  maxHp: 1,
  mercy: 0,
  mind: { fetching: false, fleeing: false, foeId: "", nook: { until: 0, x: 0, y: 0 } },
  moveSpeed: 0,
  moveX: 0,
  moveY: 0,
  name,
  ownerId,
  pendingAttack: null,
  projectileSpeed: 0,
  queuedCast: null,
  radius: 0.6,
  recentDamageFrom: {},
  respawnAt: 0,
  slot: 0,
  statuses: [],
  steerVx: 0,
  steerVy: 0,
  swingCount: 0,
  team,
  vx: 0,
  vy: 0,
  x: 0,
  xp: 0,
  y: 0,
});

const spawnProps = (w: World) => {
  for (const [i, spec] of destructibleProps().entries()) {
    const u: Unit = {
      ...blankCombatant(nextId(w, "prop"), "prop", NEUTRAL_TEAM, "neutral", spec.model, spec.model),
      hp: spec.hp,
      maxHp: spec.hp,
      radius: spec.radius,
      slot: i,
      x: spec.x,
      y: spec.y,
    };

    w.units.set(u.id, u);
  }
};

export const createWorld = (seed: number, opts: { soloMercy?: boolean } = {}) => {
  const boss = { alive: true, hp: 4000, maxHp: 4000, x: BOSS_POS.x, y: BOSS_POS.y };

  const w: World = {
    boss,
    campRespawnAt: {},
    coins: [],
    decided: null,
    deliveries: [],
    fx: [],
    gameTime: 0,
    grounds: [],
    killGoal: KILL_GOAL_FFA,
    leaderId: null,
    matchTime: MATCH_TIME,
    nextCoinAt: 8,
    nextDeliveryAt: 15,
    now: 0,
    phase: "playing",
    projectiles: new Map(),
    // oxlint-disable-next-line no-bitwise -- uint32 coercion is what makes the seed a valid RNG state
    rngState: seed >>> 0 || 1,
    seq: 0,
    soloMercy: opts.soloMercy ?? false,
    strikes: [],
    suddenDeath: false,
    units: new Map(),
    winner: null,
  };

  spawnProps(w);

  return w;
};

/** Create a hero unit at its base spawn, fully statted and alive. */
export const spawnHero = (w: World, args: SpawnArgs) => {
  const def = CHAMP_BY_ID[args.champId] ?? CHAMP_BY_ID[DEFAULT_CHAMP];

  if (!def) {
    throw new Error(`unknown champion: ${args.champId}`);
  }

  const sp = mustGetSpawn(args.slot);

  const u: Unit = {
    ...blankCombatant(args.id, "hero", args.team, args.ownerId, def.id, args.name),
    abilities: {
      DASH: { rank: 1, readyAt: 0 },
      E: { rank: 1, readyAt: 0 },
      JUMP: { rank: 1, readyAt: 0 },
      Q: { rank: 1, readyAt: 0 },
      R: { rank: 0, readyAt: 0 },
      W: { rank: 1, readyAt: 0 },
    },
    aimX: Math.cos(sp.facing),
    aimY: Math.sin(sp.facing),
    attackDamageType: def.attackDamageType,
    attackKind: def.attackKind,
    attackType: def.attackType,
    attr: { ...def.attr },
    facing: sp.facing,
    gold: STARTING_GOLD,
    isBot: args.isBot,
    moveSpeed: 6,
    radius: def.radius ?? 0.62,
    slot: args.slot,
    x: sp.x,
    y: sp.y,
  };

  recomputeStats(u);
  u.hp = u.maxHp;
  w.units.set(u.id, u);

  return u;
};

export const botName = (w: World, i: number) =>
  (BOT_NAMES[i % BOT_NAMES.length] ?? "Bot{}").replace("{}", String(i));

const CAMP_RESPAWN_SEC = 28;
const POPULATED = 1e9;

interface CreepStat {
  model: string;
  attackType: "melee" | "ranged";
  attackDamageType: "physical" | "magic";
  attackKind: string;
  hp: number;
  damage: number;
  armor: number;
  attackRange: number;
  attackSpeed: number;
  moveSpeed: number;
  projectileSpeed: number;
  radius: number;
  bounty: number;
  xp: number;
  name?: string;
  hpRegen?: number;
}

const CREEP_STATS = new Map<string, CreepStat>(
  Object.entries({
    frostgolem: {
      armor: 8,
      attackDamageType: "physical",
      attackKind: "melee",
      attackRange: 3.2,
      attackSpeed: 0.6,
      attackType: "melee",
      bounty: 500,
      damage: 95,
      hp: 2400,
      hpRegen: 20,
      model: "FrostGolem",
      moveSpeed: 4.4,
      name: "Frost Golem",
      projectileSpeed: 0,
      radius: 1.25,
      xp: 350,
    },
    skmage: {
      armor: 1,
      attackDamageType: "magic",
      attackKind: "bolt",
      attackRange: 8,
      attackSpeed: 0.7,
      attackType: "ranged",
      bounty: 70,
      damage: 30,
      hp: 230,
      model: "Skeleton_Mage",
      moveSpeed: 4.6,
      projectileSpeed: 16,
      radius: 0.55,
      xp: 60,
    },
    skminion: {
      armor: 1,
      attackDamageType: "physical",
      attackKind: "melee",
      attackRange: 2,
      attackSpeed: 0.95,
      attackType: "melee",
      bounty: 35,
      damage: 24,
      hp: 200,
      model: "Skeleton_Minion",
      moveSpeed: 5.4,
      projectileSpeed: 0,
      radius: 0.52,
      xp: 32,
    },
    skwarrior: {
      armor: 3,
      attackDamageType: "physical",
      attackKind: "melee",
      attackRange: 2.2,
      attackSpeed: 0.8,
      attackType: "melee",
      bounty: 55,
      damage: 34,
      hp: 340,
      model: "Skeleton_Warrior",
      moveSpeed: 5,
      projectileSpeed: 0,
      radius: 0.6,
      xp: 50,
    },
  } satisfies Record<string, CreepStat>),
);

const mustGetCreep = (id: string) => {
  const stat = CREEP_STATS.get(id);

  if (!stat) {
    throw new Error(`unknown creep: ${id}`);
  }

  return stat;
};

const DEFAULT_CREEP = mustGetCreep("skwarrior");

export const spawnCreep = (
  w: World,
  type: string,
  x: number,
  y: number,
  camp: { id: string; x: number; y: number },
) => {
  const s = CREEP_STATS.get(type) ?? DEFAULT_CREEP;

  const u: Unit = {
    ...blankCombatant(nextId(w, "c"), "creep", NEUTRAL_TEAM, "neutral", type, s.name ?? "Skeleton"),
    armor: s.armor,
    attackDamageType: s.attackDamageType,
    attackKind: s.attackKind,
    attackRange: s.attackRange,
    attackSpeed: s.attackSpeed,
    attackType: s.attackType,
    baseDamage: s.damage,
    campId: camp.id,
    homeX: camp.x,
    homeY: camp.y,
    hp: s.hp,
    hpRegen: s.hpRegen ?? 6,
    magicResist: 0.1,
    maxHp: s.hp,
    moveSpeed: s.moveSpeed,
    projectileSpeed: s.projectileSpeed,
    radius: s.radius,
    x,
    y,
  };

  w.units.set(u.id, u);
};

/** Look up a creep's bounty/xp for the economy on kill. */
export const creepReward = (type: string) => {
  const s = CREEP_STATS.get(type) ?? DEFAULT_CREEP;

  return { bounty: s.bounty, xp: s.xp };
};

const CAMP_PACKS = new Map<string, string[]>([
  ["camp0", ["skwarrior", "skwarrior", "skmage", "skminion"]],
  ["camp3", ["skwarrior", "skmage", "skminion", "skminion"]],
]);

const DEFAULT_PACK = ["skwarrior", "skmage", "skminion", "skminion"];

const spawnCampPack = (w: World, camp: CampSpec) => {
  const pack = camp.pack ?? CAMP_PACKS.get(camp.id) ?? DEFAULT_PACK;
  const [lone] = pack;

  if (pack.length === 1 && lone !== undefined && lone !== "") {
    spawnCreep(w, lone, camp.x, camp.y, camp);

    return;
  }

  for (const [i, type] of pack.entries()) {
    const a = (i / pack.length) * Math.PI * 2;
    spawnCreep(w, type, camp.x + Math.cos(a) * 2.2, camp.y + Math.sin(a) * 2.2, camp);
  }
};

const tickCamps = (w: World) => {
  for (const camp of CAMPS) {
    let alive = 0;

    for (const u of w.units.values()) {
      if (u.kind === "creep" && u.alive && u.campId === camp.id) {
        alive += 1;
      }
    }

    if (alive > 0) {
      continue;
    }

    const at = w.campRespawnAt[camp.id] ?? 0;

    if (at === POPULATED) {
      w.campRespawnAt[camp.id] = w.gameTime + (camp.respawnSec ?? CAMP_RESPAWN_SEC);
    } else if (w.gameTime >= at) {
      spawnCampPack(w, camp);
      w.campRespawnAt[camp.id] = POPULATED;
    }
  }
};

const cleanupDeadCreeps = (w: World) => {
  for (const [id, u] of w.units) {
    if (u.kind === "creep" && !u.alive && w.now >= u.respawnAt) {
      w.units.delete(id);
    }
  }
};

const slotOf = (u: Unit) => u.slot;

/** Is this unit standing in its own base (shop usable / fountain heals)? */
export const inOwnBase = (u: Unit) => {
  const sp = mustGetSpawn(slotOf(u));

  return (u.x - sp.x) ** 2 + (u.y - sp.y) ** 2 <= SHOP_RADIUS * SHOP_RADIUS;
};

/** Host-side purchase. Returns true on success. */
export const buyItem = (w: World, u: Unit, itemId: string) => {
  const it = ITEM_BY_ID[itemId];

  if (!it || !u.alive) {
    return false;
  }

  if (!inOwnBase(u)) {
    return false;
  }

  if (u.items.length >= MAX_ITEMS) {
    return false;
  }

  if (u.gold < it.cost) {
    return false;
  }

  u.gold -= it.cost;
  u.items.push(itemId);
  recomputeStats(u);

  return true;
};

/** Fill the arena up to ARENA_BOT_FILL combatants with bots (host-side). */
export const ensureBots = (w: World) => {
  let heroes = 0;
  let humanCount = 0;

  for (const u of w.units.values()) {
    if (u.kind === "hero") {
      heroes += 1;
      humanCount += u.isBot ? 0 : 1;
    }
  }

  if (heroes === Math.max(ARENA_BOT_FILL, humanCount)) {
    return;
  }

  const humans = [...w.units.values()].filter((u) => u.kind === "hero" && !u.isBot).length;
  const bots = [...w.units.values()].filter((u) => u.kind === "hero" && u.isBot);
  const want = Math.max(0, ARENA_BOT_FILL - humans);

  for (const bot of bots.slice(want)) {
    w.units.delete(bot.id);
  }

  const usedSlots = new Set(
    [...w.units.values()].flatMap((u) => (u.kind === "hero" ? [slotOf(u)] : [])),
  );

  let added = bots.length;

  const taken = new Set(
    [...w.units.values()].flatMap((u) => (u.kind === "hero" ? [u.champId] : [])),
  );

  for (let s = 0; s < SPAWNS.length && added < want; s += 1) {
    if (usedSlots.has(s)) {
      continue;
    }

    const free = BOT_CHAMPS.filter((id) => !taken.has(id));
    const champId = free[Math.floor(rand(w) * free.length)] ?? DEFAULT_CHAMP;
    taken.add(champId);
    spawnHero(w, {
      champId,
      id: `bot:${s}`,
      isBot: true,
      name: botName(w, s + 1),
      ownerId: `bot:${s}`,
      slot: s,
      team: `bot:${s}`,
    });
    usedSlots.add(s);
    added += 1;
  }
};

export const setHeroInput = (
  u: Unit,
  moveX: number,
  moveY: number,
  aimX: number,
  aimY: number,
  attackHeld: boolean,
) => {
  u.moveX = moveX;
  u.moveY = moveY;

  if (aimX !== 0 || aimY !== 0) {
    u.aimX = aimX;
    u.aimY = aimY;
  }

  u.attackHeld = attackHeld;
};

export const respawn = (w: World, u: Unit) => {
  const sp = mustGetSpawn(slotOf(u));
  u.alive = true;
  u.respawnAt = 0;
  u.x = sp.x;
  u.y = sp.y;
  u.vx = 0;
  u.vy = 0;
  u.facing = sp.facing;
  u.statuses = [];
  u.pendingAttack = null;
  u.dashUntil = 0;
  u.kbUntil = 0;
  u.jumpUntil = 0;
  u.queuedCast = null;
  u.ambush = false;
  u.steerVx = 0;
  u.steerVy = 0;
  recomputeStats(u);
  u.hp = u.maxHp;
};

const tickHeroLifecycle = (w: World, u: Unit, _dt: number) => {
  if (!u.alive && u.respawnAt > 0 && w.now >= u.respawnAt) {
    respawn(w, u);
  }
};

const drainInputBuffers = (w: World) => {
  for (const u of w.units.values()) {
    if (u.kind !== "hero" || !u.alive) {
      continue;
    }

    const qc = u.queuedCast;

    if (qc) {
      if (w.now > qc.until) {
        u.queuedCast = null;
      } else if (
        castAbility(w, u, qc.key, { dir: { x: qc.ax, y: qc.ay }, point: { x: qc.px, y: qc.py } })
      ) {
        u.queuedCast = null;
      }
    }
  }
};

/** Start an evasive hop. Host-authoritative; jumpUntil rides the snapshot so
 *  guests see the same arc. Blocked while stunned/rooted or already airborne.
 *  (JUMP_MS/JUMP_RECOVER live in data/config to avoid a world↔abilities cycle.) */
export const tryJump = (w: World, u: Unit) => {
  if (!u.alive || isDisabled(u) || isRooted(u)) {
    return;
  }

  if (w.now < u.jumpUntil + JUMP_RECOVER) {
    return;
  }

  u.jumpUntil = w.now + JUMP_MS;
};

const regen = (u: Unit, dt: number) => {
  if (u.hp < u.maxHp) {
    u.hp = Math.min(u.maxHp, u.hp + u.hpRegen * dt);
  }
};

const ASSIST_MEMORY_MS = 6500;

const pruneAssist = (u: Unit, now: number) => {
  let stale = false;

  for (const id in u.recentDamageFrom) {
    if (
      Object.hasOwn(u.recentDamageFrom, id) &&
      now - (u.recentDamageFrom[id] ?? now) > ASSIST_MEMORY_MS
    ) {
      stale = true;
      break;
    }
  }

  if (stale) {
    u.recentDamageFrom = Object.fromEntries(
      Object.entries(u.recentDamageFrom).filter(([, at]) => now - at <= ASSIST_MEMORY_MS),
    );
  }
};

const MOVE_ACCEL = 16;
const MOVE_DECEL = 26;

const isDashing = (w: World, u: Unit) =>
  w.now < u.dashUntil && Math.hypot(u.dashVx, u.dashVy) > 0.01;

const moveBy = (u: Unit, dx: number, dy: number) => {
  const wide = footing(u.radius);
  const r = resolveObstacles(u.x + dx, u.y + dy, wide);
  const c = clampToArena(r.x, r.y, wide);
  const e = walk(u.x, u.y, c.x, c.y, wide);
  u.x = e.x;
  u.y = e.y;
};

const CAREFUL_STEP = 0.25;

const shoveOffProps = (u: Unit, bodies: ReadonlyMap<string, Unit>) => {
  for (const p of bodies.values()) {
    if (p.kind !== "prop" || !p.alive) {
      continue;
    }

    const dx = u.x - p.x;
    const dy = u.y - p.y;
    const min = u.radius + p.radius;
    const d2 = dx * dx + dy * dy;

    if (d2 < min * min && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      u.x += (dx / d) * (min - d);
      u.y += (dy / d) * (min - d);
    }
  }
};

export const moveUnit = (
  w: World,
  u: Unit,
  dt: number,
  bodies: ReadonlyMap<string, Unit> = w.units,
) => {
  if (w.now < u.dashUntil) {
    u.steerVx = u.dashVx;
    u.steerVy = u.dashVy;

    if (isDashing(w, u)) {
      u.facing = Math.atan2(u.dashVy, u.dashVx);
    }
  } else {
    let tx = 0;
    let ty = 0;

    if (!isRooted(u)) {
      const jumping = w.now < u.jumpUntil;
      const ms = effectiveMoveSpeed(u) * (jumping ? 1.25 : 1);
      let mx = u.moveX;
      let my = u.moveY;
      let mag = Math.hypot(mx, my);

      if (jumping && mag < 0.01) {
        mx = Math.cos(u.facing);
        my = Math.sin(u.facing);
        mag = 1;
      }

      if (mag > 0.01) {
        tx = (mx / mag) * ms;
        ty = (my / mag) * ms;
      }
    }

    const rate = tx !== 0 || ty !== 0 ? MOVE_ACCEL : MOVE_DECEL;
    const a = Math.min(1, rate * dt);
    u.steerVx += (tx - u.steerVx) * a;
    u.steerVy += (ty - u.steerVy) * a;
  }

  let vx = u.steerVx;
  let vy = u.steerVy;

  if (w.now < u.kbUntil) {
    const frac = (u.kbUntil - w.now) / 1000;
    vx += u.kbx * frac;
    vy += u.kby * frac;
  }

  u.vx = vx;
  u.vy = vy;

  const grounded = isDashing(w, u) && w.now >= u.jumpUntil;
  const hops = grounded ? Math.ceil((Math.hypot(vx, vy) * dt) / CAREFUL_STEP) : 1;

  for (let i = 0; i < Math.max(1, hops); i += 1) {
    moveBy(u, (vx * dt) / Math.max(1, hops), (vy * dt) / Math.max(1, hops));

    if (grounded) {
      shoveOffProps(u, bodies);
    }
  }

  if (!isDashing(w, u) && (u.aimX !== 0 || u.aimY !== 0)) {
    u.facing = Math.atan2(u.aimY, u.aimX);
  }
};

const separation = (w: World) => {
  const units = [...w.units.values()].filter((u) => u.alive && u.kind !== "boss");
  const before = units.map((u) => ({ x: u.x, y: u.y }));

  for (let i = 0; i < units.length; i += 1) {
    for (let j = i + 1; j < units.length; j += 1) {
      const a = units[i];
      const b = units[j];

      if (!a || !b) {
        continue;
      }

      const aProp = a.kind === "prop";
      const bProp = b.kind === "prop";

      if (aProp && bProp) {
        continue;
      }

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.radius + b.radius;
      const d2 = dx * dx + dy * dy;

      if (d2 < min * min && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = (min - d) / d / 2;

        if (aProp) {
          b.x += dx * push * 2;
          b.y += dy * push * 2;
        } else if (bProp) {
          a.x -= dx * push * 2;
          a.y -= dy * push * 2;
        } else {
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;
        }
      }
    }
  }

  for (let i = 0; i < units.length; i += 1) {
    const u = units[i];
    const p = before[i];

    if (!u || !p || u.kind === "prop") {
      continue;
    }

    const e = walk(p.x, p.y, u.x, u.y, footing(u.radius));
    u.x = e.x;
    u.y = e.y;
  }
};

const CAMP_BURN_MS = 250;

const burnTrespasser = (
  w: World,
  u: Unit,
  sp: { slot: number; x: number; y: number },
  dt: number,
) => {
  applyKnockback(u, sp.x, sp.y, 10, w);

  if (Math.floor(w.now / CAMP_BURN_MS) === Math.floor((w.now - dt * 1000) / CAMP_BURN_MS)) {
    return;
  }

  const owner = [...w.units.values()].find((o) => o.kind === "hero" && slotOf(o) === sp.slot);
  const source = owner ? `${owner.name}'s camp` : "an enemy camp";
  dealDamage(w, null, u, (SPAWN_GUARD_DPS * CAMP_BURN_MS) / 1000, "pure", { source });
};

const fountains = (w: World, dt: number) => {
  for (const u of w.units.values()) {
    if (u.kind !== "hero" || !u.alive) {
      continue;
    }

    const mySlot = slotOf(u);

    for (const sp of SPAWNS) {
      const d2 = (u.x - sp.x) ** 2 + (u.y - sp.y) ** 2;

      if (sp.slot === mySlot) {
        if (d2 <= SHOP_RADIUS * SHOP_RADIUS && u.hp < u.maxHp) {
          u.hp = Math.min(u.maxHp, u.hp + u.maxHp * FOUNTAIN_HEAL_PER_SEC * dt);
        }
      } else if (d2 <= SPAWN_GUARD_RADIUS * SPAWN_GUARD_RADIUS) {
        burnTrespasser(w, u, sp, dt);
      }
    }
  }
};

const clampAll = (w: World) => {
  for (const u of w.units.values()) {
    const wide = footing(u.radius);
    const r = resolveObstacles(u.x, u.y, wide);
    const c = clampToArena(r.x, r.y, wide);
    const e = u.kind === "prop" ? c : walk(u.x, u.y, c.x, c.y, wide);
    u.x = e.x;
    u.y = e.y;
  }
};

/** One tick of one body's movement as step() resolves it: steering, the shove
 *  out of any immovable prop it walked into, the plateau edge and the arena
 *  clamp. A guest runs this on its own hero to predict it with the host's code.
 *  Shoves between moving bodies are left out — only the host knows where the
 *  others are now; reconciliation absorbs those. */
export const stepBody = (w: World, u: Unit, dt: number, bodies: ReadonlyMap<string, Unit>) => {
  moveUnit(w, u, dt, bodies);
  const fromX = u.x;
  const fromY = u.y;

  shoveOffProps(u, bodies);

  const e = walk(fromX, fromY, u.x, u.y, u.radius);
  const r = resolveObstacles(e.x, e.y, u.radius);
  const c = clampToArena(r.x, r.y, u.radius);
  const s = walk(e.x, e.y, c.x, c.y, u.radius);
  u.x = s.x;
  u.y = s.y;
};

const PODIUM = [
  { x: 0, y: 11.5 },
  { x: -1.9, y: 10.4 },
  { x: 1.9, y: 10.4 },
  { x: 3.7, y: 10.2 },
  { x: -3.7, y: 10.2 },
  { x: 5.5, y: 10 },
] as const;

const LAST_BLOW_MS = 1100;

const endMatch = (w: World, winner: string, name: string) => {
  w.phase = "ended";
  w.winner = winner;

  for (const u of w.units.values()) {
    u.vx = 0;
    u.vy = 0;
    u.lastHitAt = 0;
    u.pendingAttack = null;
  }

  const places = standings(w).toSorted(
    (a, b) => Number(b.team === winner) - Number(a.team === winner),
  );

  for (const [i, u] of places.entries()) {
    const spot = PODIUM[i];

    if (!spot) {
      continue;
    }

    u.alive = true;
    u.aimX = 0;
    u.aimY = 1;
    u.hp = u.maxHp;
    u.statuses = [];
    u.dashUntil = 0;
    u.jumpUntil = 0;
    u.x = spot.x;
    u.y = spot.y;
  }

  w.projectiles.clear();
  w.grounds = [];
  w.strikes = [];
  w.fx.push({ kind: "matchend", t: "notify", text: `${name} WINS` });
};

const checkWin = (w: World) => {
  if (w.phase !== "playing") {
    return;
  }

  if (w.decided) {
    if (w.now - w.decided.at >= LAST_BLOW_MS) {
      endMatch(w, w.decided.team, w.decided.name);
    }

    return;
  }

  const heroes = [...w.units.values()].filter((u) => u.kind === "hero");
  const first = heroes.find((u) => u.kills >= w.killGoal);

  if (first) {
    w.decided = { at: w.now, name: first.name, team: first.team };

    return;
  }

  if (w.gameTime >= w.matchTime) {
    const sorted = [...heroes].toSorted((a, b) => b.kills - a.kills);
    const [top, second] = sorted;

    if (!top) {
      return;
    }

    if (!second || top.kills > second.kills) {
      endMatch(w, top.team, top.name);
    } else {
      w.suddenDeath = true;
      w.killGoal = top.kills + 1;
    }
  }
};

export const step = (w: World, dt: number = SIM_DT) => {
  if (w.phase === "ended") {
    stepProjectiles(w, dt);

    return;
  }

  w.now += dt * 1000;
  w.gameTime += dt;

  for (const u of w.units.values()) {
    expireStatuses(u, w.now);

    if (u.kind === "hero") {
      tickHeroLifecycle(w, u, dt);
    }

    if (u.kind === "prop" && !u.alive && u.respawnAt > 0 && w.now >= u.respawnAt) {
      u.alive = true;
      u.hp = u.maxHp;
      u.respawnAt = 0;
      u.statuses = [];
    }

    if (u.alive) {
      regen(u, dt);
    }

    pruneAssist(u, w.now);
  }

  tickCamps(w);
  tickBots(w);
  drainInputBuffers(w);

  for (const u of w.units.values()) {
    if (!u.alive || u.kind === "boss" || u.kind === "dummy" || u.kind === "prop") {
      continue;
    }

    moveUnit(w, u, dt);
  }

  separation(w);
  resolveAttacks(w);
  stepProjectiles(w, dt);
  tickAbilities(w, dt);
  tickEconomy(w, dt);
  fountains(w, dt);
  clampAll(w);
  cleanupDeadCreeps(w);
  updateLeader(w);
  checkWin(w);
};

export { abilityRankCap, syncAbilityRanks } from "./ranks.ts";

export { ABILITY_KEYS } from "./types.ts";

export { champStatAt } from "../data/champions.ts";

export { NEUTRAL_TEAM } from "../data/config.ts";
