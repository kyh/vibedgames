import { WEAPONS_SPECIAL } from "../shared/constants.ts";
import type { PlayerNetState, Vec } from "../shared/constants.ts";
import { ORE_SPECS, holdTotal } from "../shared/ore.ts";
import { rand } from "../shared/rng.ts";
import { SHOP_R } from "../shared/terrain.ts";
import { canPay, costOf } from "../shared/upgrades.ts";
import type { TargetRef } from "../sys/beam.ts";
import type { OreField } from "./ore-fields.ts";
import { isRival } from "./rival-id.ts";
import { fairGame, foeAt } from "./rival-arena.ts";
import type { Arena, Foe } from "./rival-arena.ts";
import type { Goal, Rival } from "./rival.ts";

const THINK_MS = 220;
const SIGHT = 620;
const ENEMY_SIGHT = 430;
const BOSS_SIGHT = 640;
const STALK_RANGE = 2300;
const STALK_MIN_ORE = 30;
const STALK_MS = 14_000;
const LOSE_SIGHT_MS = 1600;
const HURT_MS = 3000;
const LOOT_R = 560;
const PIECE_R = 230;
const OPINION_MS = 7000;
const KEEN_AT = 0.62;
const TRUCE = 0.16;
const RICH = 90;
const SATED = 240;
const MENDED = 0.75;
const FIELD_WALK = 900;
const BUY_MS = 900;

const GUNS = new Set([
  "BLASTER",
  "LASER",
  "EXPLOSION BEAM",
  "SCATTER",
  "HOMING",
  "RICOCHET",
  "FLAK",
  "PLASMA CONE",
  "DRILL",
]);

/** A weapon pickup a rival has a use for. */
export const usableGun = (weaponIdx: number) => GUNS.has(WEAPONS_SPECIAL[weaponIdx]?.name ?? "");

const at = (r: Rival) => ({ x: r.pilot.shipX, y: r.pilot.shipY }) satisfies Vec;

const far = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/** The skill it is saving up for, or null with its build done. */
export const nextSkill = (r: Rival) =>
  r.nature.build.find((skill) => !r.pilot.skills.has(skill)) ?? null;

const canShop = (r: Rival) => {
  const next = nextSkill(r);

  return next !== null && canPay(r.pilot.hold, costOf(next));
};

const nearestShop = (r: Rival, arena: Arena) =>
  arena.terrain.shops.toSorted((a, b) => far(a, at(r)) - far(b, at(r)))[0] ?? null;

const wantOf = (r: Rival, kind: number) => {
  const next = nextSkill(r);
  const points = ORE_SPECS.get(kind)?.points ?? 0;

  if (!next) {
    return points;
  }

  const [, count] = costOf(next).find(([ore]) => ore === kind) ?? [kind, 0];
  const short = count - (r.pilot.hold.get(kind) ?? 0);

  return short > 0 ? 4 : 0.35 * points;
};

const pickField = (r: Rival, arena: Arena) => {
  const me = at(r);
  const taken = new Set<OreField>();

  for (const other of arena.crew.values()) {
    if (other !== r && other.mind.goal.kind === "dig") {
      taken.add(other.mind.goal.field);
    }
  }

  let best: OreField | null = null;
  let bestScore = 0;

  for (const field of arena.fields.list) {
    const pull = wantOf(r, field.kind) * Math.min(14, field.rich) * (0.7 + rand() * 0.6);
    const score = (pull * (taken.has(field) ? 0.15 : 1)) / (FIELD_WALK + far(field, me));

    if (score > bestScore) {
      bestScore = score;
      best = field;
    }
  }

  return best;
};

const dig = (r: Rival, arena: Arena) => {
  const { goal } = r.mind;

  if (goal.kind === "dig") {
    const node = arena.fields.nextIn(goal.field, at(r));

    if (node) {
      return { field: goal.field, kind: "dig", node } satisfies Goal;
    }

    arena.fields.drop(goal.field);
  }

  const field = pickField(r, arena);

  return field
    ? ({ field, kind: "dig", node: arena.fields.nextIn(field, at(r)) } satisfies Goal)
    : null;
};

