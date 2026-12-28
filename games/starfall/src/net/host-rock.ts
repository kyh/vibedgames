import { ENEMY_SPECS } from "../shared/constants.ts";
import type { EnemyState, SharedState } from "../shared/constants.ts";
import { SHOP_R } from "../shared/terrain.ts";
import type { Rocks } from "../sys/rocks.ts";

const RAM_POWER = 40;
const RAM_EVERY_MS = 50;
const HULL_POWER = 34;
const HULL_EVERY_MS = 110;

const HULL_FIT = 15;
const DRIFT_KEEP = 0.8;

interface Drifter {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** What rock does to everything the host moves: hulls stop and slide, drifters
 *  bounce, shots die — and the two that are heavier than rock go through it.
 *  A shop's rim turns back everything hostile but the boss. */
export class HostRock {
  private readonly rammedAt = new Map<string, number>();

  private readonly world: SharedState;

  private readonly rocks: Rocks;

  constructor(world: SharedState, rocks: Rocks) {
    this.world = world;
    this.rocks = rocks;
  }

  step(now: number) {
    const w = this.world;
    const { terrain } = this.rocks;

    if (terrain.seed === 0) {
      return;
    }

    for (const e of w.enemies) {
      this.moveHull(e, now);
    }

    for (const a of w.asteroids) {
      this.bounce(a, a.radius * 0.7, 1);
      this.fence(a, a.radius);
    }

    for (const it of w.items) {
      this.bounce(it, 10, DRIFT_KEEP);
    }

    for (const s of w.shards) {
      this.bounce(s, 4, DRIFT_KEEP);
    }

    w.enemyShots = w.enemyShots.filter(
      (s) => !terrain.solidAt(s.x, s.y) && !terrain.shopAt(s.x, s.y),
    );

    if (this.rammedAt.size > w.enemies.length + 8) {
      this.rammedAt.clear();
    }
  }

  private moveHull(e: EnemyState, now: number) {
    const r = ENEMY_SPECS[e.kind].hitRadius;

    if (e.kind === "dreadnought") {
      this.ram(e, r * 1.35, HULL_POWER, HULL_EVERY_MS, now);

      return;
    }

    if (e.kind === "lancer" && e.chargeUntil > now) {
      this.ram(e, 36, RAM_POWER, RAM_EVERY_MS, now);
    }

    this.fence(e, r);
    this.rocks.terrain.pushOut(e, Math.min(HULL_FIT, Math.max(8, r * 0.95)));
  }

  private fence(d: Drifter, r: number) {
    const shop = this.rocks.terrain.shopAt(d.x, d.y, r);

    if (!shop) {
      return;
    }

    const dist = Math.hypot(d.x - shop.x, d.y - shop.y) || 1;
    const nx = (d.x - shop.x) / dist;
    const ny = (d.y - shop.y) / dist;
    const into = d.vx * nx + d.vy * ny;
    d.x = shop.x + nx * (SHOP_R + r);
    d.y = shop.y + ny * (SHOP_R + r);

    if (into < 0) {
      d.vx -= 2 * into * nx;
      d.vy -= 2 * into * ny;
    }
  }

  private ram(e: EnemyState, radius: number, power: number, everyMs: number, now: number) {
    if (now - (this.rammedAt.get(e.id) ?? 0) >= everyMs) {
      this.rammedAt.set(e.id, now);
      this.rocks.cut(e.x, e.y, radius, power, now, false);
    }
  }

  private bounce(d: Drifter, r: number, keep: number) {
    const n = this.rocks.terrain.pushOut(d, r);

    if (!n) {
      return;
    }

    const into = d.vx * n.x + d.vy * n.y;

    if (into < 0) {
      d.vx = (d.vx - 2 * into * n.x) * keep;
      d.vy = (d.vy - 2 * into * n.y) * keep;
    }
  }
}
