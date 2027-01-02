import * as T from "three";
import { jumpTime } from "./arena.ts";
import type { heroes } from "./heroes.ts";
import type { Fighter } from "./sim.ts";

type Hero = (typeof heroes)[number]["name"];

const strides = {
  Cael: [1.86, 3.49, 2.37],
  Varr: [1.92, 3.55, 2.38],
  Iria: [1.89, 3.43, 2.22],
  Sola: [1.65, 2.78, 1.87],
  Ren: [1.76, 3.36, 2.09],
  Nyx: [1.55, 3.32, 1.96],
} satisfies Record<Hero, [walk: number, run: number, retreat: number]>;

const { clamp, damp, lerp, smoothstep } = T.MathUtils;
const paceOf = (speed: number) => Math.min(1, speed / 5.6);
const running = (pace: number) => smoothstep(pace, 0.28, 0.65);

/** Shared phase for both halves of each stride, calibrated to each rig's planted toe travel. */
export const locomotion = (name: Hero, idle: number) => {
  const [walk, run, retreat] = strides[name];

  const stride = (pace: number, back: number) =>
    lerp(lerp(walk, run, running(pace)), retreat, back);

  let phase = 0.25;
  let facing: number | undefined;
  let gait = 0;
  let braking = false;
  let brake = 0;
  let reverse = false;
  let jumpPhase = 0;
  let secondLift = 0;
  let speed = 0;
  let back = 0;
  let turn = 0;
  let landing = 1;
  let standing = false;
  let stopped = 0;
  let carryX = 0;
  let carryZ = 0;
  let drive = 0;
  let bank = 0;
  let dashTime = 0;
  let sinceDash = 1;
  let dashX = 0;
  let dashZ = 0;
  let lead = 1;

  const dodgePose = (a: Fighter, dt: number, velocity: number) => {
    if (a.dash > 0) {
      if (sinceDash > 0) {
        dashTime = 0;
        lead = Math.round((phase - 0.18) * 2) === 1 ? -1 : 1;
      }

      dashTime += dt;
      sinceDash = 0;
      dashX = velocity ? a.dx / velocity : a.fx;
      dashZ = velocity ? a.dz / velocity : a.fz;
    } else {
      sinceDash = Math.min(1, sinceDash + dt);
    }

    const load = smoothstep(dashTime, 0, 0.085);
    const plant = smoothstep(sinceDash - a.dash, -0.04, 0.058);
    const release = smoothstep(sinceDash, 0.05, 0.24);

    return {
      x: dashX,
      z: dashZ,
      lead,
      plant,
      hold: 1 - smoothstep(sinceDash, 0.012, 0.095),
      lean: smoothstep(dashTime, 0, 0.071) * (1 - smoothstep(sinceDash, 0.014, 0.168)),
      stretch: smoothstep(dashTime, 0.011, 0.108) * (1 - smoothstep(sinceDash, 0.042, 0.215)),
      load: load * (1 - release),
    };
  };

  const movementWeight = (pace: number, dt: number, dash: boolean, first: boolean) => {
    if (speed - pace > 0.15 && speed > 0.59) {
      braking = true;
    } else if (!gait || gait === 1 || pace >= speed - 0.005) {
      braking = false;
    }

    const target = smoothstep(pace, 0.025, braking ? 0.69 : 0.25);
    const change = dash ? dt / 0.083 : dt / 0.122;
    gait = first ? target : clamp(target, gait - dt / (braking ? 0.235 : 0.18), gait + change);

    if (braking) {
      brake = 1 - gait;
    } else {
      brake = brake > 0.5 ? Math.min(1, brake + dt / 0.12) : Math.max(0, brake - dt / 0.12);
    }

    if (!gait || brake === 1) {
      brake = 0;
    }

    return smoothstep(gait, 0, 1);
  };

  const advanceFeet = (
    a: Fighter,
    dt: number,
    moving: number,
    velocity: number,
    distance: number,
  ) => {
    if (a.dash > 0) {
      const split = 0.18 + Math.round((phase - 0.18) * 2) / 2;
      phase = T.MathUtils.euclideanModulo(
        phase + clamp(damp(phase, split, 29, dt) - phase, -2.4 * dt, 2.4 * dt),
        1,
      );
    } else if (!moving && !a.air) {
      phase = 0.25;
    } else if (a.air > 0.16 && a.air < 0.37) {
      const leftContact = 0.345;
      phase = T.MathUtils.euclideanModulo(
        leftContact - (a.air * velocity) / stride(speed, back),
        1,
      );
    } else if (dt > 0) {
      phase = (phase + distance / stride(speed, back)) % 1;
    }

    if (a.doubleJumped && a.air > -landing) {
      secondLift = jumpPhase;
    }

    if (landing < 0 && a.air <= 0) {
      standing = moving < 0.25;
    }

    landing = a.air > 0 ? -a.air : Math.max(0, landing + dt);
    const rise = jumpTime - a.air;
    const launch = a.doubleJumped ? 1 : smoothstep(rise, 0, 0.14);

    const pushOff = a.doubleJumped
      ? 0
      : moving * smoothstep(rise, -0.016, 0.028) * (1 - smoothstep(rise, 0.04, 0.145));

    const compress =
      moving * smoothstep(landing, -0.013, 0.055) * (1 - smoothstep(landing, 0.078, 0.365));

    const absorb = lerp(smoothstep(landing, 0.04, 0.26), smoothstep(landing, -0.16, 0.024), moving);

    const air = launch * (1 - absorb);
    jumpPhase =
      a.air > 0
        ? 0.61 - ((a.doubleJumped ? 0.24 : 0.32) * a.air) / jumpTime
        : 0.61 + 0.19 * Math.min(1, landing / 0.24);

    if (a.doubleJumped && secondLift) {
      jumpPhase = lerp(secondLift, jumpPhase, smoothstep(rise, 0, 0.16));
    }

    return { air, pushOff, compress };
  };

  return {
    cycle: (velocity: number, backward = false) =>
      velocity ? stride(paceOf(velocity), Number(backward)) / velocity : idle,
    sample(a: Fighter, dt: number, travel: number | undefined) {
      const aim = Math.atan2(a.fx, a.fz);
      const first = facing === undefined;
      const delta = aim - (facing ?? aim);
      const arc = Math.atan2(Math.sin(delta), Math.cos(delta));
      const swivel = clamp(damp(0, arc, 32, dt), -18 * dt, 18 * dt);
      facing = aim - arc + swivel;
      const velocity = Math.hypot(a.dx, a.dz);
      const distance = Math.min(travel ?? velocity * dt, velocity * (dt + 1 / 60));
      const side = a.dx * a.fz - a.dz * a.fx;
      const forward = a.dx * a.fx + a.dz * a.fz;
      const dash = a.dash > 0;
      const dodge = dodgePose(a, dt, velocity);
      stopped = distance > 0 || dash ? 0 : stopped + dt;
      const pace = Math.max(dodge.hold, paceOf(velocity) * (1 - smoothstep(stopped, 0.06, 0.13)));
      const moving = movementWeight(pace, dt, dash, first);
      speed = first ? pace : damp(speed, pace, dash ? 38 : 16, dt);

      if (Math.abs(forward) > 0.24 * velocity || !moving) {
        reverse = forward < 0;
      }

      const release = dash ? 1 : 1 - dodge.hold;
      back = damp(back, Number(reverse), dash ? 32 : 16 * release, dt);
      const yaw = Math.atan2(side, Math.abs(forward)) * (1 - 2 * back);
      const steer = lerp(turn, yaw * smoothstep(pace, 0, 0.26), release);
      const limit = (dash ? 22 : 14) * dt;
      turn += clamp(damp(turn, steer, dash ? 32 : 20, dt) - turn, -limit, limit);

      const { air, pushOff, compress } = advanceFeet(
        a,
        dt,
        moving,
        velocity,
        distance * (1 - dodge.hold),
      );

      const runX = (pace * a.dx) / Math.max(0.1, velocity);
      const runZ = (pace * a.dz) / Math.max(0.1, velocity);
      carryX = damp(carryX, runX, 7, dt);
      carryZ = damp(carryZ, runZ, 7, dt);
      const forceX = (runX - carryX) * (dash ? 0 : 0.36);
      const forceZ = (runZ - carryZ) * (dash ? 0 : 0.36);
      drive = damp(drive, forceX * a.fx + forceZ * a.fz, 23, dt);
      bank = damp(bank, forceX * a.fz - forceZ * a.fx, 23, dt);

      const ground = 1 - air;
      dodge.load *= ground;
      const ahead = moving * (1 - back) * ground;
      const jog = running(speed);

      const brace =
        smoothstep(landing, 0, 0.088) * (1 - smoothstep(landing, 0.102, 0.251)) -
        0.18 * smoothstep(landing, 0.175, 0.263) * (1 - smoothstep(landing, 0.263, 0.38));

      const arrest = 0.64 * Math.sin(Math.PI * brake) * ground;
      const balance = lerp(brace, 1, arrest) * (1 - dodge.load);
      const fx = Math.sin(facing);
      const fz = Math.cos(facing);

      return {
        air,
        dodge,
        balance,
        landing: standing || landing < 0 ? landing : 1,
        surge: balance * (carryX * fx + carryZ * fz),
        sway: balance * (carryX * fz - carryZ * fx),
        compress: lerp(compress, 0.47, dodge.load),
        recoveryStep:
          ahead * smoothstep(landing, 0.04, 0.154) * (1 - smoothstep(landing, 0.205, 0.324)),
        brake: brake * (1 - dodge.load),
        pushOff,
        facing,
        drive,
        bank,
        swing: Math.sin(phase * 2 * Math.PI) * speed * ground,
        liftOff: air * smoothstep(jumpPhase, 0.25, 0.43) * (1 - smoothstep(jumpPhase, 0.49, 0.64)),
        moving,
        speed,
        turn,
        planted: (1 - moving) * ground,
        weights: [
          (1 - moving) * ground,
          ahead * jog,
          moving * back * ground,
          air,
          ahead * (1 - jog),
        ],
        phases: [0, phase, (phase + 0.11) % 1, jumpPhase, phase],
      };
    },
  };
};
