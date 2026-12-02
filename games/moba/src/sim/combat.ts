import {
  CREEPS,
  ECON,
  STRUCTS,
  TOWER_RAMP_MAX,
  attackIntervalMs,
  enemyOf,
  levelForXp,
  respawnTime,
} from "../data/config.ts";
import type { DamageType } from "../data/config.ts";
import { HERO_BY_ID, valAt } from "../data/heroes.ts";
import {
  CRYSTAL_STATS,
  SHOT_CADENCE,
  SHOT_MIN_SPEED,
  SHOT_RADIUS,
  SHOT_RANGE_PAD,
  SHOT_WINDUP_MELEE,
  SHOT_WINDUP_RANGED,
  SIEGE,
  SWING_HALF_ARC,
  SWING_REACH,
} from "../data/siege.ts";
import { dist, dist2 } from "./math.ts";
import {
  absorbShield,
  addStatus,
  computeDamage,
  disabled,
  effectiveAttackDamage,
  effectiveAttackSpeed,
  lifestealPct,
  outgoingMult,
  spellAmp,
  tauntTarget,
  untargetable,
} from "./stats.ts";
import { applyHeroLevel } from "./herokit.ts";
import type { HeroState, Projectile, ProjectileHit, Unit, World } from "./types.ts";
import { nextId, rand } from "./types.ts";

export const isEnemy = (a: Unit, b: Unit) => {
  if (a.neutral === true || b.neutral === true) {
    return !(a.neutral === true && b.neutral === true);
  }

  return a.team !== b.team;
};

export const targetable = (v: Unit, opts: { allowStructure?: boolean } = {}) => {
  if (!v.alive) {
    return false;
  }

  if (untargetable(v)) {
    return false;
  }

  if (v.kind === "structure") {
    if (opts.allowStructure === false) {
      return false;
    }

    return v.structure?.attackable ?? false;
  }

  return true;
};

const hurtAlliedHeroInRange = (w: World, u: Unit, t: Unit, range: number) => {
  for (const v of w.units.values()) {
    const at = v.hero?.recentDamageFrom[t.id];

    if (at !== undefined && w.now - at <= 1500 && v.team === u.team && v.alive) {
      return dist(u, v) <= range;
    }
  }

  return false;
};

const swingTargetId = (t: Unit) => {
  const pending = t.pendingAttack?.targetId;

  if (pending !== undefined && pending !== "") {
    return pending;
  }

  return t.order.type === "attackUnit" ? t.order.targetId : null;
};

const attacksAlliedHeroInRange = (w: World, u: Unit, t: Unit, range: number) => {
  const victimId = swingTargetId(t);

  if (victimId === null || victimId === "") {
    return hurtAlliedHeroInRange(w, u, t, range);
  }

  const victim = w.units.get(victimId);

  return (
    victim !== undefined &&
    victim.kind === "hero" &&
    victim.team === u.team &&
    dist(u, victim) <= range
  );
};

const acquireForStructure = (w: World, u: Unit, range: number) => {
  let creep: Unit | null = null;
  let creepD = Infinity;
  let hero: Unit | null = null;
  let heroD = Infinity;
  let priorityHero: Unit | null = null;

  for (const t of w.units.values()) {
    if (!isEnemy(u, t) || !t.alive || untargetable(t)) {
      continue;
    }

    if (t.kind === "structure" || t.creep?.crystal !== undefined) {
      continue;
    }

    const d2 = dist2(u, t);

    if (d2 > range * range) {
      continue;
    }

    if (t.kind === "creep") {
      if (d2 < creepD) {
        creepD = d2;
        creep = t;
      }
    } else if (t.kind === "hero") {
      if (d2 < heroD) {
        heroD = d2;
        hero = t;
      }

      if (attacksAlliedHeroInRange(w, u, t, range)) {
        priorityHero = t;
      }
    }
  }

  return priorityHero ?? creep ?? hero;
};

const autoTargetable = (t: Unit) =>
  targetable(t, { allowStructure: true }) && t.creep?.crystal === undefined;