const keenOn = (r: Rival, arena: Arena, id: string, st: PlayerNetState) => {
  const { grudges, opinions } = r.mind;
  const { now } = arena;

  if ((grudges.get(id) ?? 0) > now && r.nature.nerve > 0.25) {
    return true;
  }

  const held = opinions.get(id);

  if (held && held.until > now) {
    return held.keen;
  }

  const { nerve, path } = r.nature;
  const spoils = Math.min(1, holdTotal(st.hold) / RICH) * (path === "raider" ? 0.6 : 0.35);
  const edge = (r.hull.hp - st.shieldHp) / 200 + (r.pilot.skills.size - st.skills.size) * 0.04;
  const burden = Math.min(1, holdTotal(r.pilot.hold) / RICH) * 0.25;

  const keen =
    nerve * 0.6 + spoils + edge - burden + (rand() - 0.5) * 0.3 >
    KEEN_AT + (isRival(id) ? TRUCE : 0);

  opinions.set(id, { keen, until: now + OPINION_MS * (0.7 + rand() * 0.6) });

  return keen;
};

const shipPrey = (r: Rival, arena: Arena) => {
  const me = at(r);
  let best: TargetRef | null = null;
  let bestDist = SIGHT;

  for (const [id, st] of arena.ships) {
    const dist = far(st, me);

    if (
      dist < bestDist &&
      fairGame(arena, r, id, st) &&
      keenOn(r, arena, id, st) &&
      arena.terrain.clear(me, st)
    ) {
      bestDist = dist;
      best = { id, kind: "player" };
    }
  }

  return best;
};

const enemyPrey = (r: Rival, arena: Arena) => {
  const me = at(r);
  let best: TargetRef | null = null;
  let bestDist = Infinity;

  for (const e of arena.world.enemies) {
    const boss = e.kind === "dreadnought";
    const dist = far(e, me) - (boss ? 200 : 0);
    const brave = !boss || (r.nature.nerve > 0.4 && r.pilot.skills.size > 1);

    if (
      dist < bestDist &&
      dist < (boss ? BOSS_SIGHT : ENEMY_SIGHT) &&
      brave &&
      arena.terrain.clear(me, e)
    ) {
      bestDist = dist;
      best = { id: e.id, kind: "enemy" };
    }
  }

  return best;
};

const spoilsNear = (r: Rival, arena: Arena) => {
  const me = at(r);
  const { terrain, world } = arena;
  const found: (Vec & { score: number })[] = [];

  const weigh = (p: Vec, reach: number, worth: number) => {
    const dist = far(p, me);
    const score = worth / (120 + dist);

    if (dist < reach) {
      found.push({ score, x: p.x, y: p.y });
    }
  };

  for (const s of world.shards) {
    weigh(s, LOOT_R, 2 + s.count * wantOf(r, s.kind));
  }

  if (r.pilot.specialBase === null) {
    for (const it of world.items) {
      if (it.kind === "weapon" && usableGun(it.weaponIdx)) {
        weigh(it, LOOT_R, 14);
      }
    }
  }

  for (const piece of terrain.looseNear(me.x, me.y, PIECE_R)) {
    weigh(piece, PIECE_R, 1 + wantOf(r, piece.kind));
  }

  return found.toSorted((a, b) => b.score - a.score).find((p) => terrain.clear(me, p)) ?? null;
};

const hunts = ({ nature, pilot }: Rival, done: boolean) =>
  pilot.skills.has("burner") && nature.path === "raider" ? true : done && nature.nerve > 0.4;

const stalk = (r: Rival, arena: Arena) => {
  if (r.hull.frac < MENDED || !hunts(r, nextSkill(r) === null)) {
    return null;
  }

  const me = at(r);
  let best: string | null = null;
  let bestScore = 0;

  for (const [id, st] of arena.ships) {
    const ore = holdTotal(st.hold);
    const dist = far(st, me);

    if (ore < STALK_MIN_ORE || dist > STALK_RANGE || !fairGame(arena, r, id, st)) {
      continue;
    }

    const score = ore / (700 + dist);

    if (score > bestScore && keenOn(r, arena, id, st)) {
      bestScore = score;
      best = id;
    }
  }

  return best === null
    ? null
    : ({ id: best, kind: "stalk", until: arena.now + STALK_MS } satisfies Goal);
};

