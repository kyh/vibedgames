import { sfx } from "../audio/sfx.ts";
import type { HostIntents, Salvo } from "../net/intents.ts";
import { contactPoint } from "../render/combat-visuals.ts";
import { HITSPARK_SKIP_BUDGET } from "../render/fx-pool.ts";
import type { FxPool } from "../render/fx-pool.ts";
import { now as simNow } from "../shared/clock.ts";
import {
  ENEMY_SPECS,
  LANCER_CHARGE_HIT_RADIUS,
  UFO_RADIUS,
  POINTS,
  PVP_DAMAGE_MULT,
  SHIP_RADIUS,
  asteroidDestroyedBy,
  enemyPoints,
  exposed,
} from "../shared/constants.ts";
import type { AsteroidState, SharedState, Vec } from "../shared/constants.ts";
import type { Link } from "../state/link.ts";
import type { Pilot } from "../state/pilot.ts";
import { beamHitSeg, beamHitsCircle } from "./beam.ts";
import type { Beam, TargetRef } from "./beam.ts";
import type { BeamOwner, BeamSim } from "./beam-sim.ts";
import { DEG } from "./geometry.ts";
import type { Perks } from "./perks.ts";
import type { Progression } from "./progression.ts";
import type { Weapons } from "./weapons.ts";

const HEAVY_POWER = 0.9;

const NO_ASTEROIDS: readonly AsteroidState[] = [];

export interface ShooterHitsDeps {
  world: SharedState;
  pilot: Pilot;
  fx: FxPool;
  weapons: Weapons;
  sim: BeamSim;
  progress: Progression;
  intents: HostIntents;
  link: Link;
  /** Built after the hits; resolved at call time. */
  perks: () => Perks;
}

/** One beam struck something. */
export interface Landing {
  target: TargetRef;
  power: number;
  blast: boolean;
  /** The target is left alone longer after. */
  heavy: boolean;
  at: Vec;
}

interface HitPass {
  beams: Beam[];
  owner: BeamOwner;
  land: ((hit: Landing) => void) | null;
  sparksOk: boolean;
  now: number;
}

const landingOf = (b: Beam, target: TargetRef, at: Vec) =>
  ({
    at,
    blast: b.exploding,
    heavy: b.exploding || b.glaive !== null || b.weapon.power >= HEAVY_POWER,
    power: b.weapon.power,
    target,
  }) satisfies Landing;

/** What a hit on a ship drains, as its target counts it. */
export const salvoOf = ({ at, blast, heavy, power }: Landing) => {
  const drain = power * 100 * PVP_DAMAGE_MULT;

  return { at, blast: blast ? drain : 0, heavy, shot: blast ? 0 : drain } satisfies Salvo;
};

/** Shooter-side hit detection: my beams against host-owned targets, reported to the host with the destroy bonus predicted locally — and the same contact reactions for every remote player's beams. */
export class ShooterHits {
  /** Targets whose destroy bonus I already self-awarded, awaiting host removal
   *  (id → time). Dedupes the bonus for beams that survive hits (LASER pierces
   *  and re-intersects every frame until the host's echo lands). */
  predictedKills = new Map<string, number>();

  private readonly world: SharedState;

  private readonly pilot: Pilot;

  private readonly fx: FxPool;

  private readonly weapons: Weapons;

  private readonly sim: BeamSim;

  private readonly progress: Progression;

  private readonly intents: HostIntents;

  private readonly link: Link;

  private readonly perks: () => Perks;

  constructor(deps: ShooterHitsDeps) {
    this.world = deps.world;
    this.pilot = deps.pilot;
    this.fx = deps.fx;
    this.weapons = deps.weapons;
    this.sim = deps.sim;
    this.progress = deps.progress;
    this.intents = deps.intents;
    this.link = deps.link;
    this.perks = deps.perks;
  }

  private recordMasteryContact(beam: Beam, enemyId: string, now: number) {
    if (beam.mastery) {
      this.pilot.mastery.contact(beam.mastery, enemyId, beam.glaive?.returning ?? false, now);
    }
  }

  /** Self-award a predicted destroy bonus once per target (the host's echo
   *  later prunes the entry). Returns false when already predicted. */
  predictKill(
    id: string,
    xp: number,
    kind: "enemy" | "asteroid" | "ufo",
    x: number,
    y: number,
    now: number,
  ) {
    if (this.predictedKills.has(id)) {
      return false;
    }

    this.predictedKills.set(id, now);
    this.progress.registerKill(xp, now, kind, x, y);
    this.perks().onKill(kind === "ufo" ? { kind } : { id, kind }, { x, y }, now);

    return true;
  }