/** Nearest enemy a unit may auto-attack given its order + standard aggro. */
export const acquireTarget = (w: World, u: Unit) => {
  const taunt = tauntTarget(u);

  if (taunt !== null && taunt !== "") {
    const t = w.units.get(taunt);

    if (t && targetable(t, { allowStructure: true })) {
      return t;
    }
  }

  if (u.order.type === "attackUnit") {
    const t = w.units.get(u.order.targetId);

    if (t && isEnemy(u, t) && targetable(t, { allowStructure: true })) {
      return t;
    }
  }

  const range = u.attackRange + u.radius;

  if (u.kind === "structure") {
    return acquireForStructure(w, u, range);
  }

  let best: Unit | null = null;
  let bestD = Infinity;
  let bestStruct: Unit | null = null;
  let bestStructD = Infinity;

  for (const t of w.units.values()) {
    if (!isEnemy(u, t)) {
      continue;
    }

    const d2 = dist2(u, t);

    if (d2 > range * range || !autoTargetable(t)) {
      continue;
    }

    const bias = u.pendingAttack?.targetId === t.id ? 0.8 : 1;
    const score = d2 * bias;

    if (t.kind === "structure") {
      if (score < bestStructD) {
        bestStructD = score;
        bestStruct = t;
      }
    } else if (score < bestD) {
      bestD = score;
      best = t;
    }
  }

  return best ?? bestStruct;
};

const attackSpeedVsTarget = (u: Unit, target: Unit) => {
  const markId = `markAS:${target.id}`;
  let bonus = 0;

  for (const s of u.statuses) {
    if (s.kind === "attackSpeed" && s.id === markId) {
      bonus += s.amount;
    }
  }

  return bonus;
};

const attackWindup = (u: Unit) => {
  if (u.kind === "structure") {
    return 80;
  }

  return u.projectileSpeed > 0 ? 180 : 230;
};

/** Begin a wind-up attack if off cooldown and a target is in range. */
export const tryAttack = (w: World, u: Unit, target: Unit) => {
  if (u.pendingAttack) {
    return;
  }

  const interval = attackIntervalMs(effectiveAttackSpeed(u, attackSpeedVsTarget(u, target)));

  if (w.now - u.lastAttackAt < interval) {
    return;
  }

  u.lastAttackAt = w.now;
  u.facing = target.x >= u.x ? 1 : -1;
  const windup = attackWindup(u);
  u.pendingAttack = { resolveAt: w.now + windup, targetId: target.id };
};

const boomtinkerBuildingBonus = (u: Unit, target: Unit) => {
  if (target.kind !== "structure" || u.hero?.defId !== "boomtinker") {
    return 0;
  }

  const { rank } = u.hero.abilities.E;

  if (rank <= 0) {
    return 0;
  }

  const def = HERO_BY_ID.boomtinker?.abilities.E;

  return def ? valAt(def.values.passiveBuildingPct, rank) : 0;
};

const attackProjectileKind: (u: Unit) => Projectile["kind"] = (u) => {
  if (u.kind === "structure") {
    return "tower";
  }

  if (u.hero?.defId === "stormcaller" || u.creep?.ckind === "ranged") {
    return "arrow";
  }

  return "bolt";
};

const spawnAttackProjectile = (w: World, u: Unit, target: Unit, dmg: number) => {
  const kind = attackProjectileKind(u);
  const windfoot = u.statuses.some((s) => s.kind === "speed" && s.id === "stormcaller:E:ms");

  const onHit: ProjectileHit = windfoot
    ? { duration: 0.8, pct: 0.12, tag: "slow" }
    : { tag: "none" };

  const p: Projectile = {
    damage: dmg,
    dtype: "physical",
    id: nextId(w, "p"),
    kind,
    onHit,
    ownerId: u.id,
    radius: 0,
    speed: u.projectileSpeed,
    targetId: target.id,
    team: u.team,
    tx: target.x,
    ty: target.y,
    x: u.x,
    y: u.y - 20,
  };

  w.projectiles.set(p.id, p);
};

const heroName = (u: Unit) => (u.hero ? (HERO_BY_ID[u.hero.defId]?.name ?? u.hero.defId) : u.id);

const nearbyEnemyHeroes = (w: World, victim: Unit, radius: number) => {
  const out: Unit[] = [];
  const r2 = radius * radius;

  for (const u of w.units.values()) {
    if (u.kind !== "hero" || !u.alive || !isEnemy(u, victim)) {
      continue;
    }

    if (dist2(u, victim) <= r2) {
      out.push(u);
    }
  }

  return out;
};

export const grantXp = (w: World, hero: Unit, xp: number) => {
  if (!hero.hero || w.mode === "siege") {
    return;
  }

  hero.hero.xp += xp;
  const newLevel = levelForXp(hero.hero.xp);

  while (hero.hero.level < newLevel) {
    hero.hero.level += 1;
    hero.hero.abilityPoints += 1;
    applyHeroLevel(hero);
    w.fx.push({ t: "levelup", unitId: hero.id, x: hero.x, y: hero.y });
  }
};

