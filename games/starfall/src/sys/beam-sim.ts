import { Math as PhaserMath } from "phaser";
import { sfx } from "../audio/sfx.ts";
import type { FxPool } from "../render/fx-pool.ts";
import type { TraumaCamera } from "../render/trauma-camera.ts";
import type { WorldView } from "../render/world-view.ts";
import { now as simNow } from "../shared/clock.ts";
import {
  FLAK_FRAG_WEAPON,
  GLAIVE_DECEL_PX,
  GRAVITON_PULL_MS,
  MINE_MAX_LIVE,
  MINE_TRIGGER_RADIUS,
  SHIP_RADIUS,
  SINGULARITY_PULL_MS,
  exposed,
} from "../shared/constants.ts";
import type { SharedState, Vec, Weapon } from "../shared/constants.ts";
import type { Link } from "../state/link.ts";
import type { Pilot } from "../state/pilot.ts";
import { BEAM_CULL_MARGIN, newBeam } from "./beam.ts";
import type { Beam, TargetRef } from "./beam.ts";
import { DEG, dist2, inWorld, rotateToward } from "./geometry.ts";
import { isVeiled } from "./perks.ts";
import { bitePower, rockBite } from "./rock-bite.ts";
import type { Rocks } from "./rocks.ts";

/** Who fired a set of beams. */
export interface BeamOwner {
  /** The shooter's player id (null before this client has one). */
  readonly id: string | null;
  /** My own beams: the only ones that shake my camera and play sound. */
  readonly local: boolean;
  /** Rock this ship's shots drill on through, past what the weapon does, px. */
  bore: () => number;
  /** Where a returning glaive flies home to; null once the shooter is down. */
  hull: () => Vec | null;
  /** Wear the rock. Only the client that flies the shooter does: a remote
   *  player's beams are a picture here, and its cuts arrive by themselves. */
  cut: (x: number, y: number, radius: number, power: number) => void;
  /** Ask for a SINGULARITY's pull, for as long as `ms`: again the shooter's
   *  own client alone. */
  pull: (x: number, y: number, ms: number) => void;
}

/** Late-built state the simulation consults. */
export interface BeamSimHooks {
  /** My PHASE intangibility window (Shield is built after the sim). */
  phasedUntil: () => number;
}

export interface BeamSimDeps {
  world: SharedState;
  pilot: Pilot;
  link: Link;
  fx: FxPool;
  trauma: TraumaCamera;
  view: WorldView;
  rocks: Rocks;
  hooks: BeamSimHooks;
}

const MINE_ROCK_R = 40;
const BORE_STEP = 6;
const PASSED_R = 26;

const ripen = (b: Beam) => {
  const { ripens, width, ...rest } = b.weapon;

  if (ripens && b.traveled >= ripens.at) {
    b.weapon = { ...rest, power: rest.power * ripens.power, ripens: null, width: width + 1.5 };
  }
};

/**
 * Beam flight for any shooter: straight, homing, ricochet, glaive, flak,
 * mines, explosions and the SINGULARITY collapse. My beams and every remote
 * player's rebuilt beams run through these same functions; each call takes
 * the beam list it works on and `now` on that shooter's clock.
 */
export class BeamSim {
  private readonly world: SharedState;

  private readonly pilot: Pilot;

  private readonly link: Link;

  private readonly fx: FxPool;

  private readonly trauma: TraumaCamera;

  private readonly view: WorldView;

  private readonly rocks: Rocks;

  private readonly hooks: BeamSimHooks;

  constructor(deps: BeamSimDeps) {
    this.world = deps.world;
    this.pilot = deps.pilot;
    this.link = deps.link;
    this.fx = deps.fx;
    this.trauma = deps.trauma;
    this.view = deps.view;
    this.rocks = deps.rocks;
    this.hooks = deps.hooks;
  }

