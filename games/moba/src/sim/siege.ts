import type { AbilityKey } from "../data/heroes.ts";
import { BASES } from "../data/map.ts";
import {
  CRYSTALS,
  CRYSTAL_STATS,
  GUARDIAN_RADIUS,
  SIEGE,
  UPGRADE_BY_ID,
  guardianSpot,
  siegeRank,
} from "../data/siege.ts";
import type { UpgradeId } from "../data/siege.ts";
import { dealDamage, isEnemy } from "./combat.ts";
import { applyUpgrade } from "./herokit.ts";
import { dist } from "./math.ts";
import { addStatus, disabled, untargetable } from "./stats.ts";
import type { BossKind, Telegraph, Unit, World } from "./types.ts";
import { nextId } from "./types.ts";

const ABILITY_KEYS: AbilityKey[] = ["Q", "W", "E", "R"];

const crystalKey = (id: string) => `crystal:${id}`;

/** Crystals wait for their first spawn; written into campRespawnAt so it streams. */
export const seedCrystals = (w: World) => {
  for (const c of CRYSTALS) {
    w.campRespawnAt[crystalKey(c.id)] = CRYSTAL_STATS[c.kind].firstAt;
  }
};

export const makeBoss = (kind: BossKind, now: number) => ({
  kind,
  nextAt: now + 1500,
  provokedBy: {},
  step: 0,
});

const spawnCrystal = (w: World, id: string) => {
  const spec = CRYSTALS.find((c) => c.id === id);

  if (!spec) {
    return;
  }

  const st = CRYSTAL_STATS[spec.kind];
  const minutes = w.gameTime / 60;
  const hp = Math.round(st.hp * (1 + minutes * 0.06));

  const u: Unit = {
    alive: true,
    armor: 0,
    attackRange: 0,
    attackSpeedBase: 0,
    baseDamage: 0,
    creep: {
      camp: crystalKey(id),
      ckind: "melee",
      crystal: spec.kind,
      lane: "top",
      spawnWave: w.waveCount,
      waypoints: [],
      wpIdx: 0,
    },
    facing: 1,
    homeX: spec.x,
    homeY: spec.y,
    hp,
    hpRegen: 0,
    id: `x-${id}-${w.seq + 1}`,
    kind: "creep",
    lastAttackAt: 0,
    magicResist: 0,
    maxHp: hp,
    moveSpeedBase: 0,
    neutral: true,
    order: { type: "hold" },
    path: [],
    pathIdx: 0,
    pendingAttack: null,
    projectileSpeed: 0,
    radius: st.radius,
    repathAt: 0,
    statuses: [],
    team: "dire",
    vx: 0,
    vy: 0,
    x: spec.x,
    y: spec.y,
  };

  w.seq += 1;
  w.units.set(u.id, u);
};

/** Respawn broken crystals on their timers (alive ones hold the -1 sentinel). */
export const tickCrystals = (w: World) => {
  const alive = new Set<string>();

  for (const u of w.units.values()) {
    if (u.alive && u.creep?.crystal !== undefined && u.creep.camp !== undefined) {
      alive.add(u.creep.camp);
    }
  }

  for (const c of CRYSTALS) {
    const key = crystalKey(c.id);

    if (alive.has(key)) {
      w.campRespawnAt[key] = -1;
      continue;
    }

    const due = w.campRespawnAt[key] ?? 0;

    if (due === -1) {
      w.campRespawnAt[key] = w.gameTime + CRYSTAL_STATS[c.kind].respawnSec;
    } else if (w.gameTime >= due) {
      spawnCrystal(w, c.id);
      w.campRespawnAt[key] = -1;
    }
  }
};

/** Siege keeps: the ancient becomes a Guardian at the gate that fights back. */
export const armGuardian = (w: World, u: Unit) => {
  const spot = guardianSpot(u.team);
  u.x = spot.x;
  u.y = spot.y;
  u.radius = GUARDIAN_RADIUS;
  u.maxHp = SIEGE.guardianHp;
  u.hp = SIEGE.guardianHp;
  u.armor = SIEGE.guardianArmor;
  u.baseDamage = SIEGE.guardianDamage;
  u.attackRange = SIEGE.guardianRange;
  u.attackSpeedBase = 0.8;
  u.projectileSpeed = 900;
  u.facing = u.team === "radiant" ? 1 : -1;
  u.boss = makeBoss("guardian", w.now);
};

