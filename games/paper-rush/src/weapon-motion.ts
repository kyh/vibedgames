import { Group, MathUtils } from "three";
import { handRig } from "./blasters.ts";
import { heavyArmor } from "./paper-mesh.ts";
import { heroes } from "./roster.ts";
import type { Actor } from "./roster.ts";

const { clamp, damp, smoothstep } = MathUtils;

const windowed = (t: number, start: number, rise: number, hold: number, end: number) =>
  smoothstep(t, start, rise) - smoothstep(t, hold, end);

export const pulse = (flash: Group, firing: number, clock: number, reduced: boolean) => {
  flash.visible = firing > 0.78;

  if (flash.visible) {
    flash.rotation.z = reduced ? 0 : clock * 31;
    flash.scale.setScalar(reduced ? 0.23 : 0.34 + (firing - 0.78) * 2.6);
  }
};

const service = (
  parts: ReturnType<typeof handRig>,
  t: number,
  cast: number,
  pump: number,
  lift: number,
  ammo: number,
  clock: number,
) => {
  const { cell, support, cellX, strip, seal, slide } = parts;
  const grasp = windowed(t, 0.06, 0.23, 0.71, 0.91);
  const pull = windowed(t, 0.24, 0.46, 0.49, 0.664);
  const lock = windowed(t, 0.63, 0.69, 0.69, 0.76);
  const liftX = -pull * 205 + lock * 16;
  const liftY = -pull * 330;
  const liftZ = pull * 85;
  cell.position.set(cellX - 9 + liftX, liftY, -127 + liftZ);
  cell.rotation.z = pull * 0.29;
  strip.scale.z = Math.max(0.01, t >= 0.66 && t < 1 ? 1 : ammo);
  strip.visible = pull < 0.06;
  slide.position.set(0, lift, pump);
  support.position.set(
    -grasp * 74 + liftX - cast * 318,
    grasp * 45 + liftY + cast * 397,
    grasp * 187 + liftZ + pump * 0.66 - cast * 128,
  );
  support.rotation.set(0, -cast * 0.17, -cast * 0.43 + grasp * 0.12);
  seal.visible = cast > 0.25;
  seal.position.set(-102 - cast * 295, 5 + cast * 463, -310 - cast * 128);
  seal.rotation.z = clock * 6;
  seal.scale.setScalar(cast);
};

const ejector = (parts: ReturnType<typeof handRig>) => {
  const { slip, cellX } = parts;
  let elapsed = 1;
  let serial = 0;

  return (dt: number, shot: boolean, reduced: boolean) => {
    elapsed += dt;

    if (shot && elapsed > 0.135) {
      elapsed = 0;
      serial += 1;
    }

    slip.visible = !reduced && elapsed < 0.36;

    if (!slip.visible) {
      return;
    }

    const f = elapsed;
    const v = 1 + Math.sin(serial * 12.4) * 0.16;
    slip.position.set(cellX - 1460 * f, 31 + f * (995 * v - f * 4830), -118 + f * 808);
    slip.rotation.set(f * 21, f * 26, serial + f * 14);
  };
};

const settle = (age: number) => Math.exp(-age * 15) * Math.cos(age * 25);

const movement = () => {
  let yaw = 0;
  let pitch = 0;
  let turn = 0;
  let nod = 0;
  let side = 0;
  let vertical = 0;
  let landing = 1;
  let airborne = false;
  let ready = false;

  return (dt: number, air: boolean, state?: Actor) => {
    if (state) {
      const delta = state.yaw - yaw;
      const twist = Math.atan2(Math.sin(delta), Math.cos(delta));
      turn = damp(turn, ready ? clamp(twist / Math.max(dt, 0.001), -6, 6) : 0, 14, dt);
      nod = damp(
        nod,
        ready ? clamp((state.pitch - pitch) / Math.max(dt, 0.001), -4, 4) : 0,
        15,
        dt,
      );
      ({ yaw, pitch } = state);
      side = damp(
        side,
        clamp((state.vx * Math.cos(yaw) - state.vz * Math.sin(yaw)) / 8, -1, 1),
        12,
        dt,
      );
      vertical = damp(vertical, clamp(state.vy / 8, -1, 1), 18, dt);
      ready = true;
    }

    landing = airborne && !air ? 0 : landing + dt;
    airborne = air;

    return { land: settle(landing), nod, side, turn, vertical };
  };
};

