import { CHAMP_BY_ID } from "../data/champions.ts";
import type { ChampDef } from "../data/champions.ts";
import { ITEM_BY_ID } from "../data/items.ts";
import type { ActiveKind } from "../data/items.ts";
import { SIM_DT } from "../data/config.ts";
import { exposed, firstCover, inTouch } from "./cover.ts";
import { dist, norm, rand } from "./math.ts";
import { clearWalk, heading } from "./walk.ts";
import { isInThrone } from "../data/map.ts";
import { castAbility, activateItem } from "./abilities.ts";
import { isEnemy } from "./combat.ts";
import { buyItem, homeSpawn, inOwnBase } from "./home-base.ts";
import { isDisabled, isUntargetable } from "./stats.ts";
import { ALL_ABILITY_KEYS } from "./types.ts";
import type { AbilityKey, Unit, World } from "./types.ts";

const BUY_LISTS = new Map<string, string[]>([
  ["int", ["tome", "arcaneorb", "vitality", "wardstone", "phaseband", "elixir"]],
  ["str", ["vitality", "ringmail", "bulwark", "whetstone", "swiftboots"]],
  ["agi", ["whetstone", "quiver", "reaver", "vampiric", "boots", "swiftboots"]],
]);

const canStrike = (u: Unit, target: Unit) =>
  u.attackType === "ranged"
    ? firstCover(u.x, u.y, target.x, target.y) === null
    : inTouch(u, target);

const routeTo = (u: Unit, gx: number, gy: number) => heading(u.x, u.y, gx, gy, u.radius);

const nearestEnemy = (w: World, u: Unit) => {
  let best: Unit | null = null;
  let bestD = Infinity;

  for (const t of w.units.values()) {
    if (t === u || !t.alive || t.kind !== "hero" || !isEnemy(u, t) || isUntargetable(t)) {
      continue;
    }

    const d = (t.x - u.x) ** 2 + (t.y - u.y) ** 2;

    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }

  return best;
};

const tryActive = (w: World, u: Unit, kind: ActiveKind, point?: { x: number; y: number }) => {
  for (const [i, id] of u.items.entries()) {
    const def = ITEM_BY_ID[id];

    if (def?.active?.kind === kind && w.now >= (u.itemReadyAt[id] ?? 0)) {
      return activateItem(w, u, i, point);
    }
  }

  return false;
};

const medianKills = (w: World) => {
  const ks = [...w.units.values()]
    .flatMap((x) => (x.kind === "hero" ? [x.kills] : []))
    .toSorted((a, b) => a - b);

  return ks[Math.floor(ks.length / 2)] ?? 0;
};

const SIGHT = 16;
const GUARD_REACH = 11;
const GUARD_LEASH = 20;
const GRUDGE_MS = 3000;
const GO_HOME_HEAL = 0.25;

const attackerOf = (w: World, u: Unit) => {
  let best: Unit | null = null;
  let last = w.now - GRUDGE_MS;

  for (const t of w.units.values()) {
    const at = u.recentDamageFrom[t.ownerId] ?? 0;

    if (t.kind === "hero" && t.alive && at > last && !isUntargetable(t)) {
      best = t;
      last = at;
    }
  }

  return best;
};

const guardTarget = (w: World, u: Unit, hx: number, hy: number) => {
  const target = attackerOf(w, u) ?? nearestEnemy(w, u);

  if (!target || Math.hypot(target.x - hx, target.y - hy) > GUARD_LEASH) {
    return null;
  }

  const provoked = (u.recentDamageFrom[target.ownerId] ?? 0) > w.now - GRUDGE_MS;

  return provoked || dist(u, target) <= GUARD_REACH ? target : null;
};

const tickSkeleton = (w: World, u: Unit) => {
  const hx = u.homeX ?? u.x;
  const hy = u.homeY ?? u.y;
  const distHome = Math.hypot(u.x - hx, u.y - hy);

  if (isDisabled(u)) {
    u.attackHeld = false;

    return;
  }

  const target = guardTarget(w, u, hx, hy);

  if (!target) {
    if (distHome > 5) {
      const to = routeTo(u, hx, hy);
      u.moveX = to.x;
      u.moveY = to.y;
      u.aimX = to.x || u.aimX;
      u.aimY = to.y || u.aimY;
    } else {
      u.moveX = 0;
      u.moveY = 0;
    }

    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * GO_HOME_HEAL * SIM_DT);
    u.attackHeld = false;

    return;
  }

  const aim = norm(target.x - u.x, target.y - u.y);
  const d = dist(u, target);

  const open = d < SIGHT && canStrike(u, target);

  if (d > u.attackRange * 0.8 || !open) {
    const to = routeTo(u, target.x, target.y);
    u.moveX = to.x;
    u.moveY = to.y;
  } else {
    u.moveX = 0;
    u.moveY = 0;
  }

  u.aimX = aim.x;
  u.aimY = aim.y;
  u.attackHeld = open && d <= u.attackRange + target.radius + 0.5;
};

