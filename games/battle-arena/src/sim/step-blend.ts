import type { World } from "./types.ts";

const JUMP_DIST = 6;

interface Spot {
  x: number;
  y: number;
}

const blendInto = (
  body: Spot,
  prev: Spot | undefined,
  alpha: number,
  saved: Map<string, Spot>,
  id: string,
) => {
  if (!prev) {
    return;
  }

  const dx = body.x - prev.x;
  const dy = body.y - prev.y;

  if (dx * dx + dy * dy > JUMP_DIST * JUMP_DIST) {
    return;
  }

  saved.set(id, { x: body.x, y: body.y });
  body.x = prev.x + dx * alpha;
  body.y = prev.y + dy * alpha;
};

/**
 * Draws a fixed-step sim between its previous and current step: remember every
 * body before each step, then `draw` the world at the accumulator's alpha and
 * `restore` the stepped positions before anything steps it again. A body that
 * moved further than a jump in one step (a respawn, a blink) is drawn where it
 * landed.
 */
export class StepBlend {
  private readonly units = new Map<string, Spot>();
  private readonly shots = new Map<string, Spot>();
  private readonly savedUnits = new Map<string, Spot>();
  private readonly savedShots = new Map<string, Spot>();
  private drawn: World | null = null;

  /** Record where everything stands before a step. */
  remember(world: World) {
    this.units.clear();
    this.shots.clear();

    for (const u of world.units.values()) {
      if (u.kind !== "prop") {
        this.units.set(u.id, { x: u.x, y: u.y });
      }
    }

    for (const p of world.projectiles.values()) {
      this.shots.set(p.id, { x: p.x, y: p.y });
    }
  }

  /** Forget the previous step: the world was replaced, or stopped stepping. */
  forget() {
    this.units.clear();
    this.shots.clear();
  }

  /** Put every body at `alpha` (0 previous step, 1 current) of the way through the last step. */
  draw(world: World, alpha: number) {
    this.restore();
    this.drawn = world;
    const k = Math.min(1, Math.max(0, alpha));

    for (const u of world.units.values()) {
      blendInto(u, this.units.get(u.id), k, this.savedUnits, u.id);
    }

    for (const p of world.projectiles.values()) {
      blendInto(p, this.shots.get(p.id), k, this.savedShots, p.id);
    }
  }

  /** Put back the stepped positions `draw` replaced. */
  restore() {
    const world = this.drawn;
    this.drawn = null;

    if (!world) {
      return;
    }

    for (const [id, at] of this.savedUnits) {
      const u = world.units.get(id);

      if (u) {
        u.x = at.x;
        u.y = at.y;
      }
    }

    for (const [id, at] of this.savedShots) {
      const p = world.projectiles.get(id);

      if (p) {
        p.x = at.x;
        p.y = at.y;
      }
    }

    this.savedUnits.clear();
    this.savedShots.clear();
  }
}