const awardCreepKill = (w: World, victim: Unit, killer: Unit | null) => {
  if (!victim.creep) {
    return;
  }

  const cs = victim.creep;

  if (cs.crystal !== undefined) {
    if (killer) {
      payTeam(w, killer.team, CRYSTAL_STATS[cs.crystal].gold, victim, "crystal");
    }

    return;
  }

  if (cs.boss === true && w.mode === "siege") {
    if (killer && killer.neutral !== true) {
      siegeBossReward(w, killer);
    }

    return;
  }

  const def = CREEPS[cs.ckind];
  const [lo, hi] = cs.goldOverride ?? def.goldBounty;
  const xpBounty = cs.xpOverride ?? def.xpBounty;
  const denied = victim.neutral !== true && killer !== null && killer.team === victim.team;

  if (killer && killer.hero) {
    if (denied) {
      killer.hero.denies += 1;
    } else {
      const gold = Math.round(lo + rand(w) * (hi - lo));
      killer.hero.gold += gold;
      killer.hero.lastHits += 1;
      w.fx.push({ amount: gold, heroId: killer.id, t: "gold", x: victim.x, y: victim.y - 20 });

      if (cs.boss === true) {
        addStatus(killer, { kind: "aegis", until: w.now + 300_000 });
        w.fx.push(
          {
            t: "notify",
            text: `${heroName(killer)}'s team slew Roshan — Aegis claimed!`,
            tone: "good",
          },
          { t: "levelup", unitId: killer.id, x: killer.x, y: killer.y },
        );
      }
    }
  }

  const recipients = nearbyEnemyHeroes(w, victim, ECON.xpShareRadius);

  if (recipients.length > 0) {
    const xpEach = (xpBounty * (denied ? ECON.denyXpFraction : 1)) / recipients.length;

    for (const h of recipients) {
      grantXp(w, h, xpEach);
    }
  }
};

const payTeam = (w: World, team: Unit["team"], amount: number, at: Unit, source: string) => {
  for (const u of w.units.values()) {
    if (u.kind === "hero" && u.hero && u.team === team && u.neutral !== true) {
      u.hero.gold += amount;
    }
  }

  w.fx.push({ amount, source, t: "teamGold", team, x: at.x, y: at.y - at.radius - 10 });
};

const siegeBossReward = (w: World, killer: Unit) => {
  const { team } = killer;
  payTeam(w, team, SIEGE.bossTeamGold, killer, "boss");

  for (const u of w.units.values()) {
    if (u.kind === "hero" && u.team === team) {
      addStatus(u, {
        id: "boss-might",
        kind: "might",
        pct: SIEGE.bossBuffPct,
        until: w.now + SIEGE.bossBuffSec * 1000,
      });

      if (u.alive) {
        w.fx.push({ t: "levelup", unitId: u.id, x: u.x, y: u.y });
      }
    }
  }
};

const refundUltimate = (u: Unit | null, ms: number) => {
  const slot = u?.hero?.abilities.R;

  if (slot) {
    slot.readyAt -= ms;
  }
};

const heroBounty = (w: World, vh: HeroState, killer: Unit | null) => {
  const streak = vh.killStreak;

  const streakBonus =
    streak >= 1 ? Math.min(ECON.streakBonusCap, ECON.streakBonusPerKill * streak) : 0;

  const base =
    w.mode === "siege"
      ? SIEGE.heroKillBounty
      : ECON.heroKillBaseBounty + ECON.heroKillPerLevel * vh.level;

  const shutdown = streak >= 3 && killer ? ECON.shutdownBonus : 0;

  return base + streakBonus + shutdown;
};

const killAssisters = (w: World, victim: Unit, vh: HeroState, killer: Unit | null) => {
  const assisters: Unit[] = [];

  for (const [id, t] of Object.entries(vh.recentDamageFrom)) {
    if (w.now - t > 15_000) {
      continue;
    }

    const h = w.units.get(id);

    if (h && h.hero && h.team !== victim.team && h.alive && h !== killer) {
      assisters.push(h);
    }
  }

  return assisters;
};

