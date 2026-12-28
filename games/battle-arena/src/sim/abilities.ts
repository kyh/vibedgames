import { CHAMP_BY_ID, valAt } from "../data/champions.ts";
import type { AbilityDef } from "../data/champions.ts";
import { ARM_MS, HOVER_FIRES, castStrikeMs } from "../data/clip-timing.ts";
import { HOP_HEIGHT } from "../data/config.ts";
import { ITEM_BY_ID } from "../data/items.ts";
import { angleDelta, angleOf, dist, norm } from "./math.ts";
import { clampToArena, resolveObstacles } from "../data/map.ts";
import { standAt } from "./walk.ts";
import {
  addStatus,
  cleanseDisables,
  isDisabled,
  isRooted,
  isSilenced,
  isUntargetable,
} from "./stats.ts";
import { applyKnockback, dealDamage, isEnemy, spawnProjectile } from "./combat.ts";
import { inTouch } from "./cover.ts";
import { abilityRegions } from "./hit-shapes.ts";
import type { HitRegion } from "./hit-shapes.ts";
import type { AbilityKey, GroundEffect, PendingStrike, Unit, World } from "./types.ts";
import { nextId } from "./types.ts";

export interface CastCtx {
  point?: { x: number; y: number };
  dir?: { x: number; y: number };
}

const deg2rad = (d: number) => (d * Math.PI) / 180;

const JUMP_DIVE_MS = 200;

const CAST_BUFFER_LEAD = 350;
const CAST_BUFFER_MS = 300;

const clampCastRange = (c: Unit, p: { x: number; y: number }, range: number) => {
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  const d = Math.hypot(dx, dy);

  if (d <= range || d < 1e-6) {
    return p;
  }

  return { x: c.x + (dx / d) * range, y: c.y + (dy / d) * range };
};

const startDash = (
  u: Unit,
  dir: { x: number; y: number },
  speed: number,
  distance: number,
  w: World,
) => {
  u.dashVx = dir.x * speed;
  u.dashVy = dir.y * speed;
  u.dashUntil = w.now + (distance / speed) * 1000;
  u.facing = angleOf(dir.x, dir.y);
};

const startHover = (u: Unit, w: World, ms: number) => {
  u.dashVx = 0;
  u.dashVy = 0;
  u.dashUntil = w.now + ms;
};

const scheduleStrike = (
  w: World,
  c: Unit,
  key: AbilityKey,
  delayMs: number,
  dir: { x: number; y: number },
  point: { x: number; y: number },
  targetId?: string,
) => {
  const s: PendingStrike = {
    at: w.now + delayMs,
    casterId: c.id,
    dx: dir.x,
    dy: dir.y,
    key,
    ox: c.x,
    oy: c.y,
    px: point.x,
    py: point.y,
  };

  if (targetId !== undefined) {
    s.targetId = targetId;
  }

  w.strikes.push(s);
};

const JUMP_LEAP_SPEED = 20;

const pushGround = (w: World, g: Omit<GroundEffect, "id">) => {
  w.grounds.push({ ...g, id: nextId(w, "g") });
};

const targetable = (u: Unit) => u.kind === "hero" || u.kind === "creep" || u.kind === "prop";

const corridorHits = (
  w: World,
  c: Unit,
  ox: number,
  oy: number,
  dir: { x: number; y: number },
  length: number,
  width: number,
) => {
  const hits: Unit[] = [];

  for (const t of w.units.values()) {
    if (t === c || !t.alive || !targetable(t) || !isEnemy(c, t)) {
      continue;
    }

    const rx = t.x - ox;
    const ry = t.y - oy;
    const along = rx * dir.x + ry * dir.y;

    if (along < 0 || along > length) {
      continue;
    }

    const perp = Math.abs(rx * -dir.y + ry * dir.x);

    if (perp <= width + t.radius) {
      hits.push(t);
    }
  }

  return hits;
};

const aoeEnemies = (w: World, team: string, x: number, y: number, radius: number) => {
  const out: Unit[] = [];

  for (const u of w.units.values()) {
    if (!u.alive || !targetable(u) || u.team === team) {
      continue;
    }

    if ((u.x - x) ** 2 + (u.y - y) ** 2 <= radius * radius) {
      out.push(u);
    }
  }

  return out;
};

const targetsInRegion = (
  w: World,
  c: Unit,
  region: HitRegion,
  ox: number,
  oy: number,
  dir: { x: number; y: number },
  point: { x: number; y: number },
) => {
  switch (region.kind) {
    case "cone": {
      const ang = angleOf(dir.x, dir.y);
      const out: Unit[] = [];

      for (const t of w.units.values()) {
        if (t === c || !t.alive || !targetable(t) || !isEnemy(c, t)) {
          continue;
        }

        if (Math.hypot(t.x - ox, t.y - oy) > region.radius + t.radius) {
          continue;
        }

        if (Math.abs(angleDelta(ang, angleOf(t.x - ox, t.y - oy))) > region.half) {
          continue;
        }

        if (inTouch(c, t)) {
          out.push(t);
        }
      }

      return out;
    }

    case "corridor": {
      return corridorHits(w, c, ox, oy, dir, region.length, region.halfWidth).filter((t) =>
        inTouch(c, t),
      );
    }

    case "circleSelf": {
      return aoeEnemies(w, c.team, ox, oy, region.radius).filter((t) => inTouch(c, t));
    }

    case "circleAt": {
      return aoeEnemies(w, c.team, point.x, point.y, region.radius);
    }

    case "projectile": {
      return [];
    }

    default: {
      const unhandled: never = region;
      throw new Error("unhandled hit region", { cause: unhandled });
    }
  }
};

