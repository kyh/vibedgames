import { DAZE_REST, PIECES } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import { fullHp, isRaised, workOf } from "./piece.ts";
import type { Piece } from "./piece.ts";
import type { Unit, World } from "./world.ts";

/** How far a bell mends. */
export const MEND_REACH = 9;
const TOLL_REACH = 7.5;
const TOLL_REST = 8;

/** How far a great oak mends. */
export const OAK_REACH = 8;
const COIL_REACH = 8.5;
const COIL_REST = 4;
const COIL_ARCS = 3;
const BURST = 5;
const REGROW_AFTER = 3;
const SPIKE_REACH = 2.25;
const SPIKE_REST = 4.5;

/** How wide a piece hides sheep round it. */
export const shadeOf = (kind: PieceKind) => {
  if (kind === "mistpot") {
    return 4.6;
  }

  return kind === "oak" ? 3 : 0;
};

const middle = (p: Piece) => {
  const half = PIECES[p.kind].size / 2;

  return { x: p.x + half, y: p.y + half };
};

const wolfNear = (world: World, p: Piece, reach: number, now: number) => {
  const { x, y } = middle(p);
  let best: Unit | null = null;
  let least = reach;

  for (const u of world.units.values()) {
    const d = Math.hypot(u.x - x, u.y - y);

    if (u.team === "wolf" && u.cloakUntil < now && d < least) {
      best = u;
      least = d;
    }
  }

  return best;
};

const tell = (world: World, piece: Piece, kind: PieceKind, to: Unit | null) => {
  const { x, y } = to ?? middle(piece);
  world.events.push({ kind, piece, to: to?.id ?? "", type: "work", x, y });
};

const sling = (world: World, p: Piece, now: number) => {
  const wolf = wolfNear(world, p, isRaised(p) ? 10.5 : 7.5, now);
  p.slingAt = now + (wolf ? 2.6 : 0.3);

  if (wolf) {
    wolf.slowUntil = now + 2;
    tell(world, p, "hive", wolf);
  }
};

const blow = (world: World, p: Piece, now: number) => {
  const reach = isRaised(p) ? 6.5 : 4.4;
  const wolf = wolfNear(world, p, reach, now);
  p.slingAt = now + (wolf ? 4.2 : 0.2);

  if (!wolf) {
    return;
  }

  const from = middle(p);
  tell(world, p, "bellows", wolf);

  for (const u of world.units.values()) {
    const near = u.team === "wolf" && Math.hypot(u.x - from.x, u.y - from.y) < reach;

    if (near && world.shove(u, from, isRaised(p) ? 5 : 3.6, now)) {
      u.slowUntil = Math.max(u.slowUntil, now + 2.6);
    }
  }
};

const zap = (world: World, p: Piece, now: number) => {
  const { x, y } = middle(p);

  const struck = [...world.units.values()]
    .filter(
      (u) =>
        u.team === "wolf" &&
        now >= u.dazedUntil + DAZE_REST &&
        Math.hypot(u.x - x, u.y - y) < COIL_REACH,
    )
    .slice(0, COIL_ARCS);

  p.slingAt = now + (struck.length > 0 ? COIL_REST : 0.2);

  for (const wolf of struck) {
    world.daze(wolf, wolf.slowUntil > now ? 2.1 : 1, now);
    tell(world, p, "coil", wolf);
  }
};

const mend = (world: World, from: Piece, reach: number, share: number) => {
  const { x, y } = middle(from);

  for (const q of world.pieces.values()) {
    const spot = middle(q);

    if (Math.hypot(spot.x - x, spot.y - y) < reach) {
      q.hp = Math.min(fullHp(q), q.hp + fullHp(q) * share);
    }
  }
};

const toll = (world: World, p: Piece, now: number) => {
  p.slingAt = now + TOLL_REST;
  mend(world, p, MEND_REACH, 0.16);
  tell(world, p, "bell", null);
  const { x, y } = middle(p);

  for (const u of world.units.values()) {
    if (u.team === "wolf" && Math.hypot(u.x - x, u.y - y) < TOLL_REACH) {
      world.daze(u, 1.1, now);
    }
  }
};

const jab = (world: World, p: Piece, wolf: Unit, now: number) => {
  if (!world.daze(wolf, 0.9, now)) {
    return false;
  }

  tell(world, p, "spikes", wolf);

  if (isRaised(p)) {
    world.shove(wolf, middle(p), 2.8, now);
  }

  return true;
};

const prick = (world: World, p: Piece, now: number) => {
  const wolf = wolfNear(world, p, SPIKE_REACH, now);
  p.slingAt = now + (wolf && jab(world, p, wolf, now) ? SPIKE_REST : 0.1);
};

const PULSED = new Map<PieceKind, (world: World, p: Piece, now: number) => void>([
  ["bell", toll],
  ["bellows", blow],
  ["coil", zap],
  ["hive", sling],
  ["spikes", prick],
]);

/** How many acorns a clover patch grows in a second. */
export const cropOf = (p: Piece) => (isRaised(p) ? 0.24 : 0.16);

/** One step of everything that pieces do by themselves. */
export const toil = (world: World, now: number, dt: number) => {
  for (const p of world.pieces.values()) {
    const work = workOf(p);

    if (now >= p.slingAt) {
      PULSED.get(work)?.(world, p, now);
    }

    if (work === "clover") {
      const owner = world.units.get(p.owner);

      if (owner && !owner.puff) {
        owner.gold += cropOf(p) * dt;
      }
    } else if (work === "oak") {
      mend(world, p, OAK_REACH, 0.035 * dt);
    }

    if (p.kind === "hedge" && now - p.hurtAt > REGROW_AFTER) {
      p.hp = Math.min(fullHp(p), p.hp + fullHp(p) * 0.08 * dt);
    }
  }
};

/** What a bitten piece does back. */
export const retort = (world: World, p: Piece, wolf: Unit, now: number) => {
  if (workOf(p) === "spikes") {
    jab(world, p, wolf, now);
  }
};

/** A bitten straw sheep bursts; true when it took the bite for the wall under it. */
export const popDecoy = (world: World, p: Piece, wolf: Unit, now: number) => {
  if (workOf(p) !== "decoy") {
    return false;
  }

  const { x, y } = middle(p);
  tell(world, p, "decoy", null);
  world.daze(wolf, 1.3, now);

  if (!isRaised(p)) {
    return false;
  }

  for (const u of world.units.values()) {
    if (u.team === "wolf" && Math.hypot(u.x - x, u.y - y) < BURST) {
      world.daze(u, 1.3, now);
    }
  }

  p.top = "";
  p.hp = Math.max(1, Math.min(p.hp, fullHp(p)));

  return true;
};

/** A broken crate gives its owner back what went into it. */
export const repay = (world: World, p: Piece) => {
  const owner = world.units.get(p.owner);

  if (p.kind === "crate" && owner) {
    const pay = 1 + (p.tier - 1) * 2;
    owner.gold += pay;
    world.events.push({ id: owner.id, pay, type: "refund", ...middle(p) });
  }
};
