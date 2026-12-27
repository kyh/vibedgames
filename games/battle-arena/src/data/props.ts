import { CAMPS, SPAWNS } from "./map.ts";

export interface PropSpec {
  model: string;
  x: number;
  y: number;
  rot: number;
  scale: number;
  radius: number;
  hp: number;
  explosive?: boolean;
}

const BARREL = { hp: 60, radius: 0.48 };
const CRATE = { hp: 100, radius: 0.58 };
const STACK = { hp: 150, radius: 0.78 };
const KEG = { hp: 60, radius: 0.45 };

/** Blast stats for an exploding keg (damage is dealt to ENEMIES of whoever
 *  broke it — chain-detonating your own kegs onto foes is the fun part). */
export const KEG_BLAST = { damage: 70, radius: 2.4 };

/** Gold coin a lucky prop drops (deterministic per-world roll on break). */
export const PROP_COIN_GOLD = 20;
export const PROP_COIN_CHANCE = 0.35;
export const PROP_RESPAWN_MS = 50_000;

const WAYSIDE = [
  { x: 28.5, y: 9.6 },
  { x: 5.4, y: 25.6 },
  { x: -29.4, y: 14.6 },
  { x: 29.6, y: 22.6 },
  { x: 3.2, y: 39.6 },
] as const;

/** The destructible prop layout for the current map. Deterministic — every
 *  client computes the identical list (order matters: unit.slot = index). */
export const destructibleProps = () => {
  const out: PropSpec[] = [];

  const add = (
    model: string,
    base: { radius: number; hp: number },
    x: number,
    y: number,
    rot: number,
    scale: number,
    explosive?: boolean,
  ) => {
    const spec: PropSpec = {
      hp: Math.round(base.hp * scale),
      model,
      radius: base.radius * scale,
      rot,
      scale,
      x,
      y,
    };

    if (explosive === true) {
      spec.explosive = true;
    }

    out.push(spec);
  };

  const lairs = CAMPS.filter((c) => c.id.startsWith("camp"));

  for (const [i, c] of lairs.entries()) {
    const ang = Math.atan2(c.y, c.x);
    const ox = Math.cos(ang);
    const oy = Math.sin(ang);
    const kind = i % 3;
    add("crate_large", CRATE, c.x + ox * 2.8, c.y + oy * 2.8, i, 0.85);
    add("barrel_large", BARREL, c.x + ox * 2.8 + oy * 1.1, c.y + oy * 2.8 - ox * 1.1, i * 2, 0.78);

    if (kind === 0) {
      add("keg", KEG, c.x + ox * 2.8 - oy * 0.9, c.y + oy * 2.8 + ox * 0.9, 1.1, 0.9, true);
      add("crates_stacked", STACK, c.x + oy * 3.2, c.y - ox * 3.2, ang + 1.1, 0.85);
    } else if (kind === 1) {
      add("keg_decorated", KEG, c.x - oy * 2.9, c.y + ox * 2.9, 0.7, 0.9, true);
    }
  }

  for (const [i, s] of SPAWNS.entries()) {
    const ang = Math.atan2(s.y, s.x);
    const rx = -Math.sin(ang);
    const ry = Math.cos(ang);
    add("crate_large", CRATE, s.x + rx * 4.4, s.y + ry * 4.4, i, 0.8);
    add("crate_large", CRATE, s.x + rx * 5.5, s.y + ry * 5.3, i + 0.6, 0.7);
    add("barrel_large", BARREL, s.x - rx * 4.4, s.y - ry * 4.4, i * 2, 0.78);
  }

  for (const [i, p] of WAYSIDE.entries()) {
    for (const side of [1, -1]) {
      const model = i % 2 === 0 ? "barrel_large" : "crate_large";
      add(model, i % 2 === 0 ? BARREL : CRATE, p.x * side, p.y * side, i * 1.7, 0.8);
    }
  }

  return out;
};
