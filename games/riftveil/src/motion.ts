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

export const gaits = {
  walk: { cadence: 132, lean: 0.075, contact: 0.59 },
  run: { cadence: 191, lean: 0.245, contact: 0.205 },
  retreat: { cadence: 224, lean: -0.102, contact: 0.218 },
  strafe: { cadence: 236, lean: 0.087, contact: 0.208 },
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const gaitProfile = (hero: number, speed: number, forward: number, lateral: number) => {
  const sprint = [1, 0.974, 1.032, 1.045, 1.016, 1.027][hero] ?? 1;
  const tempo = forward > 0 ? sprint : ([1, 0.962, 1.045, 1.063, 1.019, 1.035][hero] ?? 1);
  const side = (lateral * lateral) / Math.max(0.0001, speed * speed);
  const direction = forward >= 0 ? gaits.run : gaits.retreat;
  const run = Math.max(0, Math.min(1, (speed - 0.22) / 0.56));

  const cadence =
    tempo *
    mix(gaits.walk.cadence, mix(direction.cadence, gaits.strafe.cadence, side), run) *
    Math.min(1, speed * 5);

  const period = 120 / Math.max(1, cadence);
  const strideLength = period * speed * 5.6;
  const contact = mix(gaits.walk.contact, mix(direction.contact, gaits.strafe.contact, side), run);
  const duty = Math.min(contact, (0.72 - 0.27 * side) / Math.max(0.01, strideLength));
  const tilt = mix(gaits.walk.lean, mix(direction.lean, gaits.strafe.lean, side), run) * speed;

  return { period, cadence, strideLength, duty, tilt };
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
  const dodge = spring();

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

    const dash = dodge(a.dash > 0 ? 1 : 0, dt, 42);
    const breath = Math.sin(time * (knight ? 2.5 : 3.3)) * Math.max(0, 1 - speed * 6);
    const { period, cadence, strideLength, duty, tilt } = gaitProfile(hero, speed, stride, lean);
    const distance = strideLength / Math.max(0.15, speed);

    if (pace >= 0.03 || a.dash > 0) {
      rest = 0;
    } else {
      if (rest === 0) {
        support = Math.cos(2 * Math.PI * cycle) >= 0 ? 1 : -1;
      }

      rest += dt;
    }

    const recovery = rest > 0 && rest < 0.38 ? { rest, support } : undefined;
    cycle = (cycle + (dt * cadence) / 120) % 1;
    const phase = cycle * 2 * Math.PI;
    const weight = 1 - speed;
    const high = Math.sin(phase) ** 2;

    const height =
      0.97 -
      0.052 * Math.abs(lean * stride) -
      0.155 * Math.sqrt(speed) +
      0.082 * high * speed -
      0.115 * dash -
      0.067 * cast;

    return {
      recovery,
      tilt,
      period,
      speed,
      lean,
      stride,
      wind,
      swing,
      phase,
      cycle,
      height: recovery
        ? Math.min(height, 0.912 + 0.058 * Math.min(1, Math.max(0, (rest - 0.16) / 0.2)))
        : height,
      breath,
      weight,
      dash,
      duty,
      distance,
    };
  };
};
