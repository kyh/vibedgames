import type Phaser from "phaser";
import { sfx } from "../audio/sfx.ts";
import type { FxPool } from "../render/fx-pool.ts";
import type { TraumaCamera } from "../render/trauma-camera.ts";
import { shipHullPoints } from "../render/vector-shapes.ts";
import {
  COMBO_WINDOW_MS,
  LEECH_FIELD_HEAL,
  LEECH_FIELD_RANGE,
  SHIELD_MOD_SPECS,
  SIPHON_HEAL_ASTEROID,
  SIPHON_HEAL_ENEMY,
  SIPHON_HEAL_PLAYER,
  comboMult,
} from "../shared/constants.ts";
import { gunsOf, ownGun, scalePickup } from "../shared/guns.ts";
import { hullLevel, shieldMax } from "../shared/upgrades.ts";
import type { Pilot } from "../state/pilot.ts";
import { dist2 } from "./geometry.ts";
import type { Shield } from "./shield.ts";

export const MEND_PER_ORE = 4;
const MEND_TINT = 0x7d_ff_a1;

/** Scene input + late-built collaborators progression feeds back into. */
export interface ProgressionHooks {
  myTint: () => number;
  /** HUD combo pill pop (Hud is built after progression). */
  popCombo: () => void;
  /** Built after progression; resolved at call time. */
  shield: () => Shield;
}

/** SIPHON heal per kill kind. */
export const SIPHON_HEAL = {
  asteroid: SIPHON_HEAL_ASTEROID,
  enemy: SIPHON_HEAL_ENEMY,
  player: SIPHON_HEAL_PLAYER,
  ufo: SIPHON_HEAL_ENEMY,
} as const;

export interface ProgressionDeps {
  pilot: Pilot;
  fx: FxPool;
  trauma: TraumaCamera;
  clock: Phaser.Time.Clock;
  hooks: ProgressionHooks;
}

/** Kill credit, combo streak and points, and the loadout the ship's upgrades add up to. */
export class Progression {
  /** Points earned this run, never falling: feeds diag.score. */
  runPoints = 0;

  /** Points this round: a scoreboard and nothing more. Deaths cost none, and
   *  its owner takes it back to 0 when a round starts. */
  roundScore = 0;

  streak = 0;

  comboExpiresAt = 0;

  comboTier = 1;

  private readonly pilot: Pilot;

  private readonly fx: FxPool;

  private readonly trauma: TraumaCamera;

  private readonly clock: Phaser.Time.Clock;

  private readonly hooks: ProgressionHooks;

  constructor(deps: ProgressionDeps) {
    this.pilot = deps.pilot;
    this.fx = deps.fx;
    this.trauma = deps.trauma;
    this.clock = deps.clock;
    this.hooks = deps.hooks;
  }

  /** Nothing earned: a run rebuilt from nothing (the playtest seed hook). */
  restart() {
    this.runPoints = 0;
    this.turnRound();
  }

  /** A new round: its score and any combo start over. */
  turnRound() {
    this.roundScore = 0;
    this.streak = 0;
    this.comboExpiresAt = 0;
    this.comboTier = 1;
  }