const abilityTargets = (
  w: World,
  c: Unit,
  def: AbilityDef,
  rank: number,
  ox: number,
  oy: number,
  dir: { x: number; y: number },
  point: { x: number; y: number },
) => {
  const [region] = abilityRegions(def, rank);

  return region ? targetsInRegion(w, c, region, ox, oy, dir, point) : [];
};

const dispatchKnight = (
  w: World,
  c: Unit,
  def: AbilityDef,
  key: AbilityKey,
  dir: { x: number; y: number },
  point: { x: number; y: number },
) => {
  const r = c.abilities[key].rank;
  const v = (f: string) => valAt(def.values[f], r);

  switch (def.effect) {
    case "knight:Q":
    case "knight:W": {
      scheduleStrike(w, c, key, castStrikeMs(c.champId, key), dir, point);

      return true;
    }

    case "knight:E": {
      addStatus(c, {
        amount: v("shield"),
        id: "knight:E",
        kind: "shield",
        until: w.now + v("duration") * 1000,
      });
      addStatus(c, {
        id: "knight:E",
        kind: "speed",
        pct: v("speed"),
        until: w.now + v("duration") * 1000,
      });

      return true;
    }

    case "knight:R": {
      pushGround(w, {
        dtype: "physical",
        effect: "whirlwind",
        enemyDps: v("dps"),
        nextTick: w.now + 250,
        ownerId: c.id,
        radius: v("radius"),
        slowPct: v("slow"),
        team: c.team,
        tickInterval: 250,
        until: w.now + v("duration") * 1000,
        x: c.x,
        y: c.y,
      });

      return true;
    }

    default: {
      return false;
    }
  }
};

const dispatchRanger = (
  w: World,
  c: Unit,
  def: AbilityDef,
  key: AbilityKey,
  dir: { x: number; y: number },
  point: { x: number; y: number },
) => {
  const r = c.abilities[key].rank;
  const v = (f: string) => valAt(def.values[f], r);

  switch (def.effect) {
    case "ranger:Q": {
      scheduleStrike(w, c, key, castStrikeMs(c.champId, key), dir, point);

      return true;
    }

    case "ranger:W": {
      const dur = v("duration") * 1000;
      addStatus(c, {
        amount: v("atkSpeed"),
        id: "ranger:W",
        kind: "attackSpeed",
        until: w.now + dur,
      });
      addStatus(c, { id: "ranger:W", kind: "speed", pct: v("moveSpeed"), until: w.now + dur });

      return true;
    }

    case "ranger:E": {
      pushGround(w, {
        dtype: "physical",
        effect: "trap",
        enemyDps: v("damage"),
        nextTick: w.now + castStrikeMs(c.champId, "E"),
        ownerId: c.id,
        radius: v("radius"),
        rootMs: v("root") * 1000,
        team: c.team,
        telegraph: true,
        tickInterval: 100,
        until: w.now + v("life") * 1000,
        x: point.x,
        y: point.y,
      });

      return true;
    }

    case "ranger:R": {
      pushGround(w, {
        dtype: "physical",
        effect: "rain",
        enemyDps: v("dps"),
        nextTick: w.now + ARM_MS.rain,
        ownerId: c.id,
        radius: v("radius"),
        slowPct: v("slow"),
        team: c.team,
        telegraph: true,
        tickInterval: 300,
        until: w.now + v("duration") * 1000,
        x: point.x,
        y: point.y,
      });

      return true;
    }

    default: {
      return false;
    }
  }
};

const dispatchMage = (
  w: World,
  c: Unit,
  def: AbilityDef,
  key: AbilityKey,
  dir: { x: number; y: number },
  point: { x: number; y: number },
) => {
  const r = c.abilities[key].rank;
  const v = (f: string) => valAt(def.values[f], r);

  switch (def.effect) {
    case "mage:Q": {
      scheduleStrike(w, c, key, castStrikeMs(c.champId, key), dir, point);

      return true;
    }

    case "mage:W": {
      pushGround(w, {
        detonateAt: w.now + ARM_MS.nova,
        detonateDmg: v("damage"),
        detonateDtype: "magic",
        effect: "nova",
        nextTick: w.now + ARM_MS.nova,
        ownerId: c.id,
        radius: v("radius"),
        slowMs: v("slowDur") * 1000,
        slowPct: v("slow"),
        team: c.team,
        telegraph: true,
        tickInterval: 9999,
        until: w.now + ARM_MS.nova + 200,
        x: point.x,
        y: point.y,
      });

      return true;
    }

    case "mage:E": {
      pushGround(w, {
        dtype: "magic",
        effect: "cinderfall",
        enemyDps: v("dps"),
        nextTick: w.now + ARM_MS.cinderfall,
        ownerId: c.id,
        radius: v("radius"),
        slowPct: v("slow"),
        team: c.team,
        telegraph: false,
        tickInterval: 500,
        until: w.now + v("duration") * 1000,
        x: point.x,
        y: point.y,
      });

      return true;
    }

    case "mage:R": {
      const delay = v("delay") * 1000;
      pushGround(w, {
        detonateAt: w.now + delay,
        detonateDmg: v("damage"),
        detonateDtype: "magic",
        effect: "meteor",
        nextTick: w.now + delay,
        ownerId: c.id,
        radius: v("radius"),
        slowPct: v("slow"),
        team: c.team,
        telegraph: true,
        tickInterval: 9999,
        until: w.now + delay + 200,
        x: point.x,
        y: point.y,
      });

      return true;
    }

    default: {
      return false;
    }
  }
};