/** No levels or mana: Arcana sets every ability's rank. */
export const applySiegeRanks = (u: Unit) => {
  const h = u.hero;

  if (!h) {
    return;
  }

  for (const key of ABILITY_KEYS) {
    h.abilities[key].rank = siegeRank(key, h.upgrades.arcana);
  }
};

export const upgradeCost = (u: Unit, id: UpgradeId) => {
  const tier = u.hero?.upgrades[id] ?? 0;

  return UPGRADE_BY_ID[id].costs[tier] ?? null;
};

/** Buy the next Armory tier: at the hero's own keep, gold in hand. */
export const buyUpgrade = (w: World, u: Unit, id: UpgradeId) => {
  const h = u.hero;

  if (!h || !u.alive) {
    return false;
  }

  const home = BASES[u.team];

  if (dist(u, home.fountain) > home.shopRadius) {
    return false;
  }

  const cost = upgradeCost(u, id);

  if (cost === null || h.gold < cost) {
    return false;
  }

  h.gold -= cost;
  h.upgrades[id] += 1;
  applyUpgrade(u);

  if (id === "arcana") {
    applySiegeRanks(u);
  }

  return true;
};

const PROVOKE_MS = 7000;
const GRIM_LEASH = 640;

/** Grimhorn is being hit by someone standing beyond its leash: it resets instead of soaking free damage. */
export const kitedFromOutside = (w: World, u: Unit) => {
  const home = { x: u.homeX ?? u.x, y: u.homeY ?? u.y };

  for (const [id, at] of Object.entries(u.boss?.provokedBy ?? {})) {
    const t = w.units.get(id);

    if (w.now - at <= PROVOKE_MS && t?.alive === true && dist(t, home) > GRIM_LEASH) {
      return true;
    }
  }

  return false;
};

/** Who a boss is fighting: Grimhorn only those who hit it lately and stay near
 *  its court; a Guardian any enemy hero that walks up to its gate. */
export const bossTarget = (w: World, u: Unit) => {
  const b = u.boss;

  if (!b) {
    return null;
  }

  let best: Unit | null = null;
  let bestD = Infinity;

  if (b.kind === "guardian") {
    for (const t of w.units.values()) {
      if (t.kind !== "hero" || !t.alive || t.team === u.team || untargetable(t)) {
        continue;
      }

      const d = dist(u, t);

      if (d < 660 && d < bestD) {
        bestD = d;
        best = t;
      }
    }

    return best;
  }

  const home = { x: u.homeX ?? u.x, y: u.homeY ?? u.y };

  for (const [id, at] of Object.entries(b.provokedBy)) {
    const t = w.units.get(id);

    if (w.now - at > PROVOKE_MS || !t || !t.alive || untargetable(t)) {
      continue;
    }

    if (dist(t, home) > GRIM_LEASH) {
      continue;
    }

    const d = dist(u, t);

    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }

  return best;
};

const telegraph = (
  w: World,
  owner: Unit,
  t: Omit<Telegraph, "id" | "ownerId" | "team" | "startAt" | "neutral">,
) => {
  w.telegraphs.push({
    ...t,
    id: nextId(w, "tg"),
    neutral: owner.neutral === true,
    ownerId: owner.id,
    startAt: w.now,
    team: owner.team,
  });
};

const nearbyFoes = (w: World, u: Unit, r: number) => {
  const out: Unit[] = [];

  for (const t of w.units.values()) {
    if (t.kind === "hero" && t.alive && isEnemy(u, t) && dist(u, t) <= r) {
      out.push(t);
    }
  }

  return out;
};

const castGrimhorn = (w: World, u: Unit, target: Unit, step: number) => {
  const min = w.gameTime / 60;
  const ang = Math.atan2(target.y - u.y, target.x - u.x);
  const kiting = dist(u, target) > 420;

  switch (kiting ? 1 : step % 3) {
    case 0: {
      telegraph(w, u, {
        ang: 0,
        arc: Math.PI,
        damage: 150 + min * 8,
        hitAt: w.now + 1000,
        r: 270,
        zone: "circle",
        slowPct: 0.3,
        x: u.x,
        y: u.y,
      });
      break;
    }

    case 1: {
      const foes = nearbyFoes(w, u, 620).slice(0, 3);

      for (const f of foes.length > 0 ? foes : [target]) {
        telegraph(w, u, {
          ang: 0,
          arc: Math.PI,
          damage: 170 + min * 8,
          hitAt: w.now + 1150,
          r: 150,
          zone: "circle",
          slowPct: 0,
          x: f.x,
          y: f.y,
        });
      }

      break;
    }

    default: {
      telegraph(w, u, {
        ang,
        arc: (55 * Math.PI) / 180,
        damage: 200 + min * 10,
        hitAt: w.now + 800,
        r: 360,
        zone: "cone",
        slowPct: 0,
        x: u.x,
        y: u.y,
      });
    }
  }
};