  /** A kill: bump the streak, award table value × multiplier, milestone FX.
   *  SIPHON hooks here, so predicted kills heal — consistent with the
   *  self-award scoring grammar. */
  registerKill(
    base: number,
    now: number,
    kind: "enemy" | "asteroid" | "ufo" | "player",
    x = this.pilot.shipX,
    y = this.pilot.shipY,
  ) {
    if (this.hooks.shield().wears("siphon") && this.pilot.alive) {
      const heal = SIPHON_HEAL[kind];
      this.hooks.shield().shieldHp = Math.min(
        this.hooks.shield().overhealMax,
        this.hooks.shield().shieldHp + heal,
      );
      this.hooks.shield().siphonPulseUntil = now + 250;
      const d = Math.hypot(x - this.pilot.shipX, y - this.pilot.shipY);
      this.fx.converge(
        this.pilot.shipX,
        this.pilot.shipY,
        4,
        Math.max(24, Math.min(300, d)),
        250,
        SHIELD_MOD_SPECS.siphon.tint,
      );
    }

    if (
      this.hooks.shield().shieldMod === "leech" &&
      this.pilot.alive &&
      kind === "enemy" &&
      dist2(x, y, this.pilot.shipX, this.pilot.shipY) <= LEECH_FIELD_RANGE * LEECH_FIELD_RANGE
    ) {
      this.hooks.shield().shieldHp = Math.min(
        shieldMax(this.pilot.skills),
        this.hooks.shield().shieldHp + LEECH_FIELD_HEAL,
      );
      this.fx.sparks(this.pilot.shipX, this.pilot.shipY, 3, SHIELD_MOD_SPECS.leech.tint, {
        lifeMax: 200,
        lifeMin: 120,
      });
    }

    this.streak += 1;
    this.comboExpiresAt = now + COMBO_WINDOW_MS;
    const mult = comboMult(this.streak);
    this.addPoints(base * mult);

    if (mult > this.comboTier && mult >= 2) {
      sfx.play("combo_up", { priority: "local", rate: 2 ** ((2 * (mult - 2)) / 12) });
      this.trauma.add(0.1);
      this.fx.ring(this.pilot.shipX, this.pilot.shipY, 6, 75, 350, 0xff_ff_ff, 0.8);
      this.fx.converge(this.pilot.shipX, this.pilot.shipY, 12, 40, 300, 0xff_ff_ff);
      this.clock.delayedCall(300, () => {
        if (this.pilot.alive) {
          this.fx.sparks(this.pilot.shipX, this.pilot.shipY, 12, 0xff_ff_ff, {
            lifeMax: 350,
            lifeMin: 200,
            speedMax: 250,
            speedMin: 100,
          });
        }
      });
      this.hooks.popCombo();
    }

    this.comboTier = mult;
  }

  /** Everything that scores comes through here: kills combo-multiplied (via
   *  registerKill), ore and asteroid chips flat. */
  addPoints(amount: number) {
    if (amount <= 0 || !this.pilot.alive) {
      return;
    }

    this.runPoints += amount;
    this.roundScore += amount;
  }

  private mendedAt = 0;

  /** Ore came aboard: PATCHWORK turns it into shield. */
  mend(count: number, now: number) {
    const shield = this.hooks.shield();

    if (this.pilot.skills.has("mend") && this.pilot.alive && shield.shieldHp < shield.max) {
      shield.shieldHp = Math.min(shield.max, shield.shieldHp + MEND_PER_ORE * count);

      if (now - this.mendedAt > 140) {
        this.mendedAt = now;
        const { shipX, shipY } = this.pilot;
        this.fx.ring(shipX, shipY, 40, 16, 240, MEND_TINT, 0.95, "important");
        this.fx.sparks(shipX, shipY, 5, MEND_TINT, { lifeMax: 320, lifeMin: 180, speedMax: 90 });
      }
    }
  }

  /** A shop just fitted something: the hull shows it, and it sounds paid for. */
  fitted(now: number, label: string) {
    this.applyBaseLoadout(now);
    sfx.play("combo_up", { priority: "local", rate: 1.5 });
    this.trauma.add(0.12);
    const tint = this.hooks.myTint();
    this.fx.hullUpgrade(
      this.pilot.shipX,
      this.pilot.shipY,
      shipHullPoints(hullLevel(this.pilot.skills)),
      this.pilot.shipAngle,
      label,
    );
    this.fx.ring(this.pilot.shipX, this.pilot.shipY, 8, 110, 450, tint, 0.75, "important");
    this.fx.converge(this.pilot.shipX, this.pilot.shipY, 16, 60, 320, 0xff_ff_ff, "important");
    this.fx.sparks(this.pilot.shipX, this.pilot.shipY, 16, tint, {
      importance: "important",
      lifeMax: 450,
      lifeMin: 250,
      speedMax: 280,
      speedMin: 120,
    });
  }

  /** Load what the guns are worth now. A held special is re-scaled from its
   *  unscaled base, so it never compounds; otherwise the ship's own gun. Called
   *  on a purchase, a respawn, a death and a special's expiry. */
  applyBaseLoadout(now: number) {
    const guns = gunsOf(this.pilot.skills);

    if (this.pilot.weaponUntil > now && this.pilot.specialBase) {
      this.pilot.weapon = scalePickup(this.pilot.specialBase, guns);
    } else {
      this.pilot.specialBase = null;
      this.pilot.weaponUntil = 0;
      this.pilot.weapon = ownGun(guns);
    }
  }
}