const awardHeroKill = (w: World, victim: Unit, killer: Unit | null) => {
  const vh = victim.hero;

  if (!vh) {
    return;
  }

  const bounty = heroBounty(w, vh, killer);
  const assisters = killAssisters(w, victim, vh, killer);

  if (w.mode === "siege") {
    refundUltimate(killer, SIEGE.ultKillRefundMs);

    for (const a of assisters) {
      refundUltimate(a, SIEGE.ultAssistRefundMs);
    }
  }

  if (killer && killer.hero && killer.team !== victim.team) {
    killer.hero.gold += Math.round(bounty);
    killer.hero.kills += 1;
    killer.hero.killStreak += 1;
    w.fx.push(
      {
        amount: Math.round(bounty),
        heroId: killer.id,
        t: "gold",
        x: killer.x,
        y: killer.y - 20,
      },
      { killer: heroName(killer), t: "kill", team: killer.team, victim: heroName(victim) },
    );
  } else {
    w.fx.push({ killer: "", t: "kill", team: enemyOf(victim.team), victim: heroName(victim) });
  }

  if (assisters.length > 0) {
    const each = Math.round((bounty * ECON.assistFraction) / assisters.length);

    for (const a of assisters) {
      const ah = a.hero;

      if (!ah) {
        continue;
      }

      ah.gold += each;
      ah.assists += 1;
    }
  }

  const recipients = nearbyEnemyHeroes(w, victim, ECON.xpShareRadius);
  const xpTotal = 100 + vh.level * 40;

  if (recipients.length > 0) {
    for (const h of recipients) {
      grantXp(w, h, xpTotal / recipients.length);
    }
  }

  vh.recentDamageFrom = {};
};

const onStructureDown = (w: World, victim: Unit, killer: Unit | null) => {
  const st = victim.structure;

  if (!st) {
    return;
  }

  const def = STRUCTS[st.tier];
  w.fx.push({ t: "structureDown", team: victim.team, tier: st.tier, x: victim.x, y: victim.y });

  if (killer && killer.hero && killer.team !== victim.team) {
    killer.hero.gold += def.bountyLocal;
  }

  const winnerTeam = enemyOf(victim.team);

  for (const u of w.units.values()) {
    if (u.kind === "hero" && u.hero && u.team === winnerTeam) {
      u.hero.gold += def.bountyTeam;
    }
  }

  if (st.tier === "ancient") {
    w.phase = "ended";
    w.winner = winnerTeam;
  }
};

const handleDeath = (w: World, victim: Unit, killer: Unit | null) => {
  if (!victim.alive) {
    return;
  }

  victim.alive = false;
  victim.hp = 0;
  victim.pendingAttack = null;
  victim.order = { type: "idle" };
  victim.path = [];
  w.fx.push({ kind: victim.kind, t: "death", unitId: victim.id, x: victim.x, y: victim.y });

  if (victim.kind === "creep") {
    awardCreepKill(w, victim, killer);
  } else if (victim.kind === "hero" && victim.hero) {
    awardHeroKill(w, victim, killer);
    const h = victim.hero;

    if (h.channel) {
      const eff = h.channel.effect;
      h.channel = null;
      w.groundEffects = w.groundEffects.filter(
        (g) => !(g.ownerId === victim.id && g.effect === eff && g.channel === true),
      );
    }

    h.killStreak = 0;
    h.deaths += 1;
    const aeg = victim.statuses.find((s) => s.kind === "aegis");

    if (aeg) {
      victim.statuses = [];
      victim.alive = true;
      victim.hp = victim.maxHp;
      victim.mp = victim.maxMp;
      victim.pendingAttack = null;
      victim.order = { type: "idle" };
      w.fx.push(
        {
          t: "notify",
          text: `${heroName(victim)} is reborn by the Aegis!`,
          tone: "neutral",
        },
        { t: "levelup", unitId: victim.id, x: victim.x, y: victim.y },
      );
    } else {
      const wait =
        w.mode === "siege"
          ? Math.min(SIEGE.respawnCap, SIEGE.respawnBase + (SIEGE.respawnPerMin * w.gameTime) / 60)
          : respawnTime(h.level);

      h.respawnAt = w.now + wait * 1000;
    }
  } else if (victim.kind === "structure") {
    onStructureDown(w, victim, killer);
  }
};