export const createWeapon = (hero: number) => {
  const root = new Group();
  const parts = handRig(hero);
  const { rig, flash } = parts;
  const eject = ejector(parts);
  let sway = movement();
  rig.scale.setScalar(0.001);
  root.add(rig);
  const heavy = heavyArmor(hero);
  const kick = [0.046, 0.112, 0.068, 0.035, 0.089, 0.045, 0.101, 0.037, 0.1, 0.064][hero] ?? 0.046;
  let clock = 0;
  let phase = 0;
  let run = 0;
  let drawAge = 1;
  let shotAge = 1;
  let previousFire = 0;
  let jump = 0;
  let punches = 0;

  const draw = () => {
    run = 0;
    phase = 0;
    jump = 0;
    previousFire = 0;
    drawAge = 0;
    eject(1, false, true);
    shotAge = 1;
    sway = movement();
  };

  const update = (
    dt: number,
    speed: number,
    airborne: boolean,
    firing: number,
    reload: number,
    casting: number,
    state?: Actor,
    reduced = false,
  ) => {
    const shot = firing === 1 || firing > previousFire;
    previousFire = firing;

    if (shot) {
      punches += 1;
      drawAge = Math.max(drawAge, 0.43);
    }

    shotAge = shot ? 0 : shotAge + dt;
    clock += dt;
    drawAge += dt;
    const motion = reduced ? 0.18 : 1;
    const { turn, nod, side, vertical, land } = sway(dt, airborne, state);
    const t = 1 - reload;
    const grip = windowed(t, 0, 0.23, 0.74, 1) * (reduced ? 0.48 : 1);
    const lock = windowed(t, 0.62, 0.68, 0.69, 0.76);
    const rack = windowed(t, 0.7, 0.796, 0.806, 0.85);
    const cast = windowed(1 - casting, 0, 0.31, 0.45, 1) * (1 - grip) * (reduced ? 0.45 : 1);

    const holster =
      1 - smoothstep(drawAge, 0.015, 0.315) - 0.063 * windowed(drawAge, 0.21, 0.31, 0.32, 0.43);

    const recoil = kick * settle(shotAge) * (reduced ? 0.4 : 1);
    const pump = windowed(shotAge, 0.092, 0.204, 0.219, 0.31);
    const cycling = hero === 1 || hero === 8 || hero === 6;
    const slideZ = kick * 440 * firing * firing + 56 * rack + (cycling ? 50 * pump : 0);
    const ammo = state ? state.ammo / heroes[state.hero].ammo : 1;
    service(parts, t, cast, slideZ, lock * 6, ammo, clock);
    eject(dt, shot, reduced);
    pulse(flash, firing, clock, reduced);
    phase += dt * speed * 1.88;
    run = damp(run, Math.min(1, speed / 7.5), 13, dt);
    jump = damp(jump, airborne ? 1 : 0, 13, dt);
    const stride = run * (1 - jump) * motion;
    const bob = Math.sin(phase) * stride;
    const dip = Math.cos(phase * 2) * stride;
    const breath = Math.sin(clock * 2.7);
    parts.charm.rotation.set(
      Math.sin(phase * 2 - 0.7) * stride * 0.26 +
        breath * 0.086 +
        recoil * 5 -
        motion * vertical * 0.21,
      Math.sin(clock * 2.3) * 0.19 + turn * 0.052 * motion,
      -0.17 + bob * 0.24 - turn * 0.08 * motion + grip * 0.63 - land * 0.37 * motion,
    );

    const x =
      0.249 + bob * 0.014 - grip * 0.074 + cast * 0.083 + (turn * 0.004 - side * 0.014) * motion;

    const y =
      (heavy ? -0.258 : -0.227) +
      breath * 0.0027 +
      dip * 0.009 -
      grip * 0.047 +
      lock * 0.021 -
      cast * 0.124 -
      (holster * 0.33 + jump * 0.015 + land * 0.043 + vertical * 0.026 + nod * 0.004) * motion;

    const z = (heavy ? -0.459 : -0.426) + recoil * 0.59 - grip * 0.048 + cast * 0.023;
    rig.position.set(x, y, z);
    rig.rotation.set(
      0.045 +
        recoil +
        grip * 0.148 -
        rack * 0.06 -
        cast * 0.16 -
        (holster * 0.48 + nod * 0.007 + land * 0.09) * motion,
      0.165 + grip * 0.49 + cast * 0.15 + (breath * 0.006 - turn * 0.007) * motion,
      0.028 +
        bob * 0.042 -
        grip * 0.92 +
        cast * 0.54 +
        (holster * 0.94 - side * 0.1 + turn * 0.013 - vertical * 0.08) * motion +
        Math.sin(punches * 2.3) * recoil * 0.59,
    );
  };

  update(0, 0, false, 0, 0, 0);

  return { draw, root, seal: parts.seal, update };
};