const dispatchRogue = (
  w: World,
  c: Unit,
  def: AbilityDef,
  key: AbilityKey,
  dir: { x: number; y: number },
  point: { x: number; y: number },
) => {
  const r = c.abilities[key].rank;
  const v = (f: string) => valAt(def.values[f], r);

  switch (def.effect) {
    case "rogue:Q": {
      startDash(c, dir, v("speed"), def.castRange, w);
      scheduleStrike(w, c, key, (def.castRange / v("speed")) * 1000, dir, point);

      return true;
    }

    case "rogue:W": {
      scheduleStrike(w, c, key, castStrikeMs(c.champId, key), dir, point);

      return true;
    }

    case "rogue:E": {
      addStatus(c, { id: "rogue:E", kind: "stealth", until: w.now + v("duration") * 1000 });
      addStatus(c, {
        id: "rogue:E",
        kind: "speed",
        pct: v("speed"),
        until: w.now + v("duration") * 1000,
      });

      return true;
    }

    case "rogue:R": {
      let target: Unit | null = null;
      let bestD = Infinity;

      for (const t of abilityTargets(w, c, def, r, c.x, c.y, dir, point)) {
        if (isUntargetable(t) || t.kind === "prop") {
          continue;
        }

        const d = dist(c, t);

        if (d < bestD) {
          bestD = d;
          target = t;
        }
      }

      if (!target) {
        return false;
      }

      const d = norm(target.x - c.x, target.y - c.y);
      const stop = Math.max(0.5, dist(c, target) - (c.radius + target.radius));
      startDash(c, d, v("speed"), stop, w);
      scheduleStrike(w, c, key, (stop / v("speed")) * 1000, d, point, target.id);

      return true;
    }

    default: {
      return false;
    }
  }
};

const dispatchBlackKnight = (
  w: World,
  c: Unit,
  def: AbilityDef,
  key: AbilityKey,
  dir: { x: number; y: number },
  point: { x: number; y: number },
) => {
  const r = c.abilities[key].rank;
  const v = (f: string) => valAt(def.values[f], r);

  switch (def.effect) {
    case "blackknight:Q": {
      scheduleStrike(w, c, key, castStrikeMs(c.champId, key), dir, point);

      return true;
    }

    case "blackknight:R": {
      const windup = castStrikeMs(c.champId, key);
      scheduleStrike(w, c, key, windup, dir, point);
      pushGround(w, {
        detonateAt: w.now + windup,
        effect: "oblivion",
        nextTick: w.now + windup,
        ownerId: c.id,
        radius: v("radius"),
        team: c.team,
        telegraph: true,
        tickInterval: 0,
        until: w.now + windup,
        x: c.x,
        y: c.y,
      });

      return true;
    }

    case "blackknight:W": {
      pushGround(w, {
        detonateAt: w.now + ARM_MS.smite,
        detonateDmg: v("damage"),
        detonateDtype: "physical",
        effect: "smite",
        nextTick: w.now + ARM_MS.smite,
        ownerId: c.id,
        radius: v("radius"),
        stunMs: v("stun") * 1000,
        team: c.team,
        telegraph: true,
        tickInterval: 9999,
        until: w.now + ARM_MS.smite + 200,
        x: point.x,
        y: point.y,
      });

      return true;
    }

    case "blackknight:E": {
      const dur = v("duration") * 1000;
      addStatus(c, { amount: v("armor"), id: "blackknight:E", kind: "armor", until: w.now + dur });
      addStatus(c, {
        hps: v("hps"),
        id: "blackknight:E",
        kind: "heal",
        nextTick: w.now + 500,
        until: w.now + dur,
      });
      w.fx.push({ amount: v("hps"), t: "heal", x: c.x, y: c.y });

      return true;
    }

    default: {
      return false;
    }
  }
};

const dispatchWitch = (
  w: World,
  c: Unit,
  def: AbilityDef,
  key: AbilityKey,
  dir: { x: number; y: number },
  point: { x: number; y: number },
) => {
  const r = c.abilities[key].rank;
  const v = (f: string) => valAt(def.values[f], r);

  switch (def.effect) {
    case "witch:Q": {
      scheduleStrike(w, c, key, castStrikeMs(c.champId, key), dir, point);

      return true;
    }

    case "witch:W": {
      pushGround(w, {
        dtype: "magic",
        effect: "brew",
        enemyDps: v("dps"),
        nextTick: w.now + ARM_MS.brew,
        ownerId: c.id,
        radius: v("radius"),
        slowPct: v("slow"),
        team: c.team,
        telegraph: true,
        tickInterval: 300,
        until: w.now + v("duration") * 1000,
        x: point.x,
        y: point.y,
      });

      return true;
    }

    case "witch:E": {
      pushGround(w, {
        detonateAt: w.now + ARM_MS.vines,
        detonateDmg: v("damage"),
        detonateDtype: "magic",
        effect: "vines",
        nextTick: w.now + ARM_MS.vines,
        ownerId: c.id,
        radius: v("radius"),
        rootMs: v("root") * 1000,
        team: c.team,
        telegraph: true,
        tickInterval: 9999,
        until: w.now + ARM_MS.vines + 200,
        x: point.x,
        y: point.y,
      });

      return true;
    }

    case "witch:R": {
      pushGround(w, {
        detonateAt: w.now + ARM_MS.hexring,
        detonateDmg: 0,
        effect: "hexring",
        hexMs: v("duration") * 1000,
        nextTick: w.now + ARM_MS.hexring,
        ownerId: c.id,
        radius: v("radius"),
        slowPct: v("slow"),
        team: c.team,
        telegraph: true,
        tickInterval: 9999,
        until: w.now + ARM_MS.hexring + 200,
        x: point.x,
        y: point.y,
      });

      return true;
    }

    default: {
      return false;
    }
  }
};