const scaleRawDamage = (attacker: Unit | null, victim: Unit, raw: number, opts: DamageOpts) => {
  let amount = raw;

  if (attacker) {
    amount *= outgoingMult(attacker);
  }

  if (
    opts.structureBonusPct !== undefined &&
    opts.structureBonusPct !== 0 &&
    victim.kind === "structure"
  ) {
    amount *= 1 + opts.structureBonusPct / 100;
  }

  if (attacker?.kind === "creep" && attacker.creep && victim.kind === "structure") {
    amount *= CREEPS[attacker.creep.ckind].structureDamageMult;
  }

  if (
    victim.kind === "creep" &&
    victim.creep?.ckind === "siege" &&
    attacker &&
    attacker.kind !== "structure"
  ) {
    amount *= CREEPS.siege.incomingFromUnitsMult;
  }

  return amount;
};

const applyLifesteal = (attacker: Unit, leftover: number, opts: DamageOpts) => {
  const ls = opts.noLifesteal === true ? 0 : lifestealPct(attacker);

  if (ls > 0 && leftover > 0) {
    attacker.hp = Math.min(attacker.maxHp, attacker.hp + leftover * ls);
  }
};

const pushHitFx = (
  w: World,
  attacker: Unit | null,
  victim: Unit,
  leftover: number,
  dtype: DamageType,
  opts: DamageOpts,
) => {
  let nx = 0;
  let ny = -1;

  if (attacker) {
    const dx = victim.x - attacker.x;
    const dy = victim.y - attacker.y;
    const d = Math.hypot(dx, dy);

    if (d > 0.01) {
      nx = dx / d;
      ny = dy / d;
    }
  }

  w.fx.push({
    amount: Math.round(leftover),
    attackerHero: attacker?.hero?.defId,
    crit: opts.crit,
    dtype,
    isAttack: opts.isAttack,
    nx,
    ny,
    t: "hit",
    targetId: victim.id,
    x: victim.x,
    y: victim.y - victim.radius,
  });
};

const noteAttacker = (w: World, attacker: Unit | null, victim: Unit) => {
  if (!attacker) {
    return;
  }

  if (victim.boss) {
    victim.boss.provokedBy[attacker.id] = w.now;
  }

  if (victim.hero) {
    victim.hero.recentDamageFrom[attacker.id] = w.now;
  }
};

export const dealDamage = (
  w: World,
  attacker: Unit | null,
  victim: Unit,
  raw: number,
  dtype: DamageType,
  opts: DamageOpts,
) => {
  if (!victim.alive) {
    return;
  }

  if (victim.kind === "structure" && victim.structure?.attackable === false) {
    return;
  }

  const amount = scaleRawDamage(attacker, victim, raw, opts);
  const final = computeDamage(victim, amount, dtype, opts.attackerSpellAmp ?? 0);

  if (
    opts.isAttack === true &&
    attacker &&
    attacker.kind === "hero" &&
    dist(attacker, victim) < 200
  ) {
    const refl = victim.statuses.find((s) => s.kind === "reflect");

    if (refl && refl.kind === "reflect" && attacker.projectileSpeed === 0) {
      dealDamage(w, victim, attacker, final * refl.pct, "physical", {});
    }
  }

  const leftover = absorbShield(victim, final);
  victim.hp -= leftover;

  noteAttacker(w, attacker, victim);

  if (attacker && attacker.hero && opts.isAttack === true) {
    applyLifesteal(attacker, leftover, opts);
  }

  if (leftover > 0) {
    pushHitFx(w, attacker, victim, leftover, dtype, opts);
  }

  if (victim.hp <= 0) {
    handleDeath(w, victim, attacker);
  }
};

const applySplash = (w: World, u: Unit, target: Unit, dmg: number) => {
  const sp = u.statuses.find((s) => s.kind === "splashAttacks");

  if (!sp || sp.kind !== "splashAttacks") {
    return;
  }

  sp.left -= 1;

  for (const o of w.units.values()) {
    if (o === target || !isEnemy(u, o) || !o.alive || untargetable(o)) {
      continue;
    }

    if (dist(o, target) <= sp.radius) {
      dealDamage(w, u, o, dmg * sp.pct, "physical", {});
    }
  }

  if (sp.left <= 0) {
    u.statuses = u.statuses.filter((s) => s !== sp);
  }
};

const aimedVictim = (owner: Unit | null, team: Unit["team"], v: Unit) => {
  if (!v.alive || (owner !== null && v.id === owner.id)) {
    return false;
  }

  if (v.neutral !== true && v.team === team) {
    return false;
  }

  return targetable(v, { allowStructure: true });
};

/** Shots and swings hit a body at its chest, not its feet. */
export const BODY_LIFT = 16;