  /**
   * Shooter-side hit detection: I detect my own beams hitting host-owned
   * targets and report damage to the host, which applies it. Score is
   * awarded locally, with the destroy bonus predicted from the same damage
   * formula the host runs.
   */
  detectMyHits(now: number) {
    if (!this.pilot.spawned) {
      return;
    }

    this.scan({
      beams: this.weapons.beams,
      now,
      owner: this.weapons.owner,
      land: null,
      sparksOk: this.fx.aliveParticles() <= HITSPARK_SKIP_BUDGET,
    });

    for (const [id, t] of this.predictedKills) {
      if (now - t > 5000) {
        this.predictedKills.delete(id);
      }
    }
  }

  /** Another ship's beams against the same targets: they stop and burst as
   *  mine do. `land` hears each hit of a ship this client flies. */
  react(beams: Beam[], owner: BeamOwner, now: number, land: ((hit: Landing) => void) | null) {
    this.scan({ beams, land, now, owner, sparksOk: false });
  }

  private scan(pass: HitPass) {
    for (const b of pass.beams) {
      if (b.vanished || b.chain) {
        continue;
      }

      if (b.mine && !b.exploding) {
        continue;
      }

      this.hitAsteroids(pass, b);

      if (b.vanished) {
        continue;
      }

      this.hitEnemies(pass, b);

      if (b.vanished) {
        continue;
      }

      this.hitUfo(pass, b);

      if (!b.vanished) {
        this.hitRivals(pass, b);
      }

      if (b.weapon.explosion && !b.exploding && !b.vanished && b.collapseUntil === 0) {
        this.burstOnShips(pass, b);
      }
    }
  }

  private burstOnShips(pass: HitPass, b: Beam) {
    const { link, pilot } = this;
    const meets = (x: number, y: number) => beamHitSeg(b, x, y) !== null;
    const mine = !pass.owner.local && pilot.spawned && pilot.alive;

    const met =
      (mine && meets(pilot.shipX, pilot.shipY)) ||
      [...link.peerStates].some(
        ([id, st]) =>
          id !== pass.owner.id &&
          !link.rivals.has(id) &&
          st !== null &&
          exposed(st) &&
          meets(st.x, st.y),
      );

    if (met && b.weapon.singularity) {
      this.sim.startCollapse(b, pass.owner, pass.now);
    } else if (met) {
      this.sim.onBeamHit(pass.beams, b, pass.owner, pass.now);
    }
  }

  private hitRivals(pass: HitPass, b: Beam) {
    const { link } = this;

    for (const id of link.rivals) {
      const st = id === pass.owner.id ? null : link.peerStates.get(id);

      if (!st || !exposed(st) || b.hitIds.has(id) || beamHitSeg(b, st.x, st.y) === null) {
        continue;
      }

      if (b.weapon.singularity && !b.exploding) {
        this.sim.startCollapse(b, pass.owner, pass.now);
        break;
      }

      b.hitIds.add(id);
      const contact = contactPoint(b.tail, b.head, st, SHIP_RADIUS, b.exploding);
      const impactAngle = b.angle;
      const hit = landingOf(b, { id, kind: "player" }, contact);
      this.sim.onBeamHit(pass.beams, b, pass.owner, pass.now);
      pass.land?.(hit);

      if (pass.owner.local) {
        this.hitSparks(b, contact, impactAngle);
        sfx.play("hit_spark", { gain: 0.4 });
        this.intents.rivalHit(id, salvoOf(hit));
      }

      if (!b.exploding) {
        break;
      }
    }
  }

  private hitSparks(b: Beam, contact: Vec, impactAngle: number) {
    this.fx.battle.burst(
      contact.x,
      contact.y,
      Math.min(32, 12 + b.weapon.power * 12),
      b.weapon.tint,
      "impact",
      impactAngle,
    );
    this.fx.sparks(contact.x, contact.y, 9, b.weapon.tint, {
      angleMax: impactAngle / DEG + 65,
      angleMin: impactAngle / DEG - 65,
      lifeMax: 300,
      lifeMin: 150,
    });
  }