const dispatchEffect = (
  w: World,
  c: Unit,
  def: AbilityDef,
  key: AbilityKey,
  dir: { x: number; y: number },
  point: { x: number; y: number },
) => {
  const [champ = ""] = def.effect.split(":");

  switch (champ) {
    case "knight": {
      return dispatchKnight(w, c, def, key, dir, point);
    }

    case "ranger": {
      return dispatchRanger(w, c, def, key, dir, point);
    }

    case "mage": {
      return dispatchMage(w, c, def, key, dir, point);
    }

    case "rogue": {
      return dispatchRogue(w, c, def, key, dir, point);
    }

    case "blackknight": {
      return dispatchBlackKnight(w, c, def, key, dir, point);
    }

    case "witch": {
      return dispatchWitch(w, c, def, key, dir, point);
    }

    default: {
      return false;
    }
  }
};

const blinkSpot = (u: Unit, dir: { x: number; y: number }, range: number) => {
  const dest = clampToArena(u.x + dir.x * range, u.y + dir.y * range, u.radius);
  const clear = resolveObstacles(dest.x, dest.y, u.radius);

  return standAt(clear.x, clear.y, u.radius);
};

const castMotion = (
  w: World,
  c: Unit,
  def: AbilityDef,
  key: "DASH" | "JUMP",
  dir: { x: number; y: number },
) => {
  const v = (f: string) => valAt(def.values[f], c.abilities[key].rank);

  if (key === "DASH") {
    if (def.values.speed) {
      startDash(c, dir, v("speed"), def.castRange, w);
    } else {
      const range = v("range");
      const safe = blinkSpot(c, dir, range);
      w.fx.push({ t: "blink", tx: safe.x, ty: safe.y, x: c.x, y: c.y });
      c.x = safe.x;
      c.y = safe.y;
    }

    return 0;
  }

  if (def.values.air) {
    const airMs = v("air") * 1000;
    startHover(c, w, airMs);
    c.jumpUntil = w.now + airMs;

    return airMs;
  }

  startDash(c, dir, JUMP_LEAP_SPEED, def.castRange, w);
  const leapMs = Math.max(JUMP_DIVE_MS, (def.castRange / JUMP_LEAP_SPEED) * 1000);
  c.jumpUntil = w.now + leapMs;

  return leapMs;
};

const dispatch = (
  w: World,
  c: Unit,
  def: AbilityDef,
  key: AbilityKey,
  dir: { x: number; y: number },
  point: { x: number; y: number },
) => {
  const r = c.abilities[key].rank;
  const v = (f: string) => valAt(def.values[f], r);

  if (key === "DASH") {
    castMotion(w, c, def, key, dir);
    addStatus(c, { id: "dash", kind: "untargetable", until: w.now + v("iframe") * 1000 });

    return true;
  }

  if (key === "JUMP") {
    if (def.values.air) {
      const airMs = castMotion(w, c, def, key, dir);
      addStatus(c, { id: "jump", kind: "untargetable", until: w.now + v("iframe") * 1000 });
      scheduleStrike(w, c, key, airMs * HOVER_FIRES, dir, { x: c.x, y: c.y });

      return true;
    }

    const land = { x: c.x + dir.x * def.castRange, y: c.y + dir.y * def.castRange };
    const leapMs = castMotion(w, c, def, key, dir);
    scheduleStrike(w, c, key, leapMs, dir, land);

    return true;
  }

  return dispatchEffect(w, c, def, key, dir, point);
};

/** The ability `key` resolves to when the caster may cast it right now, else
 *  null. These are castAbility's gates; a guest checks the same ones before
 *  predicting its own DASH/JUMP, so it never shows a move the host refuses. */
export const castableDef = (w: World, caster: Unit, key: AbilityKey) => {
  if (!caster.alive || caster.kind !== "hero") {
    return null;
  }

  const def = CHAMP_BY_ID[caster.champId]?.abilities[key];
  const slot = caster.abilities[key];

  if (!def || slot.rank < 1 || isSilenced(caster) || w.now < slot.readyAt) {
    return null;
  }

  if ((key === "DASH" || key === "JUMP") && isRooted(caster)) {
    return null;
  }

  return def;
};

const castDir = (caster: Unit, dir: { x: number; y: number }) => {
  const dn = norm(dir.x, dir.y);

  return dn.x === 0 && dn.y === 0 ? { x: Math.cos(caster.facing), y: Math.sin(caster.facing) } : dn;
};