  /** Advance every live beam by `dt`; returns the list without the vanished
   *  (fresh FLAK fragments are appended to it and fly this same step). */
  step(beams: Beam[], owner: BeamOwner, dt: number, now: number) {
    const live = beams.filter((b) => !b.vanished && !b.spent);

    for (const b of live) {
      if (this.updateStationaryBeam(b, owner, dt, now)) {
        continue;
      }

      if (b.diesAt > 0 && now >= b.diesAt) {
        b.vanished = true;
        continue;
      }

      const gl = b.glaive;
      const { boomerang } = b.weapon;

      if (gl && boomerang) {
        this.updateGlaive(b, gl, boomerang, owner, dt);
        continue;
      }

      this.updateFlyingBeam(live, b, owner, dt, now);
    }

    return live;
  }

  private updateStationaryBeam(b: Beam, owner: BeamOwner, dt: number, now: number) {
    if (b.mine && !b.exploding) {
      if (now >= b.diesAt) {
        this.detonateMine(b, owner);
      }

      return true;
    }

    if (b.chain) {
      if (now >= b.diesAt) {
        b.vanished = true;
      }

      return true;
    }

    if (b.exploding) {
      const { explosion } = b.weapon;

      if (!explosion) {
        b.vanished = true;

        return true;
      }

      if (!b.blasted) {
        b.blasted = true;

        owner.cut(b.head.x, b.head.y, rockBite(b.weapon).radius, bitePower(b.weapon));
      }

      b.explosionRadius += explosion.growth * dt;

      if (b.explosionRadius >= explosion.range) {
        b.vanished = true;
      }

      return true;
    }

    if (b.weapon.singularity) {
      if (b.collapseUntil > 0) {
        if (now >= b.collapseUntil) {
          this.popSingularity(b, owner);
        }

        return true;
      }

      if (b.diesAt > 0 && now >= b.diesAt) {
        this.startCollapse(b, owner, now);

        return true;
      }
    }

    return false;
  }

  private updateGlaive(
    b: Beam,
    gl: NonNullable<Beam["glaive"]>,
    boomerang: NonNullable<Weapon["boomerang"]>,
    owner: BeamOwner,
    dt: number,
  ) {
    b.spin += 12 * dt;
    let step: number;

    if (gl.returning) {
      const home = owner.hull();

      if (!home) {
        b.vanished = true;

        return;
      }

      const dx = home.x - b.head.x;
      const dy = home.y - b.head.y;

      if (Math.hypot(dx, dy) < SHIP_RADIUS + 6) {
        b.vanished = true;

        return;
      }

      b.angle = Math.atan2(dy, dx);
      step = boomerang.returnSpeed * dt;
    } else {
      const remaining = Math.max(0, boomerang.outRange - gl.traveled);
      const speed = Math.max(30, b.weapon.speed * Math.min(1, remaining / GLAIVE_DECEL_PX));
      step = speed * dt;
      gl.traveled += step;

      if (gl.traveled >= boomerang.outRange - 2) {
        gl.returning = true;
        b.hitIds.clear();
      }
    }

    b.head.x += Math.cos(b.angle) * step;
    b.head.y += Math.sin(b.angle) * step;
    b.tail.x = b.head.x - Math.cos(b.angle) * b.weapon.length;
    b.tail.y = b.head.y - Math.sin(b.angle) * b.weapon.length;

    if (!gl.returning && this.boreRock(b, owner)) {
      gl.returning = true;
      b.hitIds.clear();
    }

    if (!inWorld(b.head.x, b.head.y, BEAM_CULL_MARGIN, this.world.playW, this.world.playH)) {
      b.vanished = true;
    }
  }

  private boreRock(b: Beam, owner: BeamOwner) {
    const { bore, radius } = rockBite(b.weapon);
    const reach = bore + owner.bore();
    const from = b.rockFrom;
    const dx = b.head.x - from.x;
    const dy = b.head.y - from.y;
    const far = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(far / BORE_STEP));
    const stride = far / steps;
    b.rockFrom = { ...b.head };

