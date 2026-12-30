import {
  flyBall,
  BALL_GRAVITY,
  GOAL_HALF,
  BALL_RADIUS,
  CORNER,
  HEIGHT,
  MID_Y,
  NET_X,
  WIDTH,
  VOLLEY_TARGET,
  autoServe,
  basket,
  hoopContact,
  jumpShot,
  netContact,
  volley,
  volleyTarget,
} from "./sport.ts";
import { launch, tumble } from "./launch.ts";
import type { Sport } from "./sport.ts";

export type { Sport } from "./sport.ts";

export const GOAL_TIME = 5.9;

export type Team = 0 | 1;

export type Difficulty = "easy" | "normal" | "hard";

export interface Input {
  x: number;
  y: number;
  boost: boolean;
  jump: boolean;
  dashY?: number;
  driving?: boolean;
  slide?: boolean;
}

export const drivingInput = (input: Input) => ({ ...input, driving: true });

interface Point {
  x: number;
  y: number;
  z: number;
}

export interface Ball extends Point {
  vx: number;
  vy: number;
  vz: number;
}

export interface Car extends Ball {
  team: Team;
  angle: number;
  boost: number;
  boosting: boolean;
  dash: number;
  dashAngle: number;
  steering: number;
  canDash: boolean;
  jumping: boolean;
  recharge: number;
  contact: number;
  blown: number;
  heading: number;
  roll: number;
  spin: number;
  twist: number;
}

export interface Pad {
  x: number;
  y: number;
  cooldown: number;
}

export interface MatchEvent extends Point {
  type: "go" | "hit" | "bump" | "bounce" | "jump" | "dash" | "pad" | "goal" | "overtime" | "over";
  team: Team | null;
  power: number;
}

const CAR_RADIUS = 12;
const GRAVITY = BALL_GRAVITY.soccer;
const COAST_DECEL = 46;
const CRUISE = 92;
const BOOST = 140;
const REVERSE = 48;
const DASH = 176;
const IDLE: Input = { boost: false, jump: false, x: 0, y: 0 };

const BOT = {
  easy: { error: 22, prediction: 0.05, reaction: 0.23, speed: 0.72, sprint: 0.08 },
  hard: { error: 5, prediction: 0.22, reaction: 0.075, speed: 1, sprint: 0.64 },
  normal: { error: 12, prediction: 0.14, reaction: 0.14, speed: 0.88, sprint: 0.32 },
};

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi));
const attack = (team: Team) => (team === 0 ? 1 : -1);
const kickoffBall = () => ({ vx: 0, vy: 0, vz: 0, x: NET_X, y: MID_Y, z: 0 });

const kickoffCar = (team: Team) => ({
  ...kickoffBall(),
  angle: team === 0 ? 0 : Math.PI,
  blown: 0,
  boost: 70,
  boosting: false,
  canDash: false,
  contact: 0,
  dash: 0,
  dashAngle: 0,
  heading: 0,
  jumping: false,
  recharge: 0,
  roll: 0,
  spin: 0,
  steering: 0,
  team,
  twist: 0,
  x: NET_X - attack(team) * 224,
});

const boostPads = (columns: number[], inset: number) =>
  columns.flatMap((column) =>
    [column, WIDTH - column].flatMap((x) =>
      [inset, HEIGHT - inset].map((y) => ({ cooldown: 0, x, y })),
    ),
  );

const wall = (body: Ball, radius: number, rebound: number) => {
  const dx = body.x - clamp(body.x, CORNER, WIDTH - CORNER);
  const dy = body.y - clamp(body.y, CORNER, HEIGHT - CORNER);
  const distance = Math.hypot(dx, dy);
  const depth = distance - (CORNER - radius);

  if (depth <= 0) {
    return 0;
  }

  const nx = dx / distance;
  const ny = dy / distance;
  body.x -= nx * depth;
  body.y -= ny * depth;
  const closing = Math.max(0, body.vx * nx + body.vy * ny);
  body.vx -= nx * closing * (1 + rebound);
  body.vy -= ny * closing * (1 + rebound);

  return closing;
};