/** A guest's prediction of its own DASH/JUMP once castableDef allowed it:
 *  only the move, through the same castMotion the host runs — no damage,
 *  status or cooldown (the host's frames bring those). Pass a scratch world: a
 *  blink's FX must not reach the screen twice. Returns the cooldown it costs
 *  (ms), so the guest does not predict a second one the host would refuse. */
export const predictMotion = (
  w: World,
  caster: Unit,
  def: AbilityDef,
  key: "DASH" | "JUMP",
  aim: { x: number; y: number },
) => {
  const dir = castDir(caster, aim);
  castMotion(w, caster, def, key, dir);
  caster.facing = angleOf(dir.x, dir.y);

  return valAt(def.cooldown, caster.abilities[key].rank) * 1000;
};

/** Try to cast caster's ability `key`. Returns true on success (host-side). */
export const castAbility = (w: World, caster: Unit, key: AbilityKey, ctx: CastCtx) => {
  const def = castableDef(w, caster, key);

  if (!def) {
    return false;
  }

  const slot = caster.abilities[key];

  const dir = castDir(caster, ctx.dir ?? { x: caster.aimX, y: caster.aimY });

  let point = ctx.point ?? {
    x: caster.x + dir.x * def.castRange,
    y: caster.y + dir.y * def.castRange,
  };

  if (def.targeting === "ground") {
    point = clampCastRange(caster, point, def.castRange);
  }

  const ok = dispatch(w, caster, def, key, dir, point);

  if (!ok) {
    return false;
  }

  slot.readyAt = w.now + valAt(def.cooldown, slot.rank) * 1000;
  caster.facing = angleOf(dir.x, dir.y);
  caster.lastCastAt = w.now;
  caster.lastCastKey = key;
  w.fx.push({
    champId: caster.champId,
    dx: dir.x,
    dy: dir.y,
    key,
    t: "cast",
    unitId: caster.id,
    x: caster.x,
    y: caster.y,
  });

  return true;
};

/** Cast now, or buffer the press if it's *almost* legal (cooldown tail, mid-
 *  dash, stunned). The queue drains in step() — host-side, so guests get the
 *  same forgiveness. Returns true only when the cast fired immediately. */
export const requestCast = (w: World, u: Unit, key: AbilityKey, ctx: CastCtx) => {
  if (castAbility(w, u, key, ctx)) {
    u.queuedCast = null;

    return true;
  }

  const slot = u.abilities[key];

  const soon =
    slot.rank >= 1 &&
    (slot.readyAt - w.now <= CAST_BUFFER_LEAD ||
      w.now < u.dashUntil ||
      u.statuses.some((s) => s.kind === "stun"));

  if (soon) {
    u.queuedCast = {
      ax: ctx.dir?.x ?? u.aimX,
      ay: ctx.dir?.y ?? u.aimY,
      key,
      px: ctx.point?.x ?? u.x,
      py: ctx.point?.y ?? u.y,
      until: w.now + CAST_BUFFER_MS,
    };
  }

  return false;
};

const applyValueRiders = (w: World, c: Unit, t: Unit, def: AbilityDef, rank: number) => {
  const v = (f: string) => valAt(def.values[f], rank);

  if (def.values.stun) {
    addStatus(t, { id: def.effect, kind: "stun", until: w.now + v("stun") * 1000 });
  } else if (def.values.slowDur) {
    addStatus(t, {
      id: def.effect,
      kind: "slow",
      pct: v("slow"),
      until: w.now + v("slowDur") * 1000,
    });
  }

  if (def.values.burnDps) {
    addStatus(t, {
      dps: v("burnDps"),
      dtype: "magic",
      id: def.effect,
      kind: "dot",
      nextTick: w.now + 500,
      sourceId: c.id,
      until: w.now + v("burnDur") * 1000,
    });
  }
};

const aimAtPoint = (c: Unit, s: PendingStrike, castRange: number) => {
  const dx = s.px - c.x;
  const dy = s.py - c.y;
  const d = Math.hypot(dx, dy) - (c.radius + 0.3);

  if (d < 0.5) {
    return { range: 1, x: s.dx, y: s.dy };
  }

  const n = Math.hypot(dx, dy);

  return { range: Math.max(1, Math.min(castRange, d)), x: dx / n, y: dy / n };
};

const applyJumpStrike = (w: World, c: Unit, s: PendingStrike, def: AbilityDef, r: number) => {
  const v = (f: string) => valAt(def.values[f], r);
  const ap = c.abilityPower;
  const dir = { x: s.dx, y: s.dy };
  const point = { x: c.x, y: c.y };

  const dtype =
    def.effect.startsWith("mage") || def.effect.startsWith("witch") ? "magic" : "physical";

  if (def.values.shots) {
    const n = v("shots");
    const dmg = v("damage") + v("perLevel") * (c.level - 1);
    const base = angleOf(dir.x, dir.y);

    for (let i = 0; i < n; i += 1) {
      const a = base + (i / n) * Math.PI * 2;
      spawnProjectile(w, c, {
        damage: dmg,
        dirX: Math.cos(a),
        dirY: Math.sin(a),
        dtype,
        hitRadius: 1,
        kind: c.attackKind,
        launchH: HOP_HEIGHT,
        pierce: dtype === "physical",
        radius: def.values.splash ? v("splash") : 0,
        range: 11,
        speed: Math.max(24, c.projectileSpeed),
      });
    }

    w.fx.push({
      dx: dir.x,
      dy: dir.y,
      r: v("radius"),
      t: "strike",
      tag: def.effect,
      x: c.x,
      y: c.y,
    });

    return;
  }

  const dmg = v("base") + v("perLevel") * (c.level - 1);

  for (const t of abilityTargets(w, c, def, r, s.ox, s.oy, dir, point)) {
    dealDamage(w, c, t, dmg, dtype, { ap });
    applyValueRiders(w, c, t, def, r);
  }

  w.fx.push({
    dx: dir.x,
    dy: dir.y,
    ox: s.ox,
    oy: s.oy,
    r: v("radius"),
    t: "strike",
    tag: def.effect,
    x: point.x,
    y: point.y,
  });
};

