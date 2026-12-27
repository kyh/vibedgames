import { WEAPONS_SPECIAL } from "../shared/constants.ts";
import type { PlayerNetState, Vec } from "../shared/constants.ts";
import { ORE_SPECS, holdTotal } from "../shared/ore.ts";
import { rand } from "../shared/rng.ts";
import { SHOP_R } from "../shared/terrain.ts";
import { canPay, costOf } from "../shared/upgrades.ts";
import type { TargetRef } from "../sys/beam.ts";
import type { OreField } from "./ore-fields.ts";
import { isRival } from "./rival-id.ts";
import { fairGame, foeAt, provoked } from "./rival-arena.ts";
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
const LADEN = 130;
const SURPLUS = 110;
const POCKET = 12;
const WORTH_ROBBING = 15;
const MENDED = 0.75;
const PRESSED_MS = 1200;
const GRAB_MS = 900;
const SEEK_MS = 5000;
const THREAT_R = 480;
const BOLD = 0.8;
const REFUGE_MAX = 3600;
const AWAY = 1100;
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

const needsOf = (r: Rival) => {
  const needs = new Map<number, number>();

  for (const skill of r.nature.build) {
    if (!r.pilot.skills.has(skill)) {
      for (const [ore, count] of costOf(skill)) {
        needs.set(ore, (needs.get(ore) ?? 0) + count);
      }
    }
  }

  return needs;
};

const surplusOf = (r: Rival) => {
  const needs = needsOf(r);
  let sum = 0;

  for (const [ore, count] of r.pilot.hold) {
    sum += Math.max(0, count - (needs.get(ore) ?? 0));
  }

  return sum;
};

/** At a shop it puts by all it has no use for, so it never flies about with a
 *  fortune: whoever robs it gets what a player would be carrying. */
export const putBy = (r: Rival) => {
  const needs = needsOf(r);

  for (const [ore, count] of r.pilot.hold) {
    r.pilot.hold.set(ore, Math.min(count, (needs.get(ore) ?? 0) + POCKET));
  }
};