    for (let i = 1; i <= steps; i += 1) {
      const x = from.x + (dx * i) / steps;
      const y = from.y + (dy * i) / steps;

      if (this.rocks.terrain.solidAt(x, y)) {
        if (b.bored === 0) {
          this.rockSparks(b, x, y);
        }

        b.boreCover = radius * 0.7;

        owner.cut(x, y, radius, bitePower(b.weapon));
      } else {
        b.boreCover -= stride;
      }

      if (b.boreCover > 0) {
        b.bored += stride;
      }

      if (b.bored > reach) {
        b.head = { x, y };
        this.rockSparks(b, x, y);

        return true;
      }
    }

    return false;
  }

  private meetRock(beams: Beam[], b: Beam, owner: BeamOwner, now: number) {
    const w = b.weapon;

    if (w.phasesRock) {
      this.biteInPassing(b, owner);

      return false;
    }

    const plain = !w.explosion && !w.flak && !w.singularity && !w.ricochet;

    if ((w.through && !w.ricochet) || (plain && owner.bore() > 0)) {
      if (this.boreRock(b, owner)) {
        b.spent = true;
      }

      return b.spent;
    }

    const from = b.rockFrom;
    const { terrain } = this.rocks;
    const hit = terrain.trace(from.x, from.y, b.head.x, b.head.y);
    b.rockFrom = { ...b.head };

    if (!hit) {
      return false;
    }

    const n = terrain.normal(hit.x, hit.y) ?? { x: -Math.cos(b.angle), y: -Math.sin(b.angle) };
    b.head = hit;
    this.rockSparks(b, hit.x, hit.y);

    if (!w.explosion) {
      const bx = hit.x + Math.cos(b.angle) * 5;
      const by = hit.y + Math.sin(b.angle) * 5;
      const rough = 0.86 + Math.random() * 0.32;
      owner.cut(
        bx + (Math.random() - 0.5) * 12,
        by + (Math.random() - 0.5) * 12,
        rockBite(w).radius * rough,
        bitePower(w),
      );
    }

    if (w.singularity) {
      this.startCollapse(b, owner, now);
    } else if (w.ricochet && b.bouncesLeft > 0) {
      b.head = { x: hit.x + n.x * 3, y: hit.y + n.y * 3 };
      this.ricochetBounce(b, n.x, n.y);
      b.rockFrom = { ...b.head };
    } else if (w.flak || w.explosion) {
      b.head = { x: hit.x + n.x * 3, y: hit.y + n.y * 3 };
      this.onBeamHit(beams, b, owner, now);
    } else {
      b.spent = true;
    }

    return true;
  }

  private biteInPassing(b: Beam, owner: BeamOwner) {
    const from = b.rockFrom;
    b.rockFrom = { ...b.head };
    const hit = b.bored > 0 ? null : this.rocks.terrain.trace(from.x, from.y, b.head.x, b.head.y);

    if (!hit) {
      return;
    }

    b.bored = 1;
    this.rockSparks(b, hit.x, hit.y);

    owner.cut(hit.x, hit.y, rockBite(b.weapon).radius, bitePower(b.weapon));
  }

  private rockSparks(b: Beam, x: number, y: number) {
    this.fx.battle.burst(x, y, 12 + b.weapon.power * 12, b.weapon.tint, "impact", b.angle);
    this.fx.sparks(x, y, 3, b.weapon.tint, {
      angleMax: b.angle / DEG + 180 + 70,
      angleMin: b.angle / DEG + 180 - 70,
      lifeMax: 220,
      lifeMin: 110,
      scale: 0.45,
      speedMax: 260,
      speedMin: 90,
    });
  }

  private updateFlyingBeam(beams: Beam[], b: Beam, owner: BeamOwner, dt: number, now: number) {
    const { homing } = b.weapon;

    if (homing && b.target) {
      const pos = this.lockPos(b, b.target);

      if (pos) {
        const desired = Math.atan2(pos.y - b.head.y, pos.x - b.head.x);
        b.angle = rotateToward(b.angle, desired, homing.turnDegPerSec * DEG * dt);
      } else {
        b.target = null;
      }
    }

    const step = b.weapon.speed * dt;
    const sx = Math.cos(b.angle) * step;
    const sy = Math.sin(b.angle) * step;
    b.head.x += sx;
    b.head.y += sy;
    b.traveled += step;
    ripen(b);

    if (this.meetRock(beams, b, owner, now)) {
      return;
    }

    if (b.weapon.flak && b.traveled >= b.weapon.flak.burstDist) {
      this.burstFlak(beams, b, owner, now);

      return;
    }

    if (b.bouncesLeft > 0 && !inWorld(b.head.x, b.head.y, 0, this.world.playW, this.world.playH)) {
      this.ricochetEdgeBounce(b);
    }

    if (!inWorld(b.head.x, b.head.y, BEAM_CULL_MARGIN, this.world.playW, this.world.playH)) {
      b.vanished = true;

      return;
    }

    if (b.released) {
      if (homing) {
        b.tail.x = b.head.x - Math.cos(b.angle) * b.weapon.length;
        b.tail.y = b.head.y - Math.sin(b.angle) * b.weapon.length;
      } else {
        b.tail.x += sx;
        b.tail.y += sy;
      }
    } else if (Math.hypot(b.head.x - b.tail.x, b.head.y - b.tail.y) > b.weapon.length) {
      b.released = true;
      b.tail.x = b.head.x - Math.cos(b.angle) * b.weapon.length;
      b.tail.y = b.head.y - Math.sin(b.angle) * b.weapon.length;
    }
  }

  /** A player's position for a lock: my live hull, or a remote ship where it
   *  is drawn. Null when unknown, dead or absent. */
  playerPos(id: string) {
    if (id === this.link.myId) {
      return this.pilot.spawned && this.pilot.alive && !isVeiled(this.pilot, simNow())
        ? { x: this.pilot.shipX, y: this.pilot.shipY }
        : null;
    }

    const st = this.link.peerStates.get(id) ?? null;

    return st && st.alive && !st.veiled ? { x: st.x, y: st.y } : null;
  }

  private lockPos(b: Beam, ref: TargetRef) {
    const pos = this.resolveTarget(ref);

    if (!pos || !b.weapon.through) {
      return pos;
    }

    return dist2(pos.x, pos.y, b.head.x, b.head.y) < PASSED_R * PASSED_R ? null : pos;
  }

  private resolveTarget(ref: TargetRef) {
    switch (ref.kind) {
      case "enemy": {
        const e = this.world.enemies.find((x) => x.id === ref.id);

        return e ? { x: e.x, y: e.y } : null;
      }

      case "player": {
        return this.playerPos(ref.id);
      }

      case "ufo": {
        const u = this.world.ufo;

        return u ? { x: u.x, y: u.y } : null;
      }

      case "asteroid": {
        const a = this.world.asteroids.find((x) => x.id === ref.id);

        return a ? { x: a.x, y: a.y } : null;
      }

      default: {
        return ref satisfies never;
      }
    }
  }

  /** Armed mines trigger on enemy / player / UFO proximity (§C). */
  tickMines(beams: readonly Beam[], owner: BeamOwner, now: number) {
    for (const b of beams) {
      if (!b.mine || b.exploding || b.vanished || now < b.mine.armAt) {
        continue;
      }

      const byRock = this.rocks.terrain.nearestRock(b.head.x, b.head.y, MINE_ROCK_R) !== null;

      if (byRock || this.mineTriggered(b.head.x, b.head.y, owner)) {
        this.detonateMine(b, owner);
      }
    }
  }

  /** Over the live-mine cap the oldest detonates harmlessly at 30% scale —
   *  run before a new mine joins the list. */
  capMines(beams: readonly Beam[]) {
    const live = beams.filter((b) => b.mine !== null && !b.exploding && !b.vanished);

    if (live.length < MINE_MAX_LIVE) {
      return;
    }

    const [oldest] = live;

    if (oldest) {
      oldest.vanished = true;
      const range = oldest.weapon.explosion?.range ?? 90;
      this.fx.ring(oldest.head.x, oldest.head.y, 4, range * 0.3, 200, oldest.weapon.tint, 0.4);
    }
  }

  private mineTriggered(x: number, y: number, owner: BeamOwner) {
    const r2 = MINE_TRIGGER_RADIUS * MINE_TRIGGER_RADIUS;

    for (const e of this.world.enemies) {
      if (dist2(e.x, e.y, x, y) <= r2) {
        return true;
      }
    }

    const u = this.world.ufo;

    if (u && dist2(u.x, u.y, x, y) <= r2) {
      return true;
    }

    const { myId } = this.link;

    if (!owner.local && this.pilot.alive && this.pilot.spawned) {
      const t = simNow();

      if (
        t >= this.pilot.invulnUntil &&
        t >= this.hooks.phasedUntil() &&
        dist2(this.pilot.shipX, this.pilot.shipY, x, y) <= r2 &&
        this.rocks.terrain.shopAt(this.pilot.shipX, this.pilot.shipY) === null
      ) {
        return true;
      }
    }

    for (const [id, st] of this.link.peerStates) {
      if (id === myId || id === owner.id) {
        continue;
      }

      if (!st || !exposed(st) || this.rocks.terrain.shopAt(st.x, st.y)) {
        continue;
      }

      if (dist2(st.x, st.y, x, y) <= r2) {
        return true;
      }
    }

    return false;
  }

  private detonateMine(b: Beam, owner: BeamOwner) {
    this.fx.battle.burst(b.head.x, b.head.y, 70, b.weapon.tint, "detonation");
    b.exploding = true;
    b.explosionRadius = 0;

    if (owner.local && this.view.onScreen(b.head.x, b.head.y)) {
      sfx.play("fire_heavy", { gain: 0.8, rate: 0.85 });
      this.trauma.add(0.06);
    }
  }

  /** Beam reaction to a hit: explode, airburst, pass through, or vanish. */
  onBeamHit(beams: Beam[], b: Beam, owner: BeamOwner, now: number) {
    if (b.exploding) {
      return;
    }

    if (b.weapon.flak) {
      this.burstFlak(beams, b, owner, now);

      return;
    }

    if (b.weapon.explosion) {
      this.fx.battle.burst(
        b.head.x,
        b.head.y,
        b.weapon.explosion.range * 0.75,
        b.weapon.tint,
        "detonation",
      );
      b.exploding = true;
      b.explosionRadius = 0;

      return;
    }

    if (!b.weapon.through) {
      b.vanished = true;
    }
  }

  private burstFlak(beams: Beam[], b: Beam, owner: BeamOwner, now: number) {
    const spec = b.weapon.flak;

    if (!spec || b.vanished) {
      return;
    }

    b.vanished = true;
    const ttlMs = (spec.fragRange / FLAK_FRAG_WEAPON.speed) * 1000;

    for (let i = 0; i < spec.fragments; i += 1) {
      const ang = (Math.PI * 2 * i) / spec.fragments;
      const fb = newBeam({ x: b.head.x, y: b.head.y }, ang, FLAK_FRAG_WEAPON, now);
      fb.released = true;
      fb.diesAt = now + ttlMs;
      fb.hitIds = new Set(b.hitIds);
      beams.push(fb);
    }

    this.fx.battle.burst(
      b.head.x,
      b.head.y,
      spec.fragments > 8 ? 95 : 65,
      b.weapon.tint,
      "detonation",
    );
    this.fx.ring(b.head.x, b.head.y, 4, 36, 200, b.weapon.tint, 0.7);

    if (owner.local && this.view.onScreen(b.head.x, b.head.y)) {
      sfx.play("fire_scatter", { gain: 0.7, rate: 0.9 });
      this.trauma.add(0.04);
    }
  }

  /** SINGULARITY collapse start (flight range reached or first contact):
   *  freeze the orb. My own collapse also asks the HOST for the one shared
   *  pull, which drags its simulated enemies/asteroids so all clients see the
   *  same motion; a remote player's copy only freezes. */
  startCollapse(b: Beam, owner: BeamOwner, now: number) {
    if (b.collapseUntil > 0 || b.exploding || b.vanished) {
      return;
    }

    const pullMs = b.weapon.name === "GRAVITON WELL" ? GRAVITON_PULL_MS : SINGULARITY_PULL_MS;
    b.collapseUntil = now + pullMs;
    b.diesAt = 0;
    b.tail = { ...b.head };

    owner.pull(b.head.x, b.head.y, pullMs);

    if (owner.local && this.view.onScreen(b.head.x, b.head.y)) {
      sfx.play("fire_laser", { gain: 0.6, rate: 0.5 });
    }
  }

  private popSingularity(b: Beam, owner: BeamOwner) {
    b.collapseUntil = 0;
    b.exploding = true;
    b.explosionRadius = 0;
    b.hitIds.clear();
    this.fx.battle.burst(b.head.x, b.head.y, 125, b.weapon.tint, "detonation");
    this.fx.ring(b.head.x, b.head.y, 6, 90, 250, b.weapon.tint, 0.8);

    if (owner.local && this.view.onScreen(b.head.x, b.head.y)) {
      sfx.play("fire_heavy", { gain: 1.2, rate: 0.55 });
      this.trauma.add(0.12);
    }
  }

  private ricochetEdgeBounce(b: Beam) {
    let nx = 0;
    let ny = 0;

    if (b.head.x < 0) {
      nx = 1;
    } else if (b.head.x > this.world.playW) {
      nx = -1;
    }

    if (b.head.y < 0) {
      ny = 1;
    } else if (b.head.y > this.world.playH) {
      ny = -1;
    }

    b.head.x = PhaserMath.Clamp(b.head.x, 0, this.world.playW);
    b.head.y = PhaserMath.Clamp(b.head.y, 0, this.world.playH);
    const len = Math.hypot(nx, ny) || 1;
    this.ricochetBounce(b, nx / len, ny / len);
  }

  /** RICOCHET bounce: reflect off the surface normal, then re-aim at the
   *  nearest un-hit enemy/asteroid in range (the re-aim IS the weapon; the
   *  reflection is the fallback). The tail re-grows from the kink so the
   *  segment visibly bends. */
  ricochetBounce(b: Beam, nx: number, ny: number) {
    b.bouncesLeft -= 1;
    const dx = Math.cos(b.angle);
    const dy = Math.sin(b.angle);
    const dot = dx * nx + dy * ny;
    b.angle = Math.atan2(dy - 2 * dot * ny, dx - 2 * dot * nx);
    this.retargetRicochet(b);
    b.target = null;
    b.tail = { ...b.head };
    b.released = false;
    this.fx.battle.burst(b.head.x, b.head.y, 20, b.weapon.tint, "impact", b.angle);
    this.fx.sparks(b.head.x, b.head.y, 3, b.weapon.tint, {
      lifeMax: 180,
      lifeMin: 100,
      scale: 0.4,
    });
  }

  private retargetRicochet(b: Beam) {
    const range = b.weapon.ricochet?.retargetRange ?? 0;
    const { terrain } = this.rocks;

    if (range <= 0) {
      return;
    }

    const r2 = range * range;
    let best: Vec | null = null;
    let bestD = Infinity;

    for (const e of this.world.enemies) {
      if (b.hitIds.has(e.id)) {
        continue;
      }

      const d = dist2(e.x, e.y, b.head.x, b.head.y);

      if (d <= r2 && d < bestD && terrain.clear(b.head, e)) {
        bestD = d;
        best = { x: e.x, y: e.y };
      }
    }

    if (!best) {
      for (const a of this.world.asteroids) {
        if (b.hitIds.has(a.id)) {
          continue;
        }

        const d = dist2(a.x, a.y, b.head.x, b.head.y);

        if (d <= r2 && d < bestD && terrain.clear(b.head, a)) {
          bestD = d;
          best = { x: a.x, y: a.y };
        }
      }
    }

    if (best) {
      b.angle = Math.atan2(best.y - b.head.y, best.x - b.head.x);
    }
  }
}