const applyExecuteStrike = (w: World, c: Unit, s: PendingStrike, def: AbilityDef, r: number) => {
  const target =
    s.targetId !== undefined && s.targetId !== "" ? w.units.get(s.targetId) : undefined;

  if (!target || !target.alive || isUntargetable(target)) {
    return;
  }

  const v = (f: string) => valAt(def.values[f], r);
  const hpFrac = target.hp / target.maxHp;
  const bonus = v("damage") * v("execMult") * (1 - hpFrac);
  dealDamage(w, c, target, v("damage") + bonus, "physical", { ap: c.abilityPower });
  w.fx.push({
    dx: s.dx,
    dy: s.dy,
    r: 1.6,
    t: "strike",
    tag: def.effect,
    x: target.x,
    y: target.y,
  });
};

const applyEffectStrike = (w: World, c: Unit, s: PendingStrike, def: AbilityDef, r: number) => {
  const v = (f: string) => valAt(def.values[f], r);
  const ap = c.abilityPower;
  const dir = { x: s.dx, y: s.dy };
  const point = { x: s.px, y: s.py };

  switch (def.effect) {
    case "knight:Q": {
      for (const t of abilityTargets(w, c, def, r, c.x, c.y, dir, point)) {
        dealDamage(w, c, t, v("damage"), "physical", { ap });
        addStatus(t, { id: "knight:Q", kind: "stun", until: w.now + v("stun") * 1000 });
      }

      w.fx.push({
        dx: dir.x,
        dy: dir.y,
        r: def.castRange,
        t: "strike",
        tag: def.effect,
        x: c.x,
        y: c.y,
      });
      break;
    }

    case "knight:W": {
      for (const t of abilityTargets(w, c, def, r, c.x, c.y, dir, point)) {
        dealDamage(w, c, t, v("damage"), "physical", { ap });
        addStatus(t, {
          id: "knight:W",
          kind: "slow",
          pct: v("slow"),
          until: w.now + v("slowDur") * 1000,
        });
      }

      w.fx.push({
        dx: dir.x,
        dy: dir.y,
        r: def.castRange,
        t: "strike",
        tag: def.effect,
        x: c.x,
        y: c.y,
      });
      break;
    }

    case "blackknight:Q": {
      for (const t of abilityTargets(w, c, def, r, c.x, c.y, dir, point)) {
        dealDamage(w, c, t, v("damage"), "physical", { ap });
        addStatus(t, {
          id: "blackknight:Q",
          kind: "slow",
          pct: v("slow"),
          until: w.now + v("slowDur") * 1000,
        });
      }

      w.fx.push({
        dx: dir.x,
        dy: dir.y,
        r: def.castRange,
        t: "strike",
        tag: def.effect,
        x: c.x,
        y: c.y,
      });
      break;
    }

    case "blackknight:R": {
      for (const t of abilityTargets(w, c, def, r, c.x, c.y, dir, point)) {
        dealDamage(w, c, t, v("damage"), "physical", { ap });
        applyKnockback(t, c.x, c.y, v("knockback"), w);
        addStatus(t, { id: "blackknight:R", kind: "stun", until: w.now + v("stun") * 1000 });
      }

      w.fx.push({
        dx: dir.x,
        dy: dir.y,
        r: v("radius"),
        t: "strike",
        tag: def.effect,
        x: c.x,
        y: c.y,
      });
      break;
    }

    case "rogue:Q": {
      for (const hit of abilityTargets(w, c, def, r, s.ox, s.oy, dir, point)) {
        dealDamage(w, c, hit, v("damage"), "physical", { ap });
        addStatus(hit, {
          dps: v("dps"),
          dtype: "magic",
          id: "rogue:Q",
          kind: "dot",
          nextTick: w.now + 500,
          sourceId: c.id,
          until: w.now + v("dur") * 1000,
        });
      }

      w.fx.push({ dx: dir.x, dy: dir.y, r: 1.4, t: "strike", tag: def.effect, x: c.x, y: c.y });
      break;
    }

    case "rogue:W": {
      for (const t of abilityTargets(w, c, def, r, c.x, c.y, dir, point)) {
        dealDamage(w, c, t, v("damage"), "physical", { ap });
        addStatus(t, {
          dps: v("bleedDps"),
          dtype: "physical",
          id: "rogue:W",
          kind: "dot",
          nextTick: w.now + 500,
          sourceId: c.id,
          until: w.now + v("bleedDur") * 1000,
        });
        addStatus(t, {
          id: "rogue:W",
          kind: "damageAmp",
          pct: v("dmgAmp"),
          until: w.now + v("ampDur") * 1000,
        });
      }

      w.fx.push({
        dx: dir.x,
        dy: dir.y,
        r: def.castRange,
        t: "strike",
        tag: def.effect,
        x: c.x,
        y: c.y,
      });
      break;
    }

    case "rogue:R": {
      applyExecuteStrike(w, c, s, def, r);
      break;
    }

    case "ranger:Q": {
      const n = v("arrows");
      const spread = deg2rad(v("spread"));
      const base = angleOf(dir.x, dir.y);

      for (let i = 0; i < n; i += 1) {
        const a = base + spread * (i / Math.max(1, n - 1) - 0.5);
        spawnProjectile(w, c, {
          damage: v("damage"),
          dirX: Math.cos(a),
          dirY: Math.sin(a),
          dtype: "physical",
          kind: "arrow",
          radius: 0,
          range: def.castRange,
          speed: 28,
        });
      }

      w.fx.push({ dx: dir.x, dy: dir.y, r: 1, t: "strike", tag: def.effect, x: c.x, y: c.y });
      break;
    }

    case "mage:Q": {
      const fb = aimAtPoint(c, s, def.castRange);
      spawnProjectile(w, c, {
        burstAtEnd: true,
        damage: v("damage"),
        dirX: fb.x,
        dirY: fb.y,
        dtype: "magic",
        kind: "fireball",
        radius: v("radius"),
        range: fb.range,
        speed: 18,
      });
      w.fx.push({ dx: fb.x, dy: fb.y, r: 1, t: "strike", tag: def.effect, x: c.x, y: c.y });
      break;
    }

    case "witch:Q": {
      const hb = aimAtPoint(c, s, def.castRange);
      spawnProjectile(w, c, {
        burstAtEnd: true,
        damage: v("damage"),
        dirX: hb.x,
        dirY: hb.y,
        dtype: "magic",
        kind: "hexbolt",
        onHit: { duration: v("slowDur"), pct: v("slow"), tag: "slow" },
        radius: 1.8,
        range: hb.range,
        speed: v("speed"),
      });
      w.fx.push({ dx: hb.x, dy: hb.y, r: 1, t: "strike", tag: def.effect, x: c.x, y: c.y });
      break;
    }

    default: {
      break;
    }
  }
};

