import { SWING_REACH } from "../data/siege.ts";
import { tryAimedAttack } from "../sim/combat.ts";
import { dist } from "../sim/math.ts";
import type { Vec2 } from "../sim/math.ts";
import { disabled } from "../sim/stats.ts";
import { dashHero, issueOrder } from "../sim/world.ts";
import type { Unit, World } from "../sim/types.ts";

const STEP_BACK_MS = 280;
const TURN_MS = 900;
const SHOOTER_GAP = 210;
const DODGE_RANGE = 230;
const BLAST_RANGE = 150;
const ELBOW_ROOM = 90;
const SLAM_WARNING_MS = 420;

interface Arena extends Vec2 {
  rx: number;
  ry: number;
}

interface Fighter {
  unit: Unit;
  side: 1 | -1;
  turnAt: number;
  thinkAt: number;
  focus?: string;
  rest?: Vec2;
}

const heading = (from: Vec2, to: Vec2) => Math.atan2(to.y - from.y, to.x - from.x);

const ahead = (from: Vec2, angle: number, length: number) => ({
  x: from.x + Math.cos(angle) * length,
  y: from.y + Math.sin(angle) * length,
});

const driftAt = (gap: number) => {
  if (gap < SHOOTER_GAP - 50) {
    return 2.4;
  }

  return gap > SHOOTER_GAP + 60 ? 0.5 : 1.5;
};

const elusive = (u: Unit) => u.statuses.some((s) => s.kind === "untargetable");

const inside = (arena: Arena, p: Vec2) => {
  const dx = p.x - arena.x;
  const dy = p.y - arena.y;
  const out = Math.hypot(dx / arena.rx, dy / arena.ry);

  return out <= 1 ? p : { x: arena.x + dx / out, y: arena.y + dy / out };
};

/** Fights the way players do for the trailer: step in, swing, step off, circle, keep range and dash out of the way of what is thrown. */
export const createBrawl = (w: World, arena: Arena) => {
  const fighters: Fighter[] = [];
  const dodged = new Set<string>();

  const foeOf = (f: Fighter) => {
    const named = f.focus === undefined ? undefined : w.units.get(f.focus);

    if (named?.alive === true) {
      return named;
    }

    let best: Unit | undefined;

    for (const e of w.units.values()) {
      const fair =
        e.alive &&
        e.team !== f.unit.team &&
        e.kind !== "structure" &&
        e.neutral !== true &&
        !elusive(e);

      if (fair && (!best || dist(f.unit, e) < dist(f.unit, best))) {
        best = e;
      }
    }

    return best;
  };

  const dodge = (f: Fighter) => {
    const u = f.unit;

    for (const p of w.projectiles.values()) {
      const lobbed = p.kind === "fireball" || p.kind === "dynamite";
      const mine = dist({ x: p.tx, y: p.ty }, u) < BLAST_RANGE && dist(p, u) < DODGE_RANGE;

      if (lobbed && mine && p.team !== u.team && !dodged.has(p.id)) {
        dodged.add(p.id);
        const aside = heading(p, u) + f.side * 1.4;
        dashHero(w, u, Math.cos(aside), Math.sin(aside));

        return;
      }
    }

    for (const t of w.telegraphs.values()) {
      if (t.team !== u.team && dist(t, u) < t.r && t.hitAt - w.now < SLAM_WARNING_MS) {
        const out = heading(t, u);
        dashHero(w, u, Math.cos(out), Math.sin(out));

        return;
      }
    }
  };

  const apart = (u: Unit, goal: Vec2) => {
    const p = { ...goal };

    for (const { unit } of fighters) {
      const gap = dist(unit, p);

      if (unit !== u && unit.alive && unit.team === u.team && gap < ELBOW_ROOM) {
        const away = gap > 1 ? heading(unit, p) : 0;
        p.x += Math.cos(away) * (ELBOW_ROOM - gap);
        p.y += Math.sin(away) * (ELBOW_ROOM - gap);
      }
    }

    return p;
  };

  const footing = (f: Fighter, foe: Unit) => {
    const u = f.unit;
    const gap = dist(u, foe);
    const toward = heading(u, foe);

    if (u.projectileSpeed > 0) {
      return ahead(u, toward + f.side * driftAt(gap), 110);
    }

    if (w.now - u.lastAttackAt < STEP_BACK_MS && !disabled(foe)) {
      return ahead(u, toward + f.side * 2.2, 80);
    }

    return ahead(foe, toward + Math.PI - f.side * 0.5, u.radius + foe.radius + 24);
  };

  const settle = ({ rest, unit }: Fighter) => {
    if (rest && dist(unit, rest) > 14) {
      issueOrder(w, unit, { to: rest, type: "move" });

      return;
    }

    issueOrder(w, unit, { type: "hold" });

    if (rest) {
      unit.facing = 1;
    }
  };

  const think = (f: Fighter) => {
    const u = f.unit;
    const foe = foeOf(f);

    if (!u.alive || disabled(u) || u.hero?.channel) {
      return;
    }

    if (!foe) {
      settle(f);

      return;
    }

    if (w.now >= f.turnAt) {
      f.side = f.side === 1 ? -1 : 1;
      f.turnAt = w.now + TURN_MS;
    }

    dodge(f);
    const reach = u.projectileSpeed > 0 ? u.attackRange : u.attackRange + SWING_REACH - 20;

    const close = dist(u, foe) - foe.radius <= reach;

    if (close) {
      tryAimedAttack(w, u, foe.x - u.x, foe.y - u.y);
    }

    if (w.now < f.thinkAt) {
      return;
    }

    f.thinkAt = w.now + 90;

    const room = u.projectileSpeed > 0 ? 1.3 : 1;
    const pitch = { ...arena, rx: arena.rx * room, ry: arena.ry * room };
    issueOrder(w, u, { to: inside(pitch, apart(u, footing(f, foe))), type: "move" });
  };

  return {
    enter: (unit: Unit, focus?: Unit) => {
      const n = fighters.length;
      unit.attackSpeedBase *= 1.5;
      unit.lastAttackAt = -10_000;
      fighters.push({
        focus: focus?.id,
        side: n % 2 === 0 ? 1 : -1,
        thinkAt: 0,
        turnAt: w.now + 500 + n * 170,
        unit,
      });
    },
    face: (unit: Unit, focus: Unit, rest?: Vec2) => {
      for (const f of fighters) {
        if (f.unit === unit) {
          f.focus = focus.id;
          f.rest = rest;
        }
      }
    },
    tick: () => {
      for (const f of fighters) {
        think(f);
      }
    },
  };
};