const hasErrand = (r: Rival) => canShop(r) || surplusOf(r) > SURPLUS;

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
  const { opinions, spared } = r.mind;
  const { nerve, path } = r.nature;
  const { now } = arena;

  if (provoked(r, id, now) && nerve > 0.25) {
    return true;
  }

  const person = !isRival(id);
  const theirs = holdTotal(st.hold);

  if (person && (theirs < WORTH_ROBBING || (spared.get(id) ?? 0) > now)) {
    return false;
  }

  const held = opinions.get(id);

  if (held && held.until > now) {
    return held.keen;
  }

  const spoils = Math.min(1, theirs / RICH) * (path === "raider" ? 0.6 : 0.35);
  const ahead = person ? 0 : (r.pilot.skills.size - st.skills.size) * 0.04;
  const edge = (r.hull.hp - st.shieldHp) / 200 + ahead;
  const burden = Math.min(1, holdTotal(r.pilot.hold) / LADEN) * 0.35;

  const keen =
    nerve * 0.6 + spoils + edge - burden + (rand() - 0.5) * 0.3 > KEEN_AT + (person ? 0 : TRUCE);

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

  for (const s of world.shards.filter((one) => !arena.owed(one.id))) {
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

const threatTo = (r: Rival, arena: Arena) => {
  const me = at(r);
  let worst: Vec | null = null;
  let worstDist = THREAT_R;

  for (const [id, st] of arena.ships) {
    const dist = far(st, me);
    const minded = !isRival(id) || provoked(r, id, arena.now);
    const seen = id !== r.id && st.alive && st.present && !st.veiled && minded;

    if (seen && dist < worstDist && arena.terrain.clear(me, st)) {
      worst = st;
      worstDist = dist;
    }
  }

  return worst;
};

const wantsOut = (r: Rival, arena: Arena, threat: Vec | null) => {
  const { goal } = r.mind;
  const { frac, hurtAt } = r.hull;
  const load = Math.min(1, holdTotal(r.pilot.hold) / LADEN);

  if (goal.kind === "flee" && frac < MENDED) {
    return true;
  }

  if (frac < 0.6 - r.nature.nerve * 0.25 + load * 0.1 && arena.now - hurtAt < HURT_MS) {
    return true;
  }

  const docked = arena.terrain.shopAt(r.pilot.shipX, r.pilot.shipY) !== null;

  return threat !== null && load === 1 && !docked && r.nature.nerve < BOLD;
};

const refugeFrom = (r: Rival, arena: Arena, threat: Vec | null) => {
  const me = at(r);

  if (!threat) {
    return nearestShop(r, arena) ?? me;
  }

  const dist = Math.max(1, far(threat, me));
  const away = { x: (me.x - threat.x) / dist, y: (me.y - threat.y) / dist } satisfies Vec;

  const shops = arena.terrain.shops
    .map((s) => ({ d: far(s, me), s }))
    .filter(({ d, s }) => {
      const past = ((s.x - me.x) * away.x + (s.y - me.y) * away.y) / Math.max(1, d);

      return d < SHOP_R || (d < REFUGE_MAX && past > -0.35);
    })
    .toSorted((a, b) => a.d - b.d);

  const { playH, playW } = arena.world;

  return (
    shops[0]?.s ?? {
      x: Math.min(playW - 200, Math.max(200, me.x + away.x * AWAY)),
      y: Math.min(playH - 200, Math.max(200, me.y + away.y * AWAY)),
    }
  );
};

const flight = (r: Rival, arena: Arena) => {
  const threat = threatTo(r, arena);

  if (!wantsOut(r, arena, threat)) {
    return null;
  }

  const { x, y } = refugeFrom(r, arena, threat);

  return { kind: "flee", to: { x, y } } satisfies Goal;
};

const shopping = (r: Rival, arena: Arena) => {
  const { goal } = r.mind;

  if (goal.kind === "shop" && far(goal.at, at(r)) < SHOP_R) {
    return arena.now < r.mind.buyAt + BUY_MS || hasErrand(r) ? goal : null;
  }

  const shop = hasErrand(r) ? nearestShop(r, arena) : null;

  return shop ? ({ at: shop, kind: "shop" } satisfies Goal) : null;
};

const keepUp = (r: Rival, arena: Arena) => {
  const { goal } = r.mind;
  const { now } = arena;
  let chase: Extract<Goal, { kind: "stalk" }> | null = null;

  if (goal.kind === "stalk") {
    chase = goal;
  } else if (goal.kind === "fight" && goal.foe.kind === "player") {
    chase = { id: goal.foe.id, kind: "stalk", until: now + SEEK_MS };
  }

  const st = chase ? arena.ships.get(chase.id) : undefined;

  return chase &&
    st &&
    now < chase.until &&
    fairGame(arena, r, chase.id, st) &&
    keenOn(r, arena, chase.id, st)
    ? chase
    : null;
};

const pastime: (r: Rival, arena: Arena) => Goal = (r, arena) =>
  stalk(r, arena) ?? dig(r, arena) ?? roam(arena);

const quarrel = (r: Rival, arena: Arena) => {
  const { goal } = r.mind;
  const ship = shipPrey(r, arena);

  if (ship) {
    return fightOn(r, arena, ship);
  }

  const engaged =
    goal.kind === "fight" && arena.now < goal.until && foeAt(arena, goal.foe) !== null;

  if (engaged && goal.foe.kind === "player") {
    return goal;
  }

  const chase = keepUp(r, arena);

  if (chase && arena.now - r.hull.hurtAt > PRESSED_MS) {
    return chase;
  }

  const beast = enemyPrey(r, arena);

  if (beast) {
    return fightOn(r, arena, beast);
  }

  return engaged ? goal : chase;
};

const errand: (r: Rival, arena: Arena, docked: boolean) => Goal = (r, arena, docked) => {
  const { goal } = r.mind;
  const shop = shopping(r, arena);

  if (shop && docked) {
    return shop;
  }

  if (goal.kind === "grab" && arena.now < goal.until && far(goal.at, at(r)) > 25) {
    return goal;
  }

  const spoils = spoilsNear(r, arena);

  if (spoils) {
    return { at: spoils, kind: "grab", until: arena.now + GRAB_MS };
  }

  if (goal.kind === "roam" && far(goal.to, at(r)) > 200 && goal.to.x > 0) {
    return goal;
  }

  return shop ?? pastime(r, arena);
};

const choose: (r: Rival, arena: Arena) => Goal = (r, arena) => {
  const out = flight(r, arena);

  if (out) {
    return out;
  }

  const docked = arena.terrain.shopAt(r.pilot.shipX, r.pilot.shipY) !== null;

  return (docked ? null : quarrel(r, arena)) ?? errand(r, arena, docked);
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