const applyStrike = (w: World, c: Unit, s: PendingStrike) => {
  const def = CHAMP_BY_ID[c.champId]?.abilities[s.key];

  if (!def) {
    return;
  }

  const r = c.abilities[s.key].rank;

  if (s.key === "JUMP") {
    applyJumpStrike(w, c, s, def, r);

    return;
  }

  applyEffectStrike(w, c, s, def, r);
};

/** Resolve due strikes. A dead or disabled caster forfeits the strike — a
 *  stun caught mid-windup (or mid-leap) cancels the blow, like basics. */
export const resolveStrikes = (w: World) => {
  if (w.strikes.length === 0) {
    return;
  }

  const keep: PendingStrike[] = [];

  for (const s of w.strikes) {
    if (w.now < s.at) {
      keep.push(s);
      continue;
    }

    const c = w.units.get(s.casterId);

    if (c && c.alive && c.kind === "hero" && !isDisabled(c)) {
      applyStrike(w, c, s);
    }
  }

  w.strikes = keep;
};

const detonateGround = (w: World, g: GroundEffect) => {
  for (const t of aoeEnemies(w, g.team, g.x, g.y, g.radius)) {
    if (g.detonateDmg !== undefined && g.detonateDmg !== 0) {
      dealDamage(
        w,
        w.units.get(g.ownerId) ?? null,
        t,
        g.detonateDmg,
        g.detonateDtype ?? "magic",
        {},
      );
    }

    if (!t.alive) {
      continue;
    }

    if (g.stunMs !== undefined && g.stunMs !== 0) {
      addStatus(t, { id: g.effect, kind: "stun", until: w.now + g.stunMs });
    }

    if (g.rootMs !== undefined && g.rootMs !== 0) {
      addStatus(t, { id: g.effect, kind: "root", until: w.now + g.rootMs });
    }

    if (g.hexMs !== undefined && g.hexMs !== 0) {
      addStatus(t, { id: g.effect, kind: "hex", pct: g.slowPct ?? 0, until: w.now + g.hexMs });
    } else if (g.slowPct !== undefined && g.slowPct !== 0) {
      addStatus(t, {
        id: g.effect,
        kind: "slow",
        pct: g.slowPct,
        until: w.now + (g.slowMs ?? 1500),
      });
    }
  }

  w.fx.push({ kind: g.effect, radius: g.radius, t: "explosion", x: g.x, y: g.y });
};

const springTrap = (w: World, g: GroundEffect) => {
  const inside = aoeEnemies(w, g.team, g.x, g.y, g.radius).filter((t) => t.kind !== "prop");

  if (inside.length === 0) {
    return false;
  }

  for (const t of inside) {
    dealDamage(w, w.units.get(g.ownerId) ?? null, t, g.enemyDps ?? 0, g.dtype ?? "physical", {});

    if (g.rootMs !== undefined && g.rootMs !== 0 && t.alive) {
      addStatus(t, { id: "trap", kind: "root", until: w.now + g.rootMs });
    }
  }

  w.fx.push({ kind: "trap", radius: g.radius, t: "explosion", x: g.x, y: g.y });

  return true;
};