/**
 * Begin an aimed basic attack along (ax, ay): heroes' attacks in both modes.
 * Returns whether one started (off cooldown, nothing already winding up).
 */
export const tryAimedAttack = (w: World, u: Unit, ax: number, ay: number) => {
  if (u.pendingAttack || !u.alive) {
    return false;
  }

  const interval = attackIntervalMs(effectiveAttackSpeed(u)) / SHOT_CADENCE;

  if (w.now - u.lastAttackAt < interval) {
    return false;
  }

  const len = Math.hypot(ax, ay);

  if (len < 1e-3) {
    return false;
  }

  const dx = ax / len;
  const dy = ay / len;
  u.lastAttackAt = w.now;

  if (Math.abs(dx) > 0.05) {
    u.facing = dx >= 0 ? 1 : -1;
  }

  const windup = u.projectileSpeed > 0 ? SHOT_WINDUP_RANGED : SHOT_WINDUP_MELEE;
  u.pendingAttack = { aimX: dx, aimY: dy, resolveAt: w.now + windup, targetId: "" };

  return true;
};

const swingTargets = (w: World, u: Unit, dx: number, dy: number, reach: number) => {
  const hits: { v: Unit; d: number }[] = [];
  const ang = Math.atan2(dy, dx);

  for (const v of w.units.values()) {
    if (!aimedVictim(u, u.team, v)) {
      continue;
    }

    const ox = v.x - u.x;
    const oy = v.y - u.y;
    const d = Math.hypot(ox, oy);
    const edge = d - v.radius;

    if (edge > reach) {
      continue;
    }

    let diff = Math.abs(Math.atan2(oy, ox) - ang);

    if (diff > Math.PI) {
      diff = Math.PI * 2 - diff;
    }

    const slack = d > 1 ? Math.asin(Math.min(1, v.radius / d)) : Math.PI;

    if (edge <= 0 || diff <= SWING_HALF_ARC + slack) {
      hits.push({ d, v });
    }
  }

  return hits.toSorted((a, b) => a.d - b.d);
};

const aimedDamage = (w: World, u: Unit) => {
  let dmg = effectiveAttackDamage(u) / SHOT_CADENCE;
  const emp = u.statuses.find((s) => s.kind === "empowerNextAttack");

  if (emp && emp.kind === "empowerNextAttack") {
    dmg += emp.bonus;
    u.statuses = u.statuses.filter((s) => s !== emp);
  }

  return dmg * (0.92 + rand(w) * 0.16);
};

const resolveAimed = (w: World, u: Unit, dx: number, dy: number) => {
  const dmg = aimedDamage(w, u);

  if (u.projectileSpeed > 0) {
    const left = u.attackRange + SHOT_RANGE_PAD;
    const windfoot = u.statuses.some((s) => s.kind === "speed" && s.id === "stormcaller:E:ms");
    const x = u.x + dx * 18;
    const y = u.y - BODY_LIFT + dy * 18;

    const p: Projectile = {
      aimed: { dirX: dx, dirY: dy, hitR: SHOT_RADIUS, left },
      damage: dmg,
      dtype: "physical",
      id: nextId(w, "p"),
      kind: attackProjectileKind(u),
      onHit: windfoot ? { duration: 0.8, pct: 0.12, tag: "slow" } : { tag: "none" },
      ownerId: u.id,
      radius: 0,
      speed: Math.max(SHOT_MIN_SPEED, u.projectileSpeed * 1.25),
      targetId: null,
      team: u.team,
      tx: x + dx * left,
      ty: y + dy * left,
      x,
      y,
    };

    w.projectiles.set(p.id, p);

    return;
  }

  const reach = u.attackRange + SWING_REACH;
  w.fx.push({
    ang: Math.atan2(dy, dx),
    hero: u.hero?.defId,
    r: reach,
    t: "swing",
    team: u.team,
    x: u.x,
    y: u.y,
  });
  const hits = swingTargets(w, u, dx, dy, reach);
  const first = hits[0]?.v;

  if (first) {
    applySplash(w, u, first, dmg);
  }

  for (const { v } of hits) {
    dealDamage(w, u, v, dmg, "physical", {
      attackerSpellAmp: spellAmp(u),
      isAttack: true,
      structureBonusPct: boomtinkerBuildingBonus(u, v),
    });
  }
};

