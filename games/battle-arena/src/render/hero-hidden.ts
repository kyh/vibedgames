import type { Vector3 } from "three";
import { OBSTACLES, SHOT_CLEARS } from "../data/map.ts";
import { surfaceHeight } from "../data/terrain.ts";
import { revealThrough } from "./silhouette.ts";

interface Body {
  id: string;
  x: number;
  y: number;
  radius: number;
  alive: boolean;
  /** When it last took a blow, on the match clock (ms). */
  lastHitAt: number;
}

const STEP = 0.35;
const TALLEST = 4.2;
const BODY_TALL = 1.7;
const FADE_S = 0.12;
const GIRTH = 1.15;
const BIG = 0.9;
const BIG_GIRTH = 1.5;

const girthOf = (o: { radius: number }) => o.radius * (o.radius > BIG ? BIG_GIRTH : GIRTH);

const HIDES = 0.65;
const SHOWS = 0.35;

const POINTS = [
  [0.35, -0.25],
  [0.35, 0.25],
  [0.95, -0.35],
  [0.95, 0.35],
  [1.5, 0],
  [2, 0],
] as const;

const FALLING_MS = 1100;
const SQUAT = 0.55;

const covered = (
  me: Body,
  others: Iterable<Body>,
  eye: Vector3,
  { now, squat }: { now: number; squat: boolean },
) => {
  const foot = surfaceHeight(me.x, me.y);
  const flat = Math.hypot(eye.x - me.x, eye.z - me.y) || 1;
  const dx = (eye.x - me.x) / flat;
  const dz = (eye.z - me.y) / flat;
  const climb = (eye.y - foot - 1) / flat;
  const reach = Math.min(flat, TALLEST / Math.max(0.2, climb));

  const inLine = (o: { x: number; y: number }, r: number) => {
    const along = (o.x - me.x) * dx + (o.y - me.y) * dz;

    return along > 0 && along < reach + r;
  };

  const walls = OBSTACLES.filter((o) => o.height >= SHOT_CLEARS && inLine(o, o.radius));

  const crowd = [...others].filter(
    (o) => (o.alive || now - o.lastHitAt < FALLING_MS) && o.id !== me.id && inLine(o, girthOf(o)),
  );

  let hidden = 0;

  for (const [high, side] of POINTS) {
    const px = me.x - dz * side;
    const pz = me.y + dx * side;

    for (let d = STEP; d < reach; d += STEP) {
      const x = px + dx * d;
      const z = pz + dz * d;
      const y = foot + high * (squat ? SQUAT : 1) + climb * d;
      const ground = surfaceHeight(x, z);

      const within = (o: { x: number; y: number; radius: number }, tall: number) =>
        y < ground + tall && (o.x - x) ** 2 + (o.y - z) ** 2 < o.radius ** 2;

      if (
        y < ground ||
        walls.some((o) => within(o, o.height)) ||
        crowd.some((o) =>
          within({ ...o, radius: girthOf(o) }, BODY_TALL * Math.max(1, o.radius / 0.6)),
        )
      ) {
        hidden += 1;
        break;
      }
    }
  }

  return hidden / POINTS.length;
};

/** Draws the hero's flat shape through whatever hides them, but only once most
 *  of the body is really gone behind the ground, a stone or a crowd. A puff or a
 *  petal in front of an arm is not hiding. */
export class HeroHidden {
  private on = false;
  private shown = 0;

  /** `engulfed`: an effect with a body of its own hides the hero.
   *  `squat`: the hero is a mushroom right now, half as tall. */
  update(
    me: Body | null,
    others: Iterable<Body>,
    eye: Vector3,
    { now, dt, engulfed, squat }: { now: number; dt: number; engulfed: boolean; squat: boolean },
  ) {
    if (me === null || !me.alive) {
      this.on = false;
      this.shown = 0;
      revealThrough(0);

      return;
    }

    const share = covered(me, others, eye, { now, squat });
    this.on = engulfed || share > (this.on ? SHOWS : HIDES);
    const step = dt / FADE_S;
    this.shown = Math.min(1, Math.max(0, this.shown + (this.on ? step : -step)));
    revealThrough(this.shown, engulfed);
  }
}
