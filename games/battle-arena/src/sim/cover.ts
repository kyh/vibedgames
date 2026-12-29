import { BOSS_POS, OBSTACLES, SHOT_CLEARS } from "../data/map.ts";
import { rampClimb, TILES } from "../data/terrain.ts";
import { HILL_H, isBlocked, isHill, isRamp, tileAt } from "../data/tiles.ts";
import type { Vec2 } from "./math.ts";

export type CoverKind = "leaf" | "stone" | "earth" | "cloth";

export interface CoverHit extends Vec2 {
  cover: CoverKind;
  /** Distance travelled from the start before the wall. */
  far: number;
}

type Body = Vec2 & { radius: number };

const STRIDE = 0.2;
const TOO_STEEP = 0.5;
const TOO_HIGH = 1.05;
const DAIS_SOLID = 4.6;
const BACK_OFF = 0.08;
const FLANK = 0.75;
const STONE_SHOT = 0.85;
const NOTCH = 4.5;
const NOTCH_RISE = 1.35;

const levelAt = (x: number, y: number) => {
  const t = TILES[tileAt(x, y)] ?? "trees";

  if (isHill(t)) {
    return HILL_H;
  }

  return isRamp(t) ? HILL_H * rampClimb(x, y) : 0;
};

const entersDisc = (
  a: Vec2,
  ux: number,
  uy: number,
  far: number,
  o: { x: number; y: number; radius: number },
) => {
  const rx = o.x - a.x;
  const ry = o.y - a.y;
  const along = rx * ux + ry * uy;
  const off2 = rx * rx + ry * ry - along * along;
  const r2 = o.radius * o.radius;

  if (along <= 0 || off2 >= r2 || rx * rx + ry * ry <= r2) {
    return Infinity;
  }

  const at = along - Math.sqrt(r2 - off2);

  return at <= far ? at : Infinity;
};

const DAIS = { ...BOSS_POS, radius: DAIS_SOLID };

const groundStop = (a: Vec2, ux: number, uy: number, far: number, behind: number) => {
  let level = levelAt(a.x - ux * behind, a.y - uy * behind);
  let brink = { far: -Infinity, level: 0 };

  for (let d = Math.min(STRIDE - behind, far); ; d = Math.min(d + STRIDE, far)) {
    const x = a.x + ux * d;
    const y = a.y + uy * d;

    if (d > 0 && isBlocked(TILES[tileAt(x, y)] ?? "trees")) {
      return { cover: "leaf", far: d } as const;
    }

    const next = levelAt(x, y);

    if (level - next > TOO_STEEP) {
      brink = { far: d, level };
    }

    const acrossNotch = d - brink.far <= NOTCH && next - brink.level <= NOTCH_RISE;

    if (d > 0 && next - level > TOO_HIGH && !acrossNotch) {
      return { cover: "earth", far: d } as const;
    }

    if (d >= far) {
      return null;
    }

    level = next;
  }
};

/** What a shot flying from a to b runs into first. Trees, hedges, stones, tents,
 *  the king's dais and the face of a hill stop it; it flies down off a hill, up
 *  a ramp, and across a narrow notch in a hill's edge or beside a ramp. `flown` is how far a shot already
 *  in the air has come along this line. Null when nothing is in the way. */
export const firstCover = (ax: number, ay: number, bx: number, by: number, flown = 0) => {
  const whole = Math.hypot(bx - ax, by - ay);

  if (whole < 1e-4) {
    return null;
  }

  const a = { x: ax, y: ay };
  const ux = (bx - ax) / whole;
  const uy = (by - ay) / whole;
  let far = entersDisc(a, ux, uy, whole, DAIS);
  let cloth = false;

  for (const o of OBSTACLES) {
    if (o.height < SHOT_CLEARS) {
      continue;
    }

    const at = entersDisc(a, ux, uy, whole, {
      ...o,
      radius: o.radius * (o.cloth === true ? 1 : STONE_SHOT),
    });

    if (at < far) {
      far = at;
      cloth = o.cloth ?? false;
    }
  }

  const ground = groundStop(a, ux, uy, Math.min(far, whole), Math.min(flown, NOTCH));

  if (!ground && far === Infinity) {
    return null;
  }

  const stop = Math.max(0, (ground ? ground.far - STRIDE : far) - BACK_OFF);

  return {
    cover: ground?.cover ?? (cloth ? "cloth" : "stone"),
    far: stop,
    x: ax + ux * stop,
    y: ay + uy * stop,
  } satisfies CoverHit;
};

/** Can a blow from (x, y) reach any side of this body, or is it behind cover? */
export const exposed = (x: number, y: number, body: Body) => {
  if (!firstCover(x, y, body.x, body.y)) {
    return true;
  }

  const d = Math.hypot(body.x - x, body.y - y) || 1;
  const sx = (-(body.y - y) / d) * body.radius * FLANK;
  const sy = ((body.x - x) / d) * body.radius * FLANK;

  return !firstCover(x, y, body.x + sx, body.y + sy) || !firstCover(x, y, body.x - sx, body.y - sy);
};

/** Can these two bodies trade blows? A blade needs an open way in both
 *  directions, so nobody swings down off a cliff at someone who can't swing back. */
export const inTouch = (a: Body, b: Body) => exposed(a.x, a.y, b) && exposed(b.x, b.y, a);