const fightOn = (r: Rival, arena: Arena, foe: TargetRef) => {
  const { goal } = r.mind;
  const { now } = arena;

  const same =
    goal.kind === "fight" &&
    goal.foe.kind === foe.kind &&
    (foe.kind === "ufo" || (goal.foe.kind !== "ufo" && goal.foe.id === foe.id));

  if (!same) {
    r.mind.metAt = now;
    r.mind.reactAt = now + 240 + (1 - r.nature.aim) * 380 * (0.6 + rand() * 0.8);
  }

  return { foe, kind: "fight", until: now + LOSE_SIGHT_MS } satisfies Goal;
};

const flees = (r: Rival, arena: Arena) => {
  const { goal } = r.mind;
  const { frac, hurtAt } = r.hull;

  if (goal.kind === "shop" && goal.fleeing) {
    return frac < MENDED;
  }

  return frac < 0.5 - r.nature.nerve * 0.28 && arena.now - hurtAt < HURT_MS;
};

const shopping = (r: Rival, arena: Arena) => {
  const { goal } = r.mind;

  if (goal.kind === "shop" && !goal.fleeing && far(goal.at, at(r)) < SHOP_R) {
    return arena.now < r.mind.buyAt + BUY_MS || canShop(r) ? goal : null;
  }

  const shop = canShop(r) ? nearestShop(r, arena) : null;

  return shop ? ({ at: shop, fleeing: false, kind: "shop" } satisfies Goal) : null;
};

const keepUp = (r: Rival, arena: Arena) => {
  const { goal } = r.mind;

  if (goal.kind === "stalk" && arena.now < goal.until) {
    const st = arena.ships.get(goal.id);

    return st && fairGame(arena, r, goal.id, st) ? goal : null;
  }

  return null;
};

const pastime: (r: Rival, arena: Arena) => Goal = (r, arena) => {
  const work = keepUp(r, arena) ?? stalk(r, arena) ?? (sated(r) ? null : dig(r, arena));

  return work ?? roam(arena);
};

const sated = (r: Rival) => nextSkill(r) === null && holdTotal(r.pilot.hold) > SATED;

const choose: (r: Rival, arena: Arena) => Goal = (r, arena) => {
  if (flees(r, arena)) {
    const shop = nearestShop(r, arena);

    if (shop) {
      return { at: shop, fleeing: true, kind: "shop" };
    }
  }

  const docked = arena.terrain.shopAt(r.pilot.shipX, r.pilot.shipY) !== null;
  const prey = docked ? null : (shipPrey(r, arena) ?? enemyPrey(r, arena));

  if (prey) {
    return fightOn(r, arena, prey);
  }

  const { goal } = r.mind;

  if (goal.kind === "fight" && !docked && arena.now < goal.until && foeAt(arena, goal.foe)) {
    return goal;
  }

  const shop = shopping(r, arena);

  if (shop && docked) {
    return shop;
  }

  const spoils = spoilsNear(r, arena);

  if (spoils) {
    return { at: spoils, kind: "grab", until: arena.now + 2500 };
  }

  if (goal.kind === "roam" && far(goal.to, at(r)) > 200 && goal.to.x > 0) {
    return goal;
  }

  return shop ?? pastime(r, arena);
};

const roam = (arena: Arena) => {
  const turn = rand() * Math.PI * 2;
  const out = 600 + rand() * 3000;
  const { playH, playW } = arena.world;

  return {
    kind: "roam",
    to: { x: playW / 2 + Math.cos(turn) * out, y: playH / 2 + Math.sin(turn) * out },
  } satisfies Goal;
};

/** Think again if it is time: what to do next, a few times a second. */
export const think = (r: Rival, arena: Arena) => {
  const { mind } = r;

  if (arena.now < mind.thinkAt) {
    return;
  }

  mind.thinkAt = arena.now + THINK_MS * (0.8 + rand() * 0.4);
  mind.goal = choose(r, arena);
};

/** The foe it is fighting, where it is now. */
export const foeOf: (r: Rival, arena: Arena) => Foe | null = (r, arena) => {
  const { goal } = r.mind;

  return goal.kind === "fight" ? foeAt(arena, goal.foe) : null;
};