const updateBoost = (car: Car, held: boolean, dt: number) => {
  car.boosting = held && !car.dash && (car.boosting ? car.boost > 0 : car.boost >= 8);

  if (car.boosting) {
    car.boost = Math.max(0, car.boost - dt * 34);
    car.recharge = 0.6;
  } else {
    car.recharge = Math.max(0, car.recharge - dt);

    if (!car.recharge) {
      car.boost = Math.min(100, car.boost + dt * 11);
    }
  }
};

const steerDriver = (car: Car, input: Input, dt: number) => {
  const throttle = clamp(-input.y, -1, 1);
  const turn = clamp(input.x, -1, 1);
  const held = turn * car.steering > 0 ? Math.abs(car.steering) : 0;
  car.steering = Math.sign(turn) * Math.min(Math.abs(turn), held + dt * 8);
  const forward = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  const speed = Math.hypot(car.vx, car.vy);
  const drive = car.boosting ? 1 : throttle;
  const direction = Math.abs(forward) > 1 ? Math.sign(forward) : Math.sign(drive);
  const grip = Math.min(1, Math.max(speed, Math.abs(drive) * 12) / 36);
  const rate = input.slide === true ? 4.7 : clamp(4.1 - speed * 0.015, 1.9, 3.6);
  const yaw = car.z > 0 ? 2.55 : direction * rate * grip;

  if (!car.dash) {
    car.angle += (turn * 0.35 + car.steering * 0.65) * yaw * dt;
  }

  return throttle * (throttle < 0 ? REVERSE : CRUISE);
};

const steer = (car: Car, input: Input, dt: number, dash: boolean) => {
  if (input.driving === true) {
    return dash ? 0 : steerDriver(car, input, dt);
  }

  const speed = Math.min(1, Math.hypot(input.x, input.y));

  if (speed > 0 && !car.dash) {
    const diff = Math.atan2(input.y, input.x) - car.angle;
    const turn = dt * (car.z > 0 ? 3 : 5.2);
    car.angle += dash ? diff : clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -turn, turn);
  }

  return 88 * speed;
};

const traction = (car: Car, input: Input, target: number, dt: number) => {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const forward = car.vx * fx + car.vy * fy;
  const side = car.vy * fx - car.vx * fy;
  const engine = car.boosting ? BOOST : target;
  const braking = forward * engine < 0;
  let accel = car.boosting ? 225 : 167;

  if (braking) {
    accel = 365;
  } else if (Math.abs(forward) > Math.abs(engine)) {
    accel = COAST_DECEL;
  }

  const next = forward + clamp(engine - forward, -accel * dt, accel * dt);
  const slip = side * Math.exp(-(input.slide === true ? 3.2 : 16) * dt);
  const limit = Math.max(Math.abs(engine), Math.hypot(forward, side) - COAST_DECEL * dt);
  const ratio = Math.min(1, limit / Math.max(0.001, Math.hypot(next, slip)));
  car.vx = (next * fx - slip * fy) * ratio;
  car.vy = (next * fy + slip * fx) * ratio;
};

