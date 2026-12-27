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
  const advance = spring();
  const cloth = spring();
  const sweep = spring();
  const drift = spring();
  let cycle = 0;
  let facing = 0;
  let rest = 1;
  let support = 1;
  let moving = false;
  const knight = hero === 1;
  const runPeriod = [0.498, 0.515, 0.467, 0.453, 0.483, 0.476][hero] ?? 0.498;

  return (a: Fighter, dt: number, time: number, cast: number) => {
    const yaw = Math.atan2(a.fx, a.fz);
    const angle = yaw - facing;
    const turn = moving ? Math.atan2(Math.sin(angle), Math.cos(angle)) : 0;
    moving = true;
    facing = yaw;
    const magnitude = Math.hypot(a.dx, a.dz);
    const pace = a.dash > 0 ? 0 : Math.min(1, magnitude / 5.6);
    const norm = pace / Math.max(magnitude, 0.0001);
    const stride = advance((a.dz * a.fz + a.dx * a.fx) * norm, dt, 19);
    const lean = drift((a.dx * a.fz - a.dz * a.fx) * norm, dt, 19);
    const speed = Math.min(1, Math.hypot(stride, lean));

    const wind = cloth(
      stride + Math.abs(lean) * 0.39 + (a.dash > 0 ? 0.72 : 0) + cast * 0.31,
      dt,
      knight ? 8 : 11,
    );

    const swing = sweep(
      lean * 0.36 + Math.max(-0.85, Math.min(0.85, turn * 2.8)) + 0.11 * Math.sin(time * 3.6),
      dt,
      10,
    );

    const dash = a.dash > 0 ? 1 : 0;
    const breath = Math.sin(time * (knight ? 2.5 : 3.3));
    const period = 0.86 + (runPeriod - 0.86) * speed;
    const duty = 0.59 - 0.355 * speed;
    const distance = period * 5.6;

    if (pace >= 0.03 || dash) {
      rest = 0;
    } else {
      if (rest === 0) {
        support = Math.cos(2 * Math.PI * cycle) >= 0 ? 1 : -1;
      }

      rest += dt;
    }

    const recovery = rest > 0 && rest < 0.38 ? { rest, support } : undefined;
    cycle = (cycle + (dt * Math.min(1, speed * 5)) / period) % 1;
    const phase = cycle * 2 * Math.PI;
    const weight = 1 - speed;
    const high = Math.sin(phase) ** 2;
    const height = 0.97 - 0.135 * speed + 0.095 * high * speed - 0.115 * dash - 0.067 * cast;

    return {
      recovery,
      speed,
      lean,
      stride,
      wind,
      swing,
      phase,
      cycle,
      height: recovery
        ? Math.min(height, 0.926 + 0.044 * Math.min(1, Math.max(0, (rest - 0.16) / 0.2)))
        : height,
      breath,
      weight,
      dash,
      duty,
      distance,
    };
  };
};
