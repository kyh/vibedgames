import type { Ball, Car } from "./sim.ts";

export type Sport = "soccer" | "basketball" | "volleyball";

export const HOOP = {
  boardBottom: 38,
  boardInset: 15,
  boardTop: 78,
  boardWidth: 80,
  height: 42,
  inset: 42,
  radius: 24,
  tube: 2,
} as const;

export const WIDTH = 800;
export const HEIGHT = 480;
export const CORNER = 60;
export const NET_X = WIDTH / 2;
export const MID_Y = HEIGHT / 2;
export const GOAL_HALF = 64;
export const NET_HEIGHT = 30;
export const VOLLEY_TARGET = 7;
export const BALL_RADIUS = 10;
const BALL_DRAG = 0.15;
export const BALL_GRAVITY = { basketball: 300, soccer: 395, volleyball: 205 };

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi));
const carry = (time: number) => -Math.expm1(-BALL_DRAG * time) / BALL_DRAG;
const side = (car: Car) => (car.team === 0 ? 1 : -1);
const hoopX = (dir: number) => NET_X + dir * (NET_X - HOOP.inset);
const hoopPlane = HOOP.height - BALL_RADIUS;

export const flyBall = (b: Ball, sport: Sport, dt: number) => {
  const drag = Math.exp(-dt * (b.z > 0 ? BALL_DRAG : 0.63));
  b.vx *= drag;
  b.vy *= drag;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.vz -= BALL_GRAVITY[sport] * dt;
  b.z += b.vz * dt;
};

export const jumpShot = (car: Car, ball: Ball) => {
  const dx = hoopX(side(car)) - ball.x;
  const dy = MID_Y - ball.y;
  const range = Math.max(1, Math.hypot(dx, dy));
  const speed = Math.max(1, Math.hypot(ball.vx, ball.vy));
  const alignment = (ball.vx * dx + ball.vy * dy) / (range * speed);
  const onTarget = clamp((alignment - 0.76) * 5, 0, 1);
  const power = clamp((speed - 44) / 68, 0, 1);
  const assist = onTarget * power;
  const loft = clamp(1 + range / 520 - speed / 1500, 0.92, 1.72);
  const launch = Math.min(speed * 2, range / carry(loft));
  const pace = Math.min(290, speed * (1 - assist) + launch * assist);
  const aim = 0.91 * assist;
  ball.vx = pace * (((1 - aim) * ball.vx) / speed + (aim * dx) / range);
  ball.vy = pace * (((1 - aim) * ball.vy) / speed + (aim * dy) / range);
  const arc = (hoopPlane - ball.z) / loft + (BALL_GRAVITY.basketball * loft) / 2;
  const pop = Math.min(170, speed * 0.9 + Math.max(0, car.vz) * 0.5);
  ball.vz = Math.max(ball.vz, pop * (1 - assist) + arc * assist);
};

export const basket = (ball: Ball, fromZ: number) => {
  if (fromZ <= hoopPlane || ball.z > hoopPlane || ball.vz >= 0) {
    return null;
  }

  const team = ball.x > NET_X ? 0 : 1;
  const passed = (ball.z - hoopPlane) / ball.vz;
  const x = ball.x - ball.vx * passed;
  const y = ball.y - ball.vy * passed;
  const dx = x - hoopX(team === 0 ? 1 : -1);
  const clearance = HOOP.radius - HOOP.tube - BALL_RADIUS;

  if (Math.hypot(dx, y - MID_Y) > clearance) {
    return null;
  }

  ball.x = x;
  ball.y = y;
  ball.z = hoopPlane;

  return team;
};

const repel = (
  b: Ball,
  dx: number,
  dy: number,
  dz: number,
  separation: number,
  elasticity: number,
) => {
  const distance = Math.hypot(dx, dy, dz);

  if (distance >= separation || !distance) {
    return 0;
  }

  const depth = (separation - distance) / distance;
  b.x += dx * depth;
  b.y += dy * depth;
  b.z += dz * depth;
  const closing = Math.max(0, -(b.vx * dx + b.vy * dy + b.vz * dz) / distance);
  const impulse = (closing * (1 + elasticity)) / distance;
  b.vx += dx * impulse;
  b.vy += dy * impulse;
  b.vz += dz * impulse;

  return closing;
};

