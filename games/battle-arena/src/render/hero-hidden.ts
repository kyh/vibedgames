import { Line3, Vector3 } from "three";
import { OBSTACLES, SHOT_CLEARS } from "../data/map.ts";
import { surfaceHeight } from "../data/terrain.ts";
import type { Lump } from "./body-bulk.ts";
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

const SIGHT = new Line3();
const NEAREST = new Vector3();

const girthOf = (o: { radius: number }) => o.radius * (o.radius > BIG ? BIG_GIRTH : GIRTH);

const BY_ANYTHING = [0.65, 0.35] as const;
const BY_A_GIANT = [0.35, 0.1] as const;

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
  { now, squat, bulk }: { now: number; squat: boolean; bulk: readonly Lump[] },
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
    (o) =>
      (o.alive || now - o.lastHitAt < FALLING_MS) &&
      o.id !== me.id &&
      (o.radius <= BIG || bulk.length === 0) &&
      inLine(o, girthOf(o)),
  );

  let hidden = 0;

  for (const [high, side] of POINTS) {
    const px = me.x - dz * side;
    const pz = me.y + dx * side;
    SIGHT.start.set(px, foot + high * (squat ? SQUAT : 1), pz);
    SIGHT.end.copy(eye);

    if (
      bulk.some((b) => SIGHT.closestPointToPoint(b.at, true, NEAREST).distanceTo(b.at) < b.radius)
    ) {
      hidden += 1;
      continue;
    }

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
   *  `squat`: the hero is a mushroom right now, half as tall.
   *  `bulk`: where the big creatures around the hero have put their bodies. */
  update(
    me: Body | null,
    others: Iterable<Body>,
    eye: Vector3,
    {
      now,
      dt,
      engulfed,
      squat,
      bulk,
    }: { now: number; dt: number; engulfed: boolean; squat: boolean; bulk: readonly Lump[] },
  ) {
    if (me === null || !me.alive) {
      this.on = false;
      this.shown = 0;
      revealThrough(0);

      return;
    }

    const share = covered(me, others, eye, { bulk, now, squat });
    const [hides, shows] = bulk.length > 0 ? BY_A_GIANT : BY_ANYTHING;
    this.on = engulfed || share > (this.on ? shows : hides);
    const step = dt / FADE_S;
    this.shown = Math.min(1, Math.max(0, this.shown + (this.on ? step : -step)));
    revealThrough(this.shown, engulfed);
  }
}