const pickTarget = (w: World, u: Unit) => {
  let target = nearestEnemy(w, u);

  if (w.leaderId !== null && w.leaderId !== "" && w.leaderId !== u.team) {
    const leader = [...w.units.values()].find(
      (x) => x.kind === "hero" && x.team === w.leaderId && x.alive,
    );

    if (leader && leader !== u && u.kills < leader.kills && dist(u, leader) < 24) {
      target = leader;
    }
  }

  return target;
};

const nearestPickup = (w: World, u: Unit, maxR: number) => {
  let best: { x: number; y: number } | null = null;
  let bestD = maxR * maxR;

  for (const c of w.coins) {
    if (w.now < c.landAt) {
      continue;
    }

    const d = (c.x - u.x) ** 2 + (c.y - u.y) ** 2;

    if (d < bestD) {
      bestD = d;
      best = { x: c.x, y: c.y };
    }
  }

  for (const dlv of w.deliveries) {
    const d = (dlv.x - u.x) ** 2 + (dlv.y - u.y) ** 2;

    if (d < bestD) {
      bestD = d;
      best = { x: dlv.x, y: dlv.y };
    }
  }

  return best;
};

const walkTo = (u: Unit, x: number, y: number) => {
  const to = routeTo(u, x, y);
  u.moveX = to.x;
  u.moveY = to.y;
  u.aimX = to.x || u.aimX;
  u.aimY = to.y || u.aimY;
  u.attackHeld = false;
};

const shop = (w: World, u: Unit, def: ChampDef) => {
  const list = BUY_LISTS.get(def.primary) ?? [];

  for (const id of list) {
    const it = ITEM_BY_ID[id];

    if (it && u.gold >= it.cost && !u.items.includes(id)) {
      buyItem(w, u, id);
      break;
    }
  }
};

const DUCK_REACHES = [2.5, 4.5] as const;
const DUCK_WAYS = 12;

const hidingSpot = (u: Unit, foe: Unit, home: { x: number; y: number }) => {
  let best: { x: number; y: number } | null = null;
  let bestD = Math.hypot(u.x - home.x, u.y - home.y) - 1;

  for (const reach of DUCK_REACHES) {
    for (let k = 0; k < DUCK_WAYS; k += 1) {
      const a = (k / DUCK_WAYS) * Math.PI * 2;
      const x = u.x + Math.cos(a) * reach;
      const y = u.y + Math.sin(a) * reach;
      const nearer = Math.hypot(x - foe.x, y - foe.y) < dist(u, foe) - 1;
      const d = Math.hypot(x - home.x, y - home.y);

      if (
        d < bestD &&
        !nearer &&
        clearWalk(u.x, u.y, x, y, u.radius) &&
        !exposed(foe.x, foe.y, { radius: u.radius, x, y })
      ) {
        best = { x, y };
        bestD = d;
      }
    }

    if (best) {
      return best;
    }
  }

  return null;
};

const retreat = (w: World, u: Unit) => {
  tryActive(w, u, "heal");
  tryActive(w, u, "shield");
  const sp = homeSpawn(u.slot);
  const en = nearestEnemy(w, u);
  const shooter = en?.attackType === "ranged" && dist(u, en) < SIGHT ? en : null;
  const hide = shooter && exposed(shooter.x, shooter.y, u) ? hidingSpot(u, shooter, sp) : null;

  if (hide) {
    walkTo(u, hide.x, hide.y);
  } else {
    walkTo(u, sp.x, sp.y);
  }

  if (en && dist(u, en) < 6) {
    tryActive(w, u, "blink");
  }
};

const FARM_REACH = 20;
const FARM_LEVEL = 4;
const NEARBY = 8;
const GOLEM_LEVEL = 6;

const nearestCreep = (w: World, u: Unit) => {
  const strong = u.level >= GOLEM_LEVEL && u.hp > u.maxHp * 0.75;
  let best: Unit | null = null;
  let bestD = u.level < FARM_LEVEL ? FARM_REACH : NEARBY;

  for (const t of w.units.values()) {
    if (t.kind !== "creep" || !t.alive) {
      continue;
    }

    const golem = t.champId === "frostgolem";
    const started = t.hp < t.maxHp * 0.9;
    const d = dist(u, t) - (golem && strong ? 12 : 0);

    if (d < bestD && (!golem || strong || (started && u.level >= GOLEM_LEVEL))) {
      best = t;
      bestD = d;
    }
  }

  return best;
};