export const hoopContact = (b: Ball) => {
  const dir = b.x > NET_X ? 1 : -1;
  const edge = dir * (NET_X - b.x) + NET_X;

  if (edge > HOOP.inset + HOOP.radius + HOOP.tube + BALL_RADIUS) {
    return 0;
  }

  const height = b.z + BALL_RADIUS;
  const dy = b.y - MID_Y;
  const boardY = dy - clamp(dy, -HOOP.boardWidth / 2, HOOP.boardWidth / 2);
  const boardZ = height - clamp(height, HOOP.boardBottom, HOOP.boardTop);

  const board = repel(
    b,
    -dir * Math.max(0, edge - HOOP.boardInset),
    boardY,
    boardZ,
    BALL_RADIUS,
    0.75,
  );

  const dx = b.x - hoopX(dir);
  const rimY = b.y - MID_Y;
  const radial = Math.hypot(dx, rimY);

  if (!radial) {
    return board;
  }

  const gap = (radial - HOOP.radius) / radial;
  const rim = repel(b, dx * gap, rimY * gap, b.z - hoopPlane, BALL_RADIUS + HOOP.tube, 0.58);

  return Math.max(board, rim);
};

export const netContact = (ball: Ball) =>
  repel(ball, ball.x - NET_X, 0, Math.max(0, ball.z + BALL_RADIUS - NET_HEIGHT), BALL_RADIUS, 0.38);

export const volleyLanding = (ball: Ball) => {
  const projected = { ...ball };
  const dt = 1 / 120;

  for (let i = 0; i < 3 / dt; i += 1) {
    flyBall(projected, "volleyball", dt);

    if (projected.z <= 0) {
      break;
    }

    netContact(projected);
  }

  return { x: projected.x, y: projected.y };
};

const sendVolley = (ball: Ball, dir: number, span: number, aim: number, time: number) => {
  const launch = 1 / carry(time);
  ball.vx = dir * span * launch;
  ball.vy = (aim - ball.y) * launch;
  ball.vz = (BALL_GRAVITY.volleyball * time) / 2 - ball.z / time;
};

export const autoServe = (ball: Ball) => {
  const dir = Math.sign(NET_X - ball.x);
  sendVolley(ball, dir, Math.abs(NET_X - ball.x) + 120, MID_Y, 2);
};

export const volley = (car: Car, ball: Ball) => {
  const dx = ball.x - car.x;
  const dy = ball.y - car.y;
  const dz = ball.z + 1 - car.z;
  const distance = Math.hypot(dx, dy, dz);

  const dir = side(car);
  const ahead = dir * (NET_X - ball.x);

  const reach = car.boosting || car.z > 0 ? 28 : 25;

  if (distance >= reach || car.contact || dz < -13 || ball.vz > 0 || ahead <= 0) {
    return 0;
  }

  const closing = (car.vx - ball.vx) * dx + (car.vy - ball.vy) * dy + (car.vz - ball.vz) * dz;

  if (closing <= 0 && dz < 14) {
    return 0;
  }

  const speed = Math.hypot(car.vx, car.vy);
  const depth = clamp(124 + speed - 0.24 * ahead, 108, 270);
  const span = depth + ahead;
  const turns = clamp(dy * 3 + car.vy, -128, 128);
  const aim = clamp(MID_Y + 0.6 * (ball.y - MID_Y) + turns, 48, HEIGHT - 48);
  const time = clamp(1.75 + span * 0.001 - speed * 0.0015, 1.7, 2.18);
  sendVolley(ball, dir, span, aim, time);
  car.contact = 0.18;

  return Math.min(240, 96 + speed);
};

export const volleyTarget = (car: Car, ball: Ball) => {
  const dir = side(car);
  const gravity = BALL_GRAVITY.volleyball;
  const fall = Math.sqrt(Math.max(0, ball.vz ** 2 + 2 * gravity * (ball.z - 12)));
  const time = Math.max(0, (ball.vz + fall) / gravity);
  const ahead = dir * (NET_X - ball.x);
  const inbound = ball.vx * dir < 0;
  const receive = inbound || (ahead > 0 && !ball.vz);
  const distance = carry(time);

  return {
    x: receive ? ball.x + ball.vx * distance - dir * 8 : NET_X - dir * 184,
    y: receive ? ball.y + ball.vy * distance : MID_Y,
  };
};
