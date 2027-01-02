import * as T from "three";
import type { Aloft } from "../arena.ts";
import { altitude } from "../arena.ts";
import { crack } from "./cracks.ts";
import { dust, dustRing } from "./dust.ts";
import { rubble } from "./rubble.ts";
import { rush, streak, swirl } from "./streaks.ts";
import type { Body, Stage } from "./types.ts";

export interface Moving extends Aloft {
  x: number;
  z: number;
  /** Metres per second. */
  dx: number;
  dz: number;
  /** Seconds of a dash left. */
  dash: number;
  doubleJumped: boolean;
  /** Seconds it is knocked off its feet. */
  reel: number;
  h: number;
}

const spot = new T.Vector3();
const way = new T.Vector3();
const back = new T.Vector3();
const from = new T.Vector3();
const to = new T.Vector3();

/** What one fighter stirs up: steps, jumps, landings, dashes, and being thrown. Every frame. */
export const createMovement = (stage: Stage, body: Body, color?: T.ColorRepresentation) => {
  const tint = new T.Color(color).lerp(new T.Color("#e9e2d2"), 0.75);

  const toes = ["Left", "Right"].map(
    (side) => body.model.getObjectByName(`mixamorig${side}ToeBase`) ?? body.model,
  );

  const feet = toes.map(() => new T.Vector3());
  let planted = -1;
  let cool = 0;
  let high = 0;
  let peak = 0;
  let dashing = false;
  let doubled = false;
  let thrown = false;
  let shed = 0;
  let fast = false;
  let known = false;

  const ground = (out: T.Vector3) => body.foot(out).setY(0.06);

  const step = (speed: number) => {
    for (const [i, toe] of toes.entries()) {
      toe.getWorldPosition(feet[i] ?? spot);
    }

    const [left = spot, right = spot] = feet;
    const down = left.y < right.y ? 0 : 1;
    const foot = down === 0 ? left : right;

    if (down === planted || foot.y > 0.13) {
      return;
    }

    planted = down;

    if (speed < 2.6 || cool > 0) {
      return;
    }

    cool = 0.12;
    from.copy(foot).setY(0.04);

    dust(stage, {
      at: from,
      count: 2,
      density: 0.3,
      life: [0.35, 0.6],
      size: [0.1, 0.2],
      speed: [0.5, 1.3],
      spread: 0.5,
      way: back,
    });

    if (!stage.low) {
      const grit = { count: 2, life: [0.4, 0.7] as const, size: [0.008, 0.018] as const };
      rubble(stage, { ...grit, at: from, speed: [1, 2.2], spread: 0.6, way: back });
    }
  };

  const land = (fall: number) => {
    ground(spot);
    const hard = thrown ? 1.5 : 1;
    const force = T.MathUtils.clamp(0.35 + fall * 0.35, 0.4, 1.1) * hard;

    dustRing(stage, {
      at: spot,
      count: 6 + 6 * force,
      density: 0.42,
      life: [0.4, 0.6 + 0.4 * force],
      radius: 0.18,
      size: [0.16 + 0.12 * force, 0.3 + 0.26 * force],
      speed: [1.2, 2 + 1.8 * force],
    });

    rubble(stage, {
      at: spot,
      count: 4 * force,
      life: [0.5, 1.1],
      radius: 0.25,
      size: [0.01, 0.028 * hard],
      speed: [1.4, 3.2],
      spread: 0.9,
    });

    if (thrown) {
      crack(stage, { at: spot, life: 2.6, radius: 1 });
      dust(stage, {
        at: spot,
        count: 5,
        density: 0.45,
        life: [0.6, 1.1],
        size: [0.4, 0.7],
        speed: [1, 3],
        spread: 0.5,
        way,
      });
      stage.shake(spot, 0.16);
    }
  };

  const leave = () => {
    ground(spot);

    dustRing(stage, {
      at: spot,
      count: 6,
      density: 0.32,
      life: [0.3, 0.55],
      radius: 0.14,
      size: [0.14, 0.28],
      speed: [0.8, 1.8],
    });
  };

  const spring = () => {
    body.foot(spot).setY(high);

    swirl(stage, {
      at: spot,
      climb: -0.25,
      count: 8,
      life: [0.2, 0.36],
      radius: 0.55,
      tall: 0.16,
      width: [0.02, 0.055],
      color,
      heat: 1.1,
    });

    to.set(0, -1, 0);
    rush(stage, { at: spot, count: 5, flare: 0.5, length: [0.5, 1.1], radius: 0.28, way: to });
    dust(stage, {
      at: spot,
      count: 3,
      density: 0.12,
      life: [0.25, 0.45],
      size: [0.15, 0.3],
      speed: [1, 2],
      spread: 0.6,
      way: to,
    });
  };

  const wake = (many: number, solid: number, spread: number, tinted: boolean) => {
    for (let i = 0; i < many; i += 1) {
      body.chest(from);
      from.x += (Math.random() - 0.5) * spread;
      from.y += (Math.random() - 0.62) * 1.5;
      from.z += (Math.random() - 0.5) * spread;
      from.y = Math.max(from.y, 0.08);
      to.copy(from).addScaledVector(way, 0.9);
      from.addScaledVector(way, -1.4 - Math.random() * 2.2);

      streak(stage, {
        from,
        share: 0.95,
        life: 0.24 + Math.random() * 0.16,
        solid: solid * (0.5 + Math.random() * 0.5),
        to,
        heat: 1.15,
        width: 0.016 + Math.random() ** 2 * 0.07,
        color: tinted && color !== undefined && Math.random() < 0.3 ? tint : undefined,
      });
    }
  };

  const kick = () => {
    ground(spot);
    back.copy(way).multiplyScalar(-1).setY(0.3).normalize();

    dust(stage, {
      at: spot,
      count: 7,
      density: 0.42,
      life: [0.4, 0.85],
      size: [0.22, 0.45],
      speed: [1.5, 4.5],
      spread: 0.4,
      way: back,
    });

    rubble(stage, {
      at: spot,
      count: 5,
      life: [0.5, 1],
      size: [0.01, 0.03],
      speed: [2, 4.5],
      spread: 0.5,
      way: back,
    });
  };

  const rise = (fighter: Moving, aloft: number, flung: boolean) => {
    if (aloft > 0.04 && high <= 0.04 && !flung) {
      leave();
    }

    if (fighter.doubleJumped && !doubled) {
      spring();
    }

    peak = Math.max(peak, aloft);
    thrown ||= flung && aloft > 0.15;

    if (aloft <= 0.02) {
      if (high > 0.02 && peak > 0.2) {
        land(peak);
      }

      peak = 0;
      thrown = false;
    }

    high = aloft;
  };

  const shedDust = (dash: boolean, aloft: number) => {
    if (thrown && Math.random() < 0.55) {
      body.chest(spot);

      dust(stage, {
        at: spot,
        count: 1,
        density: 0.3,
        life: [0.4, 0.8],
        size: [0.18, 0.4],
        speed: 0.6,
      });
    } else if (dash && aloft < 0.1 && Math.random() < 0.5) {
      dust(stage, {
        at: ground(spot),
        count: 1,
        density: 0.3,
        life: [0.35, 0.7],
        size: [0.16, 0.34],
        speed: [0.5, 1.5],
        spread: 0.5,
        way: back,
      });
    }
  };

  const drag = (dash: boolean, aloft: number, dt: number) => {
    if (dash) {
      shed += dt * 70;
    } else if (thrown) {
      shed += dt * 34;
    }

    if (shed > 1) {
      wake(Math.floor(shed), dash ? 1 : 0.7, dash ? 1.1 : 0.6, dash);
      shed %= 1;
      shedDust(dash, aloft);
    }
  };

  const run = (speed: number) => {
    if (fast && speed < 1.8) {
      dust(stage, {
        at: ground(spot),
        count: 3,
        density: 0.34,
        life: [0.35, 0.65],
        size: [0.14, 0.28],
        speed: [1, 2.2],
        spread: 0.4,
        way,
      });
    }

    fast = speed > 4.4 || (fast && speed >= 1.8);
    step(speed);
  };

  return {
    clear: () => {
      known = false;
      dashing = false;
      thrown = false;
      fast = false;
      high = 0;
      peak = 0;
    },
    update: (fighter: Moving, dt: number) => {
      const speed = Math.hypot(fighter.dx, fighter.dz);
      const aloft = altitude(fighter);
      const dash = fighter.dash > 0;
      cool = Math.max(0, cool - dt);

      if (speed > 0.5) {
        way.set(fighter.dx, 0, fighter.dz).normalize();
        back.copy(way).multiplyScalar(-0.7).setY(0.7).normalize();
      }

      if (known && fighter.h > 0) {
        if (dash && !dashing) {
          kick();
        }

        rise(fighter, aloft, fighter.reel > 0 && speed > 1.5);
        drag(dash, aloft, dt);

        if (aloft < 0.03 && !dash) {
          run(speed);
        }
      }

      known = fighter.h > 0;
      high = aloft;
      dashing = dash;
      doubled = fighter.doubleJumped;
    },
  };
};