const aimedHit = (w: World, p: Projectile, x2: number, y2: number, hitR: number) => {
  const owner = w.units.get(p.ownerId) ?? null;
  const sx = x2 - p.x;
  const sy = y2 - p.y;
  const seg2 = sx * sx + sy * sy;
  let best: Unit | null = null;
  let bestT = Infinity;

  for (const v of w.units.values()) {
    if (!aimedVictim(owner, p.team, v)) {
      continue;
    }

    const cx = v.x - p.x;
    const cy = v.y - BODY_LIFT - p.y;
    const t = seg2 < 1e-6 ? 0 : Math.max(0, Math.min(1, (cx * sx + cy * sy) / seg2));
    const px = p.x + sx * t - v.x;
    const py = p.y + sy * t - (v.y - BODY_LIFT);
    const r = v.radius + hitR;

    if (px * px + py * py <= r * r && t < bestT) {
      bestT = t;
      best = v;
    }
  }

  return best ? { t: bestT, v: best } : null;
};

const stepAimed = (w: World, p: Projectile, dt: number) => {
  const a = p.aimed;

  if (!a) {
    return;
  }

  const travel = Math.min(p.speed * dt, a.left);
  const x2 = p.x + a.dirX * travel;
  const y2 = p.y + a.dirY * travel;
  const hit = aimedHit(w, p, x2, y2, a.hitR);

  if (hit) {
    const owner = w.units.get(p.ownerId) ?? null;
    p.x += (x2 - p.x) * hit.t;
    p.y += (y2 - p.y) * hit.t;

    if (owner) {
      applySplash(w, owner, hit.v, p.damage);
    }

    dealDamage(w, owner, hit.v, p.damage, p.dtype, {
      attackerSpellAmp: owner ? spellAmp(owner) : 0,
      isAttack: true,
      structureBonusPct: owner ? boomtinkerBuildingBonus(owner, hit.v) : 0,
    });

    if (p.onHit?.tag === "slow") {
      addStatus(hit.v, {
        id: `pslow:${p.id}`,
        kind: "slow",
        pct: p.onHit.pct,
        until: w.now + p.onHit.duration * 1000,
      });
    }

    w.projectiles.delete(p.id);

    return;
  }

  p.x = x2;
  p.y = y2;
  a.left -= travel;

  if (a.left <= 0.5) {
    w.fx.push({ kind: p.kind, t: "fizzle", x: p.x, y: p.y });
    w.projectiles.delete(p.id);
  }
};

/** Resolve any wind-ups whose timer elapsed: melee hit or projectile launch. */
export const resolvePendingAttacks = (w: World) => {
  for (const u of w.units.values()) {
    const pa = u.pendingAttack;

    if (!pa) {
      continue;
    }

    if (w.now < pa.resolveAt) {
      continue;
    }

    u.pendingAttack = null;

    if (pa.aimX !== undefined && pa.aimY !== undefined) {
      if (u.alive && !disabled(u)) {
        resolveAimed(w, u, pa.aimX, pa.aimY);
      }

      continue;
    }

    const target = w.units.get(pa.targetId);

    if (!target || !target.alive || !isEnemy(u, target)) {
      continue;
    }

    if (dist(u, target) > u.attackRange + u.radius + target.radius + 40) {
      continue;
    }

    let dmg = effectiveAttackDamage(u);
    const emp = u.statuses.find((s) => s.kind === "empowerNextAttack");

    if (emp && emp.kind === "empowerNextAttack") {
      dmg += emp.bonus;
      u.statuses = u.statuses.filter((s) => s !== emp);
    }

    dmg *= 0.88 + rand(w) * 0.24;

    const ampSelf = u.kind === "structure" ? 0 : spellAmp(u);

    const structBonus = u.kind === "hero" ? boomtinkerBuildingBonus(u, target) : 0;

    if (u.projectileSpeed > 0) {
      spawnAttackProjectile(w, u, target, dmg);
    } else {
      applySplash(w, u, target, dmg);
      dealDamage(w, u, target, dmg, "physical", {
        attackerSpellAmp: ampSelf,
        isAttack: true,
        structureBonusPct: structBonus,
      });
    }

    if (u.kind === "structure" && u.structure) {
      if (u.structure.rampTargetId === target.id) {
        u.structure.rampStacks = Math.min(TOWER_RAMP_MAX, u.structure.rampStacks + 1);
      } else {
        u.structure.rampTargetId = target.id;
        u.structure.rampStacks = 0;
      }
    }
  }
};