const integrate = (car: Car, input: Input, target: number, dt: number) => {
  const airborne = car.z > 0;

  if (car.dash) {
    car.vx = DASH * Math.cos(car.dashAngle);
    car.vy = DASH * Math.sin(car.dashAngle);
  } else if (airborne) {
    const thrust = car.boosting ? 3.5 : 0;
    const drag = Math.exp(-(thrust + 0.1) * dt);
    const push = car.boosting ? BOOST * (1 - drag) : 0;
    car.vx = car.vx * drag + Math.cos(car.angle) * push;
    car.vy = car.vy * drag + Math.sin(car.angle) * push;
  } else {
    traction(car, input, target, dt);
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  if (input.driving === true && airborne && car.canDash && car.boosting && car.vz <= 25) {
    const climb = Math.min(25, (28 - car.z) * 6);
    car.vz = Math.min(climb, car.vz + dt * GRAVITY);
  } else {
    car.vz -= GRAVITY * dt;
  }

  car.z = clamp(car.z + car.vz * dt, 0, 28);

  if (car.z === 0) {
    car.canDash = false;
    car.vz = 0;
  }
};

const move = (car: Car, input: Input, dt: number) => {
  const airborne = car.z > 0;
  const pressed = input.jump && !car.jumping;
  car.jumping = input.jump;
  car.contact = Math.max(0, car.contact - dt);
  car.dash = Math.max(0, car.dash - dt);

  const dash = pressed && airborne && car.canDash;
  const target = steer(car, input, dt, dash);

  if (dash) {
    car.dash = 0.16;
    const aim = input.dashY ?? input.y;
    const directed = input.driving === true && Math.hypot(input.x, aim) > 0.3;
    car.dashAngle = car.angle + (directed ? Math.atan2(input.x, -aim) : 0);
    car.canDash = false;
    car.vz = Math.min(car.vz, -30);
  } else if (pressed && !airborne) {
    car.vz = 129;
    car.canDash = true;
  }

  updateBoost(car, input.boost, dt);
  integrate(car, input, target, dt);

  if (dash) {
    return "dash";
  }

  return pressed && !airborne ? "jump" : null;
};

const bump = (a: Car, b: Car) => {
  const distance = Math.hypot(b.x - a.x, b.y - a.y);

  if (distance >= 2 * CAR_RADIUS || Math.abs(b.z - a.z) > 13) {
    return 0;
  }

  const nx = distance ? (b.x - a.x) / distance : 1;
  const ny = distance ? (b.y - a.y) / distance : 0;
  const overlap = CAR_RADIUS - distance / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const closing = Math.max(0, (a.vx - b.vx) * nx + (a.vy - b.vy) * ny);
  const impulse = closing * 0.8;
  a.vx -= nx * impulse;
  a.vy -= ny * impulse;
  b.vx += nx * impulse;
  b.vy += ny * impulse;

  return closing;
};

const holdAtNet = (car: Car) => {
  const dir = attack(car.team);
  const limit = NET_X - CAR_RADIUS * dir;

  if ((car.x - limit) * dir > 0) {
    car.x = limit;
    car.vx = Math.min(0, car.vx * dir) * dir;
  }
};

const strike = (car: Car, ball: Ball, sport: Sport) => {
  if (sport === "volleyball") {
    return volley(car, ball);
  }

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const along = clamp((ball.x - car.x) * fx + (ball.y - car.y) * fy, -6, 6);
  const dx = ball.x - car.x - along * fx;
  const dy = ball.y - car.y - along * fy;
  const distance = Math.hypot(dx, dy);
  const dz = ball.z + 1 - car.z;
  const radius = Math.sqrt(Math.max(0, 19 ** 2 - dz ** 2));

  if (distance >= radius) {
    return 0;
  }

  const nx = distance ? dx / distance : fx;
  const ny = distance ? dy / distance : fy;
  ball.x += nx * (radius - distance);
  ball.y += ny * (radius - distance);
  const closing = (car.vx - ball.vx) * nx + (car.vy - ball.vy) * ny;

  if (car.contact || closing < 0) {
    return 0;
  }

  car.contact = 0.09;
  const impulse = 1.56 * closing + 15;
  ball.vx += nx * impulse;
  ball.vy += ny * impulse;
  const recoil = Math.min(41, impulse * 0.16);
  car.vx -= nx * recoil;
  car.vy -= ny * recoil;
  ball.vz = clamp(Math.max(ball.vz, closing * 0.36 + car.vz * 0.8), 0, 150);

  if (sport === "basketball") {
    jumpShot(car, ball);

    return impulse;
  }

  const toX = car.team === 0 ? WIDTH - ball.x : -ball.x;
  const toY = MID_Y - ball.y;
  const range = Math.max(1, Math.hypot(toX, toY));
  const speed = Math.max(1, Math.hypot(ball.vx, ball.vy));
  const alignment = (ball.vx * toX + ball.vy * toY) / (range * speed);
  const assist = clamp((alignment - 0.78) * 3, 0, 0.65);
  const capped = Math.min(232, speed);
  ball.vx = capped * (((1 - assist) * ball.vx) / speed + (assist * toX) / range);
  ball.vy = capped * (((1 - assist) * ball.vy) / speed + (assist * toY) / range);

  return impulse;
};

export class Match {
  readonly cars: [Car, Car] = [kickoffCar(0), kickoffCar(1)];
  readonly ball = kickoffBall();
  readonly pads: Pad[] = [...boostPads([96, 248, NET_X - 48], 72), ...boostPads([176], 160)];
  readonly score: [number, number] = [0, 0];
  readonly events: MatchEvent[] = [];
  readonly difficulty: Difficulty;
  phase: "kickoff" | "play" | "goal" | "over" = "kickoff";
  phaseTime = 2;
  time = 90;
  overtime = false;
  lastGoal: Team | null = null;
  lastTouch: Team | null = null;
  server: Team = 0;
  serveTime = 0;
  knockback = true;
  private mode: Sport = "soccer";
  private seed: number;
  private readonly pilots = this.cars.map(() => ({ bias: 0, delay: 0, input: IDLE }));

  constructor(difficulty: Difficulty = "normal", seed = 1, sport: Sport = "soccer") {
    this.difficulty = difficulty;
    this.seed = Math.abs(Math.floor(seed)) % 4_294_967_296;
    this.sport = sport;
  }

  get sport() {
    return this.mode;
  }

  set sport(value: Sport) {
    this.mode = value;
    this.startKickoff();
  }

  private random() {
    this.seed = (this.seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;

    return this.seed / 4_294_967_296;
  }

  private emit(type: MatchEvent["type"], team: Team | null, point: Point, power = 1) {
    const { x, y, z } = point;
    this.events.push({ power: Math.min(1, power), team, type, x, y, z });
  }

  private bot(car: Car, dt: number) {
    const pilot = this.pilots[car.team];

    if (!pilot) {
      return IDLE;
    }

    pilot.delay -= dt;

    if (pilot.delay > 0) {
      return pilot.input;
    }

    const ai = BOT[this.difficulty];
    pilot.delay = ai.reaction * (0.85 + this.random() * 0.3);
    const dir = attack(car.team);
    const { ball } = this;

    if (this.sport === "volleyball") {
      const target = volleyTarget(car, ball);
      const dx = target.x - car.x;
      const dy = target.y - car.y + pilot.bias;
      const dist = Math.hypot(dx, dy);
      const reach = ai.speed / Math.max(dist, 44);
      const descending = dir * ball.vx < 0 && ball.vz < 0 && ball.z > 32 && ball.z < 70;
      pilot.input = {
        boost: dist > 96 && this.random() < ai.sprint,
        jump: descending && car.z === 0 && dist < 22 && this.random() < ai.sprint,
        x: dx * reach,
        y: dy * reach,
      };

      return pilot.input;
    }

    const range = Math.hypot(ball.x - car.x, ball.y - car.y);
    const lead = Math.min(ai.prediction, range / 235);
    const bx = clamp(ball.x + ball.vx * lead, 12, WIDTH - 12);
    const by = clamp(ball.y + ball.vy * lead, 12, HEIGHT - 12);
    const behind = (bx - car.x) * dir;
    const offset = clamp((by - MID_Y) * 0.28, -28, 28);
    let tx = bx;
    let ty = by;

    if (behind < 0) {
      tx -= dir * 55;
      ty += (car.y < by ? -1 : 1) * 45;
    } else if (range > 45) {
      tx -= dir * Math.min(34, range - 45);
      ty += offset;
    }

    const dx = clamp(tx, 10, WIDTH - 10) - car.x;
    const dy = clamp(ty + (this.random() - 0.5) * ai.error, 10, HEIGHT - 10) - car.y;
    const scale = ai.speed / Math.max(1, Math.hypot(dx, dy));
    pilot.input = {
      boost: car.boost > 8 && range > 36 && this.random() < ai.sprint,
      jump: range < 50 && ball.z > 10 && this.random() < ai.sprint + 0.22,
      x: dx * scale,
      y: dy * scale,
    };

    return pilot.input;
  }

  private startKickoff() {
    this.phase = "kickoff";
    this.phaseTime = 2;
    this.lastTouch = null;
    Object.assign(this.ball, kickoffBall());

    for (const car of this.cars) {
      Object.assign(car, kickoffCar(car.team));
    }

    if (this.sport === "volleyball") {
      this.serveTime = 6;
      this.server = (this.score[0] + this.score[1]) % 2 === 0 ? 0 : 1;
      this.ball.x = NET_X - attack(this.server) * 124;
      this.cars[0].x = 132;
      this.cars[1].x = WIDTH - 132;
    } else if (this.sport === "basketball" && this.lastGoal !== null) {
      this.ball.y += attack(this.lastGoal) * (76 + this.random() * 60);

      for (const car of this.cars) {
        car.angle = Math.atan2(this.ball.y - car.y, this.ball.x - car.x);
      }
    }

    for (const pilot of this.pilots) {
      pilot.bias = 0;
      pilot.input = IDLE;
      pilot.delay = 0;
    }

    for (const pad of this.pads) {
      pad.cooldown = 0;
    }
  }

  private finish() {
    if (this.score[0] === this.score[1]) {
      this.overtime = true;
      this.startKickoff();
      this.emit("overtime", null, this.ball);
    } else {
      this.phase = "over";
      this.phaseTime = 0;
      this.emit("over", this.score[0] > this.score[1] ? 0 : 1, this.ball);
    }
  }

  private collide() {
    const [a, b] = this.cars;

    if (this.sport === "volleyball") {
      holdAtNet(a);
      holdAtNet(b);

      return;
    }

    const collision = bump(a, b);

    if (collision > 44) {
      this.emit("bump", null, a, collision / 236);
    }
  }

  private scatter(dt: number) {
    for (const car of this.cars) {
      const impact = Math.max(tumble(car, dt), wall(car, CAR_RADIUS, 0.5));

      if (impact > 70) {
        this.emit("bump", car.team, car, impact / 260);
      }
    }

    this.collide();
  }

  private wait(dt: number) {
    this.phaseTime = Math.max(0, this.phaseTime - dt);

    if (this.phase === "goal" && this.knockback) {
      this.scatter(dt);
    }

    if (this.phaseTime > 1e-9) {
      return;
    }

    this.phaseTime = 0;

    if (this.phase === "kickoff") {
      this.phase = "play";
      this.emit("go", null, this.ball);
    } else if (
      this.time === 0 ||
      (this.sport === "volleyball" && Math.max(...this.score) >= VOLLEY_TARGET)
    ) {
      this.finish();
    } else {
      this.startKickoff();
    }
  }

  private drive(car: Car, dt: number, input: Input | null) {
    const action = move(car, input ?? this.bot(car, dt), dt);

    if (action) {
      this.emit(action, car.team, car);
    }

    for (const pad of this.pads) {
      if (
        !pad.cooldown &&
        car.z < 5 &&
        car.boost < 100 &&
        Math.hypot(car.x - pad.x, car.y - pad.y) < 14
      ) {
        pad.cooldown = 4;
        car.boost = Math.min(100, car.boost + 40);
        this.emit("pad", car.team, car);
      }
    }
  }

  private roll(dt: number) {
    const b = this.ball;
    flyBall(b, this.sport, dt);

    if (b.z <= 0) {
      b.z = 0;

      if (this.sport === "volleyball" && this.lastTouch !== null) {
        return;
      }

      if (b.vz < -65) {
        this.emit("bounce", null, b, -b.vz / 300);
      }

      b.vz = b.vz < -28 ? -b.vz * 0.51 : 0;
    }
  }

  private touches() {
    const [a, b] = this.cars;
    const { ball } = this;
    const blue = strike(a, ball, this.sport);
    const red = strike(b, ball, this.sport);

    if (blue && red) {
      const axis = Math.atan2(b.y - a.y, b.x - a.x);
      const out = this.random() < 0.5 ? 144 : -144;
      ball.vx = -Math.sin(axis) * out;
      ball.vy = Math.cos(axis) * out;
      ball.vz = 113;
      this.lastTouch = null;
      this.emit("hit", null, ball);
    } else if (blue || red) {
      this.lastTouch = blue ? 0 : 1;

      if (this.sport === "volleyball") {
        const receiver = this.pilots[blue ? 1 : 0];
        const ai = BOT[this.difficulty];

        if (receiver) {
          receiver.bias = (this.random() * 2 - 1) * (14 + ai.error * 2.5);
          receiver.delay = ai.reaction;
        }
      }

      this.emit("hit", this.lastTouch, ball, (blue + red) / 240);
    }
  }

  private awaitServe(dt: number) {
    if (this.sport !== "volleyball" || this.lastTouch !== null) {
      return false;
    }

    this.serveTime -= dt;

    if (this.serveTime > 1e-9) {
      return true;
    }

    autoServe(this.ball);
    this.lastTouch = this.server;
    this.emit("hit", this.server, this.ball, 0.5);

    return false;
  }

  private goal(team: Team) {
    this.lastGoal = team;
    this.score[team] += 1;
    this.phase = "goal";
    this.phaseTime = GOAL_TIME;
    this.emit("goal", team, this.ball);

    if (this.knockback) {
      for (const car of this.cars) {
        launch(car, this.ball, this.random());
      }
    }
  }

  private playBall(dt: number) {
    const b = this.ball;
    const fromZ = b.z;
    this.roll(dt);

    if (this.sport === "volleyball" && b.z === 0 && this.lastTouch !== null) {
      this.goal(b.x < NET_X ? 1 : 0);

      return;
    }

    if (this.sport === "basketball") {
      const point = basket(b, fromZ);

      if (point !== null) {
        this.goal(point);

        return;
      }
    }

    this.touches();
    let contact = 0;

    if (this.sport === "volleyball") {
      contact = netContact(b);
    } else if (this.sport === "basketball") {
      contact = hoopContact(b);
    } else if (Math.abs(b.y - MID_Y) <= GOAL_HALF - BALL_RADIUS && b.z <= 24) {
      if (b.x <= -6 || b.x >= WIDTH + 6) {
        this.goal(b.x < 0 ? 1 : 0);
      }

      return;
    }

    const impact = Math.max(contact, wall(b, BALL_RADIUS, 0.82));

    if (impact > 55) {
      this.emit("bounce", null, b, impact / 300);
    }
  }

  step(dt: number, p1: Input | null, p2: Input | null) {
    this.events.length = 0;

    if (this.phase === "over") {
      return;
    }

    if (this.phase !== "play") {
      this.wait(dt);

      return;
    }

    for (const pad of this.pads) {
      pad.cooldown = Math.max(0, pad.cooldown - dt);
    }

    const [a, b] = this.cars;
    this.drive(a, dt, p1);
    this.drive(b, dt, p2);

    this.collide();
    wall(a, CAR_RADIUS, 0.16);
    wall(b, CAR_RADIUS, 0.16);
    this.playBall(dt);

    if (!this.awaitServe(dt) && !this.overtime) {
      this.time = Math.max(0, this.time - dt);

      if (this.time < 1e-9) {
        this.time = 0;

        if (this.phase === "play") {
          this.finish();
        }
      }
    }
  }
}