const castGuardian = (w: World, u: Unit, target: Unit, step: number) => {
  const min = w.gameTime / 60;
  const ang = Math.atan2(target.y - u.y, target.x - u.x);
  const crowd = nearbyFoes(w, u, 440).length;

  if (crowd >= 2 && step % 2 === 1) {
    telegraph(w, u, {
      ang: 0,
      arc: Math.PI,
      damage: 170 + min * 6,
      hitAt: w.now + 1300,
      r: 430,
      zone: "circle",
      slowPct: 0.35,
      x: u.x,
      y: u.y,
    });

    return;
  }

  if (step % 2 === 0) {
    telegraph(w, u, {
      ang: 0,
      arc: Math.PI,
      damage: 240 + min * 8,
      hitAt: w.now + 1000,
      r: 190,
      zone: "circle",
      slowPct: 0,
      x: target.x,
      y: target.y,
    });
  } else {
    telegraph(w, u, {
      ang,
      arc: (55 * Math.PI) / 180,
      damage: 190 + min * 6,
      hitAt: w.now + 900,
      r: 420,
      zone: "cone",
      slowPct: 0.25,
      x: u.x,
      y: u.y,
    });
  }
};

const BOSS_BEAT_MS = { grimhorn: 3200, guardian: 3800 } satisfies Record<BossKind, number>;

/** Bosses wind up a telegraphed attack every beat while they have a foe. */
export const tickBosses = (w: World) => {
  for (const u of w.units.values()) {
    const b = u.boss;

    if (!b || !u.alive) {
      continue;
    }

    const fresh = Object.entries(b.provokedBy).filter(([, at]) => w.now - at <= PROVOKE_MS);

    if (fresh.length !== Object.keys(b.provokedBy).length) {
      b.provokedBy = Object.fromEntries(fresh);
    }

    if (w.now < b.nextAt || disabled(u)) {
      continue;
    }

    const target = bossTarget(w, u);

    if (!target) {
      b.nextAt = w.now + 600;
      continue;
    }

    if (b.kind === "grimhorn") {
      castGrimhorn(w, u, target, b.step);
    } else {
      castGuardian(w, u, target, b.step);
    }

    u.facing = target.x >= u.x ? 1 : -1;
    b.step += 1;
    b.nextAt = w.now + BOSS_BEAT_MS[b.kind];
  }
};

const inTelegraph = (g: Telegraph, v: Unit) => {
  const dx = v.x - g.x;
  const dy = v.y - g.y;
  const d = Math.hypot(dx, dy);

  if (d > g.r + v.radius * 0.6) {
    return false;
  }

  if (g.zone === "circle") {
    return true;
  }

  let diff = Math.abs(Math.atan2(dy, dx) - g.ang);

  if (diff > Math.PI) {
    diff = Math.PI * 2 - diff;
  }

  return d < v.radius || diff <= g.arc;
};

const telegraphHits = (g: Telegraph, v: Unit) => {
  if (!v.alive || v.kind === "structure" || v.creep?.crystal !== undefined) {
    return false;
  }

  if (g.neutral) {
    return v.neutral !== true;
  }

  return v.neutral !== true && v.team !== g.team;
};

/** Land the telegraphs whose time has come. A dead owner's warnings still land. */
export const tickTelegraphs = (w: World) => {
  if (w.telegraphs.length === 0) {
    return;
  }

  const keep: Telegraph[] = [];

  for (const g of w.telegraphs) {
    if (w.now < g.hitAt) {
      keep.push(g);
      continue;
    }

    const owner = w.units.get(g.ownerId) ?? null;
    w.fx.push({ ang: g.ang, arc: g.arc, r: g.r, zone: g.zone, t: "slam", x: g.x, y: g.y });

    for (const v of w.units.values()) {
      if (!telegraphHits(g, v) || untargetable(v) || !inTelegraph(g, v)) {
        continue;
      }

      dealDamage(w, owner, v, g.damage, "magic", {});

      if (g.slowPct > 0 && v.alive) {
        addStatus(v, {
          id: `tele:${g.id}`,
          kind: "slow",
          pct: g.slowPct,
          until: w.now + 1500,
        });
      }
    }
  }

  w.telegraphs = keep;
};
