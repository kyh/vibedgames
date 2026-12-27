import type { HostCombat } from "../net/host-combat.ts";
import {
  CONTACT_IFRAME_MS,
  DMG,
  ENEMY_SPECS,
  LANCER_CHARGE_HIT_RADIUS,
  PVP_DAMAGE_MULT,
  RAM_ASTEROID_CHIP,
  RAM_ASTEROID_DESTROY_R,
  RAM_DAMAGE,
  RAM_IMMUNITY_MS,
  RAM_KNOCKBACK,
  RAM_PVP_DRAIN,
  RAM_SELF_DRAIN,
  SHIP_RADIUS,
  UFO_RADIUS,
  asteroidContactDamage,
  enemyShotHit,
} from "../shared/constants.ts";
import type { PlayerNetState, SharedState, Vec } from "../shared/constants.ts";
import { bounceOff } from "../sys/flight.ts";
import { segHitsCircle } from "../sys/geometry.ts";
import { TESLA_POWER, TESLA_RANGE, hullContactDamage, rams } from "../sys/shield.ts";
import type { Rival } from "./rival.ts";

/** What a rival can run into this frame, and what comes of it. */
export interface Hazards {
  world: SharedState;
  hostCombat: HostCombat;
  ships: ReadonlyMap<string, PlayerNetState>;
  now: number;
  dt: number;
  /** Its shield takes `amount` from `at`; `by` is the ship to blame, or null. */
  hurt: (r: Rival, amount: number, at: Vec, by: string | null) => void;
  /** It rammed something. */
  rammed: (r: Rival) => void;
  /** Its shield threw a shot back along `angle`. */
  threw: (r: Rival, angle: number) => void;
}

const touches = (r: Rival, at: Vec, reach: number) =>
  Math.hypot(at.x - r.pilot.shipX, at.y - r.pilot.shipY) <= reach;

const bump = (r: Rival, h: Hazards, amount: number, at: Vec, by: string | null = null) => {
  if (h.now < r.contactAt) {
    return;
  }

  r.contactAt = h.now + CONTACT_IFRAME_MS;
  h.hurt(r, amount, at, by);
  bounceOff(r.pilot, at, 0.5);
};

const ram = (r: Rival, h: Hazards, id: string, at: Vec, by: string | null = null) => {
  if (!r.hull.spare(`ram:${id}`, RAM_IMMUNITY_MS, h.now)) {
    return false;
  }

  h.rammed(r);
  h.hurt(r, RAM_SELF_DRAIN, at, by);

  return true;
};

const meetAsteroids = (r: Rival, h: Hazards) => {
  const hit = h.world.asteroids.find((a) => touches(r, a, a.radius));

  if (!hit) {
    return;
  }

  if (!r.hull.rams()) {
    bump(r, h, asteroidContactDamage(hit.radius), hit);
  } else if (ram(r, h, hit.id, hit)) {
    const damage = hit.radius <= RAM_ASTEROID_DESTROY_R ? 1 : RAM_ASTEROID_CHIP;
    h.hostCombat.hostHandleHit({ damage, id: hit.id, kind: "asteroid" });
  }
};

const meetEnemies = (r: Rival, h: Hazards) => {
  const charging = (e: SharedState["enemies"][number]) =>
    e.kind === "lancer" && e.chargeUntil > h.now;

  const hit = h.world.enemies.find(
    (e) =>
      e.graceUntil <= h.now &&
      touches(r, e, charging(e) ? LANCER_CHARGE_HIT_RADIUS : ENEMY_SPECS[e.kind].hitRadius),
  );

  if (!hit) {
    return;
  }

  if (!r.hull.rams()) {
    bump(r, h, charging(hit) ? DMG.LANCER_CHARGE : hullContactDamage(hit.kind), hit);
  } else if (ram(r, h, hit.id, hit)) {
    const away = Math.atan2(hit.y - r.pilot.shipY, hit.x - r.pilot.shipX);
    h.hostCombat.hostHandleHit({
      damage: RAM_DAMAGE,
      id: hit.id,
      kind: "enemy",
      kx: Math.cos(away) * RAM_KNOCKBACK,
      ky: Math.sin(away) * RAM_KNOCKBACK,
    });
  }
};

const meetShots = (r: Rival, h: Hazards) => {
  const { shipX, shipY } = r.pilot;

  h.world.enemyShots = h.world.enemyShots.filter((s) => {
    const { dt } = h;

    const hit = segHitsCircle(
      s.x - s.vx * dt,
      s.y - s.vy * dt,
      s.x,
      s.y,
      shipX,
      shipY,
      SHIP_RADIUS,
    );

    if (!hit || !r.pilot.alive) {
      return true;
    }

    const { drain, thrown } = r.hull.bounce(enemyShotHit(Math.hypot(s.vx, s.vy)).dmg, h.now);

    if (thrown) {
      h.threw(r, Math.atan2(-s.vy, -s.vx));
    }

    h.hurt(r, drain, s, null);

    return false;
  });
};

const meetShips = (r: Rival, h: Hazards) => {
  for (const [id, st] of h.ships) {
    if (id === r.id || !st.alive || !st.present || st.invuln) {
      continue;
    }

    if (touches(r, st, SHIP_RADIUS * 2)) {
      if (rams(st)) {
        bump(r, h, RAM_PVP_DRAIN, st, id);
      }

      if (r.hull.rams()) {
        ram(r, h, id, st, id);
      }
    }

    if (st.tesla && touches(r, st, TESLA_RANGE) && r.hull.spare(id, 120, h.now)) {
      h.hurt(r, TESLA_POWER * 100 * PVP_DAMAGE_MULT, st, id);
    }
  }
};

/** Everything a rival flew into this frame. */
export const meetHazards = (r: Rival, h: Hazards) => {
  if (!r.pilot.alive || r.hull.untouchable(h.now)) {
    return;
  }

  meetAsteroids(r, h);
  meetEnemies(r, h);
  meetShots(r, h);
  const { ufo } = h.world;

  if (ufo && touches(r, ufo, UFO_RADIUS)) {
    bump(r, h, DMG.UFO_HULL, ufo);
  }

  if (r.pilot.alive) {
    meetShips(r, h);
  }
};