const BLOCKING = 2.6;

const skeletonBetween = (w: World, u: Unit, to: { x: number; y: number }) => {
  for (const t of w.units.values()) {
    const ahead = (t.x - u.x) * (to.x - u.x) + (t.y - u.y) * (to.y - u.y) > 0;

    if (
      t.kind === "creep" &&
      t.alive &&
      t.champId !== "frostgolem" &&
      ahead &&
      dist(u, t) < BLOCKING
    ) {
      return t;
    }
  }

  return null;
};

const driftToThrone = (w: World, u: Unit) => {
  const jx = (rand(w) - 0.5) * 0.3;
  const jy = (rand(w) - 0.5) * 0.3;

  if (isInThrone(u.x, u.y)) {
    u.moveX = jx;
    u.moveY = jy;
  } else {
    const toCenter = routeTo(u, jx * 8, jy * 8);
    u.moveX = toCenter.x;
    u.moveY = toCenter.y;
  }

  u.aimX = u.moveX || u.aimX;
  u.aimY = u.moveY || u.aimY;
  u.attackHeld = false;
};

const overCover = (def: ChampDef, key: AbilityKey) => def.abilities[key].targeting === "ground";

const castBest = (
  w: World,
  u: Unit,
  def: ChampDef,
  target: Unit,
  now: { aim: { x: number; y: number }; closing: boolean; open: boolean },
) => {
  const { aim, closing, open } = now;
  const point = { x: target.x, y: target.y };
  const d = dist(u, target);

  for (const key of ALL_ABILITY_KEYS) {
    const slot = u.abilities[key];

    if (slot.rank < 1 || w.now < slot.readyAt) {
      continue;
    }

    const range = def.abilities[key].castRange || u.attackRange + 3;

    if (d > range + target.radius || (!open && !overCover(def, key))) {
      continue;
    }

    if (key === "R" && target.kind === "creep") {
      continue;
    }

    if (key === "R" && !(target.hp < target.maxHp * 0.55 || d < 6)) {
      continue;
    }

    if (key === "DASH" && !closing) {
      continue;
    }

    castAbility(w, u, key, { dir: aim, point });
    break;
  }
};

const fight = (w: World, u: Unit, def: ChampDef, target: Unit) => {
  const aim = norm(target.x - u.x, target.y - u.y);
  const move = routeTo(u, target.x, target.y);
  const d = dist(u, target);
  const wantRange = u.attackRange * 0.8;
  const open = d < SIGHT && canStrike(u, target);

  if (d > wantRange || !open) {
    u.moveX = move.x;
    u.moveY = move.y;

    if (d > 8) {
      tryActive(w, u, "haste");
    }
  } else {
    u.moveX = aim.y * 0.4;
    u.moveY = -aim.x * 0.4;
  }

  u.aimX = aim.x;
  u.aimY = aim.y;
  u.attackHeld = open && d <= u.attackRange + target.radius + 0.6;

  castBest(w, u, def, target, { aim, closing: d > wantRange || !open, open });
};

const tickBot = (w: World, u: Unit, median: number) => {
  const def = CHAMP_BY_ID[u.champId];

  if (!def) {
    return;
  }

  const lowHp = u.hp < u.maxHp * 0.32;
  const trailing = u.kills <= median;

  if (inOwnBase(u)) {
    shop(w, u, def);
  }

  if (isDisabled(u)) {
    tryActive(w, u, "cleanse");
  }

  if (isDisabled(u)) {
    return;
  }

  if (lowHp) {
    retreat(w, u);

    return;
  }

  const pickup = nearestPickup(w, u, trailing ? 22 : 12);
  const target = pickTarget(w, u);

  if (pickup && (!target || dist(u, pickup) < dist(u, target) - 3)) {
    const blocker = skeletonBetween(w, u, pickup);

    if (blocker) {
      fight(w, u, def, blocker);
    } else {
      walkTo(u, pickup.x, pickup.y);
    }

    return;
  }

  if (!target || dist(u, target) > SIGHT) {
    const creep = nearestCreep(w, u);

    if (creep) {
      fight(w, u, def, creep);
    } else {
      driftToThrone(w, u);
    }

    return;
  }

  fight(w, u, def, target);
};

export const tickBots = (w: World) => {
  if (w.phase !== "playing") {
    return;
  }

  const median = medianKills(w);

  for (const u of w.units.values()) {
    if (u.kind === "creep" && u.alive) {
      tickSkeleton(w, u);
      continue;
    }

    if (u.kind !== "hero" || !u.isBot || !u.alive) {
      continue;
    }

    tickBot(w, u, median);
  }
};