/** Spawn an ability projectile (homing or straight). */
export const spawnAbilityProjectile = (w: World, p: Omit<Projectile, "id">) => {
  const proj: Projectile = { ...p, id: nextId(w, "p") };
  w.projectiles.set(proj.id, proj);

  return proj;
};

const impactProjectile = (w: World, p: Projectile, x: number, y: number) => {
  const owner = w.units.get(p.ownerId);
  const amp = owner ? spellAmp(owner) : 0;

  const applyTo = (v: Unit) => {
    let dmg = p.damage;

    if (p.onHit && p.onHit.tag === "buildingBonus" && v.kind === "structure") {
      dmg *= 1 + p.onHit.pct / 100;
    }

    dealDamage(w, owner ?? null, v, dmg, p.dtype, {
      attackerSpellAmp: p.dtype === "magic" ? amp : 0,
    });
    const oh = p.onHit;

    if (oh && oh.tag === "slow") {
      addStatus(v, {
        id: `pslow:${p.id}`,
        kind: "slow",
        pct: oh.pct,
        until: w.now + oh.duration * 1000,
      });
    } else if (oh && oh.tag === "burn" && owner) {
      addStatus(v, {
        dps: oh.dps,
        dtype: "magic",
        id: `pburn:${p.id}`,
        kind: "dot",
        nextTick: w.now + 500,
        sourceId: owner.id,
        until: w.now + oh.duration * 1000,
      });
    }
  };

  if (p.radius > 0) {
    w.fx.push({
      color: p.kind === "fireball" ? 0xff_7a_2a : 0xff_d2_4d,
      radius: p.radius,
      t: "explosion",
      x,
      y,
    });

    for (const v of w.units.values()) {
      if (!v.alive || (v.neutral !== true && v.team === p.team)) {
        continue;
      }

      if (!targetable(v, { allowStructure: true })) {
        continue;
      }

      if (dist2(v, { x, y }) <= p.radius * p.radius) {
        applyTo(v);
      }
    }
  } else {
    const t = p.targetId !== null && p.targetId !== "" ? w.units.get(p.targetId) : null;

    if (t && t.alive && (t.neutral === true || t.team !== p.team)) {
      applyTo(t);
    }
  }
};

export const stepProjectiles = (w: World, dt: number) => {
  for (const p of w.projectiles.values()) {
    if (p.aimed) {
      stepAimed(w, p, dt);
      continue;
    }

    let { tx } = p;
    let { ty } = p;

    if (p.targetId !== null && p.targetId !== "") {
      const t = w.units.get(p.targetId);

      if (t && t.alive) {
        tx = t.x;
        ty = t.y - 16;
        p.tx = tx;
        p.ty = ty;
      } else if (p.radius === 0) {
        w.projectiles.delete(p.id);
        continue;
      }
    }

    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    const step = p.speed * dt;

    if (d <= step + 6) {
      impactProjectile(w, p, tx, ty);
      w.projectiles.delete(p.id);
      continue;
    }

    p.x += (dx / d) * step;
    p.y += (dy / d) * step;
  }
};

export interface DamageOpts {
  isAttack?: boolean;
  crit?: boolean;
  attackerSpellAmp?: number;
  noLifesteal?: boolean;
  structureBonusPct?: number;
}

const laneCode = (lane: string) => (lane === "bottom" ? "bot" : lane);

/**
 * Recompute which structures are attackable. Lane: t2 after t1. Base towers
 * after any lane t2 of that team falls. Ancient after both base towers fall.
 */
export const updateStructureGating = (w: World) => {
  const aliveStruct = (id: string) => {
    const u = w.units.get(id);

    return !!u && u.alive;
  };

  for (const u of w.units.values()) {
    if (u.kind !== "structure" || !u.structure) {
      continue;
    }

    const st = u.structure;
    const { team } = u;
    const prefix = team === "radiant" ? "r" : "d";

    if (st.tier === "t1") {
      st.attackable = true;
    } else if (st.tier === "t2") {
      const lane = laneCode(st.lane);
      st.attackable = !aliveStruct(`${prefix}-${lane}-t1`);
    } else if (st.tier === "base") {
      st.attackable = !aliveStruct(`${prefix}-top-t2`) || !aliveStruct(`${prefix}-bot-t2`);
    } else if (st.tier === "ancient") {
      const base1 = aliveStruct(`${prefix}-base-1`);
      const base2 = aliveStruct(`${prefix}-base-2`);
      st.attackable = w.mode === "siege" ? !base1 || !base2 : !base1 && !base2;
    }
  }
};
