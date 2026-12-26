import type { Fighter } from "./sim.ts";

const spring = () => {
  let value = 0;
  let velocity = 0;

  return (target: number, dt: number, rate: number) => {
    const delta = value - target;
    const impulse = velocity + delta * rate;
    const decay = Math.exp(-rate * dt);
    value = target + (delta + impulse * dt) * decay;
    velocity = (velocity - rate * impulse * dt) * decay;

    return value;
  };
};

export const movement = (hero: number) => {
  const drive = spring();
  const cloth = spring();
  const sweep = spring();
  const drift = spring();
  let phase = 0;
  let facing = 0;
  let moving = false;
  const knight = hero === 1;
  const oracle = hero === 2;

  return (a: Fighter, dt: number, time: number, cast: number) => {
    const yaw = Math.atan2(a.fx, a.fz);
    const angle = yaw - facing;
    const turn = moving ? Math.atan2(Math.sin(angle), Math.cos(angle)) : 0;
    moving = true;
    facing = yaw;
    const speed = drive(Math.min(1, Math.hypot(a.dx, a.dz) / 5.6), dt, 24);
    const forward = (a.dz * a.fz + a.dx * a.fx) / 5.6;
    const lateral = (a.dx * a.fz - a.dz * a.fx) / 5.6;
    const lean = drift(Math.max(-1, Math.min(1, lateral)), dt, 18);
    const stride = Math.min(1, Math.max(-1, forward));
    const wind = cloth(speed + (a.dash > 0 ? 0.72 : 0) + cast * 0.31, dt, knight ? 8 : 11);

    const swing = sweep(
      lean * 0.36 + Math.max(-0.85, Math.min(0.85, turn * 2.8)) + 0.11 * Math.sin(time * 3.6),
      dt,
      10,
    );

    const dash = a.dash > 0 ? 1 : 0;
    const breath = Math.sin(time * (knight ? 2.5 : 3.3));
    phase += dt * speed * (knight ? 11.6 : 13.25);
    const cycle = Math.sin(phase);
    const weight = 1 - speed;
    const stepHeight = oracle ? 0.035 : 0.056;

    const height =
      0.983 + 0.009 * breath * weight - stepHeight * Math.abs(cycle) * speed - 0.105 * dash;

    return { speed, lean, stride, wind, swing, phase, cycle, height, breath, weight, dash };
  };
};