  private hitAsteroids(pass: HitPass, b: Beam) {
    const { now } = pass;
    const rocks = b.weapon.phasesRock ? NO_ASTEROIDS : this.world.asteroids;

    for (const a of rocks) {
      if (!beamHitsCircle(b, a.x, a.y, a.radius)) {
        continue;
      }

      if (b.weapon.singularity && !b.exploding) {
        this.sim.startCollapse(b, pass.owner, now);
        break;
      }

      if (b.hitIds.has(a.id)) {
        continue;
      }

      b.hitIds.add(a.id);
      const contact = contactPoint(b.tail, b.head, a, a.radius, b.exploding);
      const impactAngle = b.angle;
      pass.land?.(landingOf(b, { id: a.id, kind: "asteroid" }, contact));

      if (b.weapon.ricochet && b.bouncesLeft > 0 && !b.exploding) {
        const nx = b.head.x - a.x;
        const ny = b.head.y - a.y;
        const nl = Math.hypot(nx, ny) || 1;
        this.sim.ricochetBounce(b, nx / nl, ny / nl);
      } else {
        this.sim.onBeamHit(pass.beams, b, pass.owner, now);
      }

      if (pass.owner.local) {
        const destroyed = asteroidDestroyedBy(a.radius, b.weapon.power);

        const predicted =
          destroyed && this.predictKill(a.id, POINTS.ASTEROID_DESTROY, "asteroid", a.x, a.y, now);

        if (!predicted) {
          this.progress.addPoints(POINTS.ASTEROID_CHIP);
        }

        if (pass.sparksOk || destroyed) {
          this.hitSparks(b, contact, impactAngle);
        }

        sfx.play("hit_spark", { gain: 0.4 });
        this.intents.asteroidHit(a.id, b.weapon.power);
      }

      if (!b.exploding) {
        break;
      }
    }
  }

  private hitEnemies(pass: HitPass, b: Beam) {
    const { now } = pass;

    for (const e of this.world.enemies) {
      const charging = e.kind === "lancer" && e.chargeUntil > simNow();
      const r = charging ? LANCER_CHARGE_HIT_RADIUS : ENEMY_SPECS[e.kind].hitRadius;

      if (!beamHitsCircle(b, e.x, e.y, r)) {
        continue;
      }

      if (b.weapon.singularity && !b.exploding) {
        this.sim.startCollapse(b, pass.owner, now);
        break;
      }

      if (b.hitIds.has(e.id)) {
        continue;
      }

      b.hitIds.add(e.id);
      const contact = contactPoint(b.tail, b.head, e, r, b.exploding);
      const impactAngle = b.angle;
      pass.land?.(landingOf(b, { id: e.id, kind: "enemy" }, contact));
      this.sim.onBeamHit(pass.beams, b, pass.owner, now);

      if (pass.owner.local) {
        this.recordMasteryContact(b, e.id, now);
        const dmg = b.weapon.power * 100;
        const killed = e.hp - dmg <= 0;

        if (killed) {
          this.predictKill(e.id, enemyPoints(e), "enemy", e.x, e.y, now);
        }

        e.blinkUntil = now + 150;

        if (pass.sparksOk || killed) {
          this.hitSparks(b, contact, impactAngle);
        }

        sfx.play("hit_spark", { gain: 0.4 });
        this.intents.enemyHit(e.id, dmg);
      }

      if (!b.exploding) {
        break;
      }
    }
  }

  private hitUfo(pass: HitPass, b: Beam) {
    const { now } = pass;
    const u = this.world.ufo;

    if (!u) {
      return;
    }

    const hit = beamHitsCircle(b, u.x, u.y, UFO_RADIUS);

    if (hit && b.weapon.singularity && !b.exploding) {
      this.sim.startCollapse(b, pass.owner, now);

      return;
    }

    if (!hit || b.hitIds.has(u.id)) {
      return;
    }

    b.hitIds.add(u.id);
    const contact = contactPoint(b.tail, b.head, u, UFO_RADIUS, b.exploding);
    const impactAngle = b.angle;
    pass.land?.(landingOf(b, { kind: "ufo" }, contact));
    this.sim.onBeamHit(pass.beams, b, pass.owner, now);

    if (!pass.owner.local) {
      return;
    }

    const killed = u.hp - b.weapon.power * 100 <= 0;

    if (killed) {
      this.predictKill(u.id, POINTS.UFO_DESTROY, "ufo", u.x, u.y, now);
    }

    if (pass.sparksOk || killed) {
      this.hitSparks(b, contact, impactAngle);
    }

    sfx.play("hit_spark", { gain: 0.4 });
    this.intents.ufoHit(b.weapon.power);
  }
}
