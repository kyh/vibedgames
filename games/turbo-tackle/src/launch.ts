import { BALL_GRAVITY } from "./sport.ts";
import type { Ball, Car } from "./sim.ts";

const REACH = 380;
const CORE = 60;
const THROW = 195;
const LOFT = 235;
const SKID = 300;
const REBOUND = 0.36;
const GRAVITY = BALL_GRAVITY.soccer;

export const launch = (car: Car, ball: Ball, chance: number) => {
  car.boosting = false;
  car.dash = 0;
  car.canDash = false;
  const dx = car.x - ball.x;
  const dy = car.y - ball.y;
  const near = Math.min(1, Math.max(0, (REACH - Math.hypot(dx, dy)) / (REACH - CORE)));

  if (!near) {
    return;
  }

  car.blown = near;
  car.heading = Math.atan2(dy, dx);
  const push = THROW * near * (1.15 - chance * 0.25);
  car.vx = car.vx * 0.25 + Math.cos(car.heading) * push;
  car.vy = car.vy * 0.25 + Math.sin(car.heading) * push;
  car.vz = LOFT * Math.sqrt(near) * (0.8 + chance * 0.22);
  const flight = (car.vz + Math.sqrt(car.vz ** 2 + 2 * GRAVITY * car.z)) / GRAVITY;
  const turns = Math.round(near * 1.6 + chance - 0.3);
  car.roll = 0;
  car.spin = (turns * 2 * Math.PI) / flight;
  car.twist = (Math.sin(car.heading - car.angle) < 0 ? -1 : 1) * 3.4 * near;
};

export const tumble = (car: Car, dt: number) => {
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.angle += car.twist * dt;

  if (car.z > 0 || car.vz > 0) {
    car.vz -= GRAVITY * dt;
    car.z += car.vz * dt;
    car.roll += car.spin * dt;

    if (car.z > 0) {
      return 0;
    }

    const impact = -car.vz;
    car.z = 0;
    car.vz = impact > 70 ? impact * REBOUND : 0;
    car.vx *= 0.8;
    car.vy *= 0.8;
    car.roll = 0;
    car.spin = 0;

    return impact;
  }

  const speed = Math.hypot(car.vx, car.vy);
  const grip = Math.max(0, 1 - (SKID * dt) / Math.max(1, speed));
  car.vx *= grip;
  car.vy *= grip;
  car.twist *= Math.exp(-3 * dt);

  return 0;
};
