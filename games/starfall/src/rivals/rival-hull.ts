import type { Salvo } from "../net/intents.ts";
import {
  BULWARK_CONE_DEG,
  PHASE_COOLDOWN_MS,
  PHASE_DURATION_MS,
  PHASE_TRIGGER_HIT,
  PLATE_FRONT_MULT,
  PVP_EXPLOSION_IFRAME_MS,
  PVP_HIT_IFRAME_MS,
  PVP_MAX_SINGLE_HIT,
  PVP_VOLLEY_MS,
  RAM_ARM_SPEED,
  REFLECT_BOUNCE_COST,
  REFLECT_MIN_SHIELD,
  REFLECT_REST_MS,
  SHIELD_REGEN_DELAY_MS,
  SHIELD_REGEN_FULL_MS,
  SIPHON_OVERHEAL_DECAY_PER_S,
  SIPHON_OVERHEAL_MAX,
  SHIELD_MAX,
} from "../shared/constants.ts";
import type { ShieldModNetState, Vec } from "../shared/constants.ts";
import { regenWait, shieldMax, shieldRegen } from "../shared/upgrades.ts";
import type { Pilot } from "../state/pilot.ts";
import { DEG, wrapAngle } from "../sys/geometry.ts";
import { gasps } from "../sys/perks.ts";

/** What a hit came to. */
export type HitResult = "missed" | "drained" | "dead";

const MISSED: HitResult = "missed";

/** A rival's shield, under the same rules as a player's (sys/shield.ts),
 *  without the picture and sound of being the one inside it. */
export class RivalHull {
  hp = SHIELD_MAX;

  phasedUntil = 0;

  /** When it was last hit. */
  hurtAt = -Infinity;

  private phaseReadyAt = 0;

  private gaspedAt = -Infinity;

  private reflectReadyAt = 0;

  private readonly spared = new Map<string, number>();

  private readonly openVolleys = new Map<string, { left: number; until: number }>();

  private readonly pilot: Pilot;

  constructor(pilot: Pilot) {
    this.pilot = pilot;
  }

  get max() {
    return shieldMax(this.pilot.skills);
  }

  get frac() {
    return this.hp / this.max;
  }

  restore() {
    this.hp = this.max;
    this.phasedUntil = 0;
    this.hurtAt = -Infinity;
    this.spared.clear();
    this.openVolleys.clear();
  }

  tick(now: number, dt: number) {
    const { skills } = this.pilot;

    if (this.hp > this.max) {
      this.hp = Math.max(this.max, this.hp - SIPHON_OVERHEAL_DECAY_PER_S * dt);
    } else if (now - this.hurtAt >= SHIELD_REGEN_DELAY_MS * regenWait(skills)) {
      const rate = (this.max / (SHIELD_REGEN_FULL_MS / 1000)) * shieldRegen(skills);
      this.hp = Math.min(this.max, this.hp + rate * dt);
    }
  }

  heal(by: number, past = false) {
    const top = past ? this.max + SIPHON_OVERHEAL_MAX - SHIELD_MAX : this.max;
    this.hp = Math.max(this.hp, Math.min(top, this.hp + by));
  }

  /** `from` cannot hurt this ship again for a moment. False while it still may not. */
  spare(from: string, ms: number, now: number) {
    if (now < (this.spared.get(from) ?? 0)) {
      return false;
    }

    this.spared.set(from, now + ms);

    return true;
  }

  untouchable(now: number) {
    return now < this.phasedUntil || now < this.pilot.invulnUntil;
  }

  private reflects(now: number) {
    return (
      this.pilot.skills.has("reflect") && this.hp > REFLECT_MIN_SHIELD && now >= this.reflectReadyAt
    );
  }

  /** A shot arrives: a REFLECTOR that is ready throws it back, for a scratch. */
  bounce(drain: number, now: number) {
    if (!this.reflects(now)) {
      return { drain, thrown: false };
    }

    this.reflectReadyAt = now + REFLECT_REST_MS;

    return { drain: REFLECT_BOUNCE_COST, thrown: true };
  }

  /** What a ship's shots take this frame. Null while it still leaves this one
   *  alone after the last. */
  salvo(from: string, hit: Salvo, now: number) {
    const wait = hit.heavy ? PVP_EXPLOSION_IFRAME_MS : PVP_HIT_IFRAME_MS;

    const open = this.openVolleys.get(from);
    const sameVolley = !hit.heavy && open !== undefined && open.left > 0 && now < open.until;

    if (this.untouchable(now) || (!sameVolley && !this.spare(from, wait, now))) {
      return null;
    }

    const got = hit.shot > 0 ? this.bounce(hit.shot, now) : { drain: 0, thrown: false };
    const allowed = sameVolley ? open.left : PVP_MAX_SINGLE_HIT;
    const drain = Math.min(allowed, got.drain + hit.blast);

    this.openVolleys.set(from, {
      left: allowed - drain,
      until: sameVolley ? open.until : now + (hit.heavy ? 0 : PVP_VOLLEY_MS),
    });

    return { drain, thrown: got.thrown };
  }

  /** Take a hit from `at`. */
  drain(amount: number, at: Vec, now: number) {
    const { pilot } = this;

    if (!pilot.alive || this.untouchable(now)) {
      return MISSED;
    }

    this.hurtAt = now;
    pilot.foughtAt = now;

    if (
      pilot.skills.has("slip") &&
      now >= this.phaseReadyAt &&
      (amount >= PHASE_TRIGGER_HIT || amount >= this.hp)
    ) {
      this.phasedUntil = now + PHASE_DURATION_MS;
      this.phaseReadyAt = now + PHASE_COOLDOWN_MS;

      return MISSED;
    }

    const side = wrapAngle(Math.atan2(at.y - pilot.shipY, at.x - pilot.shipX) - pilot.shipAngle);
    const plated = pilot.skills.has("front") && Math.abs(side) <= (BULWARK_CONE_DEG / 2) * DEG;
    this.hp -= plated ? amount * PLATE_FRONT_MULT : amount;

    if (gasps(pilot, this.hp, this.gaspedAt, now)) {
      this.gaspedAt = now;
    }

    return (this.hp <= 0 ? "dead" : "drained") satisfies HitResult;
  }

  /** Fast enough to ram, with the hull for it. */
  rams() {
    const { shipVX, shipVY, skills } = this.pilot;

    return skills.has("ram") && Math.hypot(shipVX, shipVY) > RAM_ARM_SPEED;
  }

  /** The skill that shows on its shield, as players' do. */
  netMod(now: number) {
    const { skills } = this.pilot;
    const phased = now < this.phasedUntil;

    const worn = [
      { active: this.reflects(now), kind: "reflect", on: skills.has("reflect") },
      { active: this.rams(), kind: "ram", on: skills.has("ram") },
      { active: now >= this.phaseReadyAt, kind: "phase", on: skills.has("slip") },
      { active: true, kind: "siphon", on: skills.has("drain") },
      { active: true, kind: "bulwark", on: skills.has("front") },
    ] as const;

    const first = worn.find((m) => m.on);

    return first
      ? ({ active: first.active, kind: first.kind, phased } satisfies ShieldModNetState)
      : null;
  }
}