const tickZone = (w: World, g: GroundEffect) => {
  const owner = w.units.get(g.ownerId) ?? null;

  if (g.enemyDps !== undefined && g.enemyDps !== 0) {
    for (const t of aoeEnemies(w, g.team, g.x, g.y, g.radius)) {
      if (g.effect === "whirlwind" && (!owner || !inTouch(owner, t))) {
        continue;
      }

      const before = t.hp;
      dealDamage(w, owner, t, g.enemyDps * (g.tickInterval / 1000), g.dtype ?? "physical", {
        silentFx: true,
      });
      w.fx.push({ amount: before - t.hp, by: g.ownerId, t: "tick", to: t.id, x: t.x, y: t.y });

      if (g.slowPct !== undefined && g.slowPct !== 0 && t.alive) {
        addStatus(t, { id: g.effect, kind: "slow", pct: g.slowPct, until: w.now + 600 });
      }
    }
  }

  if (g.allyHps !== undefined && g.allyHps !== 0) {
    for (const t of w.units.values()) {
      if (!t.alive || t.team !== g.team) {
        continue;
      }

      if ((t.x - g.x) ** 2 + (t.y - g.y) ** 2 > g.radius * g.radius) {
        continue;
      }

      t.hp = Math.min(t.maxHp, t.hp + g.allyHps * (g.tickInterval / 1000));
    }
  }
};

const WORN = new Set(["oblivion", "whirlwind"]);

const wear = (w: World, g: GroundEffect) => {
  const owner = w.units.get(g.ownerId);

  if (!owner || !owner.alive) {
    return false;
  }

  g.x = owner.x;
  g.y = owner.y;

  return g.effect !== "oblivion" || (w.now < g.until && !isDisabled(owner));
};

const tickGround = (w: World) => {
  const keep: GroundEffect[] = [];

  for (const g of w.grounds) {
    if (WORN.has(g.effect) && !wear(w, g)) {
      continue;
    }

    if (g.detonateAt !== undefined && w.now >= g.detonateAt) {
      detonateGround(w, g);
      continue;
    }

    if (g.effect === "trap") {
      if (w.now >= g.nextTick && springTrap(w, g)) {
        continue;
      }

      if (w.now < g.until) {
        keep.push(g);
      }

      continue;
    }

    if (
      ((g.enemyDps !== undefined && g.enemyDps !== 0) ||
        (g.allyHps !== undefined && g.allyHps !== 0)) &&
      w.now >= g.nextTick
    ) {
      g.nextTick += g.tickInterval;
      tickZone(w, g);
    }

    if (w.now < g.until) {
      keep.push(g);
    }
  }

  w.grounds = keep;
};

const tickDots = (w: World) => {
  for (const u of w.units.values()) {
    if (!u.alive) {
      continue;
    }

    for (const s of u.statuses) {
      if (s.kind === "dot" && w.now >= s.nextTick) {
        s.nextTick += 500;
        const src = w.units.get(s.sourceId) ?? null;
        dealDamage(w, src, u, s.dps * 0.5, s.dtype, { silentFx: true });
      } else if (s.kind === "heal" && w.now >= s.nextTick) {
        s.nextTick += 500;
        u.hp = Math.min(u.maxHp, u.hp + s.hps * 0.5);
      }
    }
  }
};

export const tickAbilities = (w: World, _dt: number) => {
  resolveStrikes(w);
  tickGround(w);
  tickDots(w);
};

export const activateItem = (
  w: World,
  u: Unit,
  slot: number,
  _point?: { x: number; y: number },
) => {
  const id = u.items[slot];

  if (id === undefined || id === "") {
    return false;
  }

  const def = ITEM_BY_ID[id];

  if (!def?.active) {
    return false;
  }

  const ready = u.itemReadyAt[id] ?? 0;

  if (w.now < ready) {
    return false;
  }

  const a = def.active;

  switch (a.kind) {
    case "haste": {
      addStatus(u, { id: `item:${id}`, kind: "speed", pct: a.amount ?? 40, until: w.now + 3000 });
      w.fx.push({ item: id, t: "itemUse", x: u.x, y: u.y });
      break;
    }

    case "heal": {
      u.hp = Math.min(u.maxHp, u.hp + (a.amount ?? 0));
      w.fx.push({ amount: a.amount ?? 0, t: "heal", x: u.x, y: u.y });
      break;
    }

    case "cleanse": {
      cleanseDisables(u);
      w.fx.push({ item: id, t: "itemUse", x: u.x, y: u.y });
      break;
    }

    case "shield": {
      addStatus(u, {
        amount: a.amount ?? 0,
        id: `item:${id}`,
        kind: "shield",
        until: w.now + 4000,
      });
      w.fx.push({ item: id, t: "itemUse", x: u.x, y: u.y });
      break;
    }

    case "blink": {
      const dir = norm(u.aimX, u.aimY);
      const range = a.range ?? 9;
      const safe = blinkSpot(u, dir, range);
      w.fx.push({ t: "blink", tx: safe.x, ty: safe.y, x: u.x, y: u.y });
      u.x = safe.x;
      u.y = safe.y;
      break;
    }

    default: {
      break;
    }
  }

  u.itemReadyAt[id] = w.now + a.cooldown * 1000;

  return true;
};
