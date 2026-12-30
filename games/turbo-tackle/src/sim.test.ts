import assert from "node:assert/strict";
import { test } from "node:test";

import type { Difficulty, Input } from "./sim.ts";
import { Match, drivingInput } from "./sim.ts";

const DT = 1 / 120;
const idle: Input = { boost: false, jump: false, x: 0, y: 0 };
const right = { ...idle, x: 1 };

const run = (match: Match, ticks: number, a: Input | null = idle, b: Input | null = idle) => {
  for (let i = 0; i < ticks; i += 1) {
    match.step(DT, a, b);
  }
};

const playing = () => {
  const match = new Match();
  run(match, 240);

  return match;
};

test("kickoff, goal celebration and restart freeze the match clock", () => {
  const match = new Match();
  run(match, 240, right, idle);
  assert.equal(match.time, 90);
  assert.equal(match.cars[0].x, 88);
  assert.equal(match.events[0]?.type, "go");
  match.cars[1].y = 55;
  run(match, 300, drivingInput({ ...idle, boost: true, y: -1 }));
  assert.equal(match.lastTouch, 0);
  assert.equal(match.lastGoal, 0);
  assert.equal(match.phase, "goal");
  assert.deepEqual(match.score, [1, 0]);
  const clock = match.time;
  run(match, 210);
  assert.equal(match.phase, "kickoff");
  assert.equal(match.time, clock);
  assert.equal(match.ball.x, 200);
  assert.equal(match.lastTouch, null);
});

test("steering at rest turns the wheels, then throttle turns both drivers in their own frame", () => {
  const match = playing();
  const [blue, red] = match.cars;
  const turn = drivingInput(right);
  run(match, 20, turn, turn);
  assert.equal(blue.x, 88);
  assert.equal(red.x, 312);
  assert.equal(blue.angle, 0);
  assert.equal(red.angle, Math.PI);
  assert.ok(blue.steering > 0 && red.steering > 0);
  const forward = drivingInput({ ...right, y: -1 });
  run(match, 30, forward, forward);
  assert.ok(blue.angle > 0 && red.angle > Math.PI);
  assert.ok(blue.vx > 0 && blue.vy > 0);
  assert.ok(red.vx < 0 && red.vy < 0);
  const facing = blue.angle;
  const reverse = drivingInput({ ...idle, y: 1 });
  run(match, 4, reverse);
  assert.ok(blue.vx > 0 && blue.vx < 75);
  run(match, 26, reverse);
  assert.ok(blue.vx < 0 && blue.vy < 0);
  assert.equal(blue.angle, facing);
});

test("throttle and steering work together, coast keeps momentum, and boost alone drives", () => {
  const match = playing();
  const [car] = match.cars;
  run(match, 22, drivingInput({ ...idle, x: -1, y: -1 }));
  assert.ok(car.vx > 0 && car.vy < 0 && car.angle < 0);
  const { x, y } = car;
  run(match, 12, drivingInput(idle));
  assert.ok(car.x > x && car.y < y);
  const straight = playing();
  const [sprinter] = straight.cars;
  run(straight, 30, drivingInput({ ...idle, boost: true }));
  assert.ok(sprinter.vx > 50 && sprinter.vx < 60 && sprinter.boost < 70);
  run(straight, 60, drivingInput({ ...idle, boost: true }));
  assert.equal(sprinter.vx, 140);
  assert.equal(sprinter.y, 120);
});

test("kickoff leaves time to aim, with a clear advantage for boosting", () => {
  for (const boost of [false, true]) {
    const match = playing();
    const forward = drivingInput({ ...idle, boost, y: -1 });
    let ticks = 0;

    while (match.lastTouch === null && ticks < 180) {
      match.step(DT, forward, idle);
      ticks += 1;
    }

    assert.equal(match.lastTouch, 0);
    const seconds = ticks * DT;
    assert.ok(boost ? seconds > 0.9 && seconds < 1 : seconds > 1.2 && seconds < 1.3);
    const shot = match.ball.vx;
    assert.ok(boost ? shot > 215 && shot <= 232 : shot > 145 && shot < 170);
  }
});

const cruising = () => {
  const match = playing();
  match.ball.y = 35;
  run(match, 90, drivingInput({ ...idle, y: -1 }));
  assert.equal(match.cars[0].vx, 92);

  return match;
};

test("braking arrests a moving car before reverse engages, coasting carries it farther", () => {
  const match = cruising();
  const [car] = match.cars;
  const reverse = drivingInput({ ...idle, y: 1 });
  const start = car.x;
  run(match, 30, reverse);
  assert.ok(car.vx > 0 && car.vx < 2);
  assert.ok(car.x - start > 10 && car.x - start < 12);
  run(match, 40, reverse);
  assert.equal(car.vx, -48);
  run(match, 18, { ...reverse, x: 1 });
  assert.ok(car.angle < 0 && car.vy > 0);

  const coasting = cruising();
  run(coasting, 120, drivingInput(idle));
  const [roller] = coasting.cars;
  assert.ok(roller.vx > 44 && roller.vx < 48 && roller.x - start > 60);
  run(coasting, 124, drivingInput(idle));
  assert.equal(roller.vx, 0);
});

test("powersliding tightens a turn, carries lateral momentum and recovers grip on release", () => {
  const corner = drivingInput({ ...right, y: -1 });
  const slide = cruising();
  const normal = cruising();
  run(slide, 45, { ...corner, slide: true });
  run(normal, 45, corner);
  const [car] = slide.cars;
  assert.ok(car.angle > 1.45 && car.angle < 1.7);
  assert.ok(normal.cars[0].angle > 0.8 && normal.cars[0].angle < 1);
  const slip = () => Math.abs(car.vy * Math.cos(car.angle) - car.vx * Math.sin(car.angle));
  assert.ok(slip() > 60);
  assert.ok(Math.hypot(car.vx, car.vy) <= 92.01);
  run(slide, 30, { ...corner, x: 0 });
  assert.ok(slip() < 3);
});

test("higher speed widens the turn, while a car against the boards can still steer away", () => {
  const normal = cruising();
  const boosted = cruising();
  const corner = drivingInput({ ...right, y: -1 });
  boosted.cars[0].vx = 140;
  run(boosted, 36, { ...corner, boost: true });
  run(normal, 36, corner);
  assert.ok(boosted.cars[0].angle < normal.cars[0].angle * 0.8);
  const stopped = playing();
  const [car] = stopped.cars;
  car.x = 388;
  run(stopped, 180, corner);
  assert.ok(car.angle > Math.PI / 2 && car.x < 380 && car.vx < 0);
});

test("turning in midair changes heading while boost redirects momentum", () => {
  const match = cruising();
  const [car] = match.cars;
  run(match, 1, drivingInput({ ...idle, jump: true, y: -1 }));
  run(match, 30, drivingInput(right));
  assert.ok(car.z > 0 && car.angle > 0.5);
  assert.ok(car.vx > 85 && car.vy === 0);
  run(match, 20, drivingInput({ ...right, boost: true }));
  assert.ok(car.z > 0 && car.vy > 40);
});

test("air boost extends a jump and releasing it returns to the pitch", () => {
  const match = playing();
  const [car] = match.cars;
  match.ball.y = 36;
  run(match, 100, drivingInput({ ...idle, boost: true, jump: true }));
  assert.ok(car.z > 26 && car.z <= 28);
  run(match, 48, drivingInput(idle));
  assert.equal(car.z, 0);
});

test("chase flip direction is car-relative and does not whip the camera around", () => {
  const match = playing();
  const [car] = match.cars;
  run(match, 1, drivingInput({ ...idle, jump: true }));
  run(match, 18, drivingInput(idle));
  run(match, 1, drivingInput({ ...idle, jump: true, y: 1 }));
  assert.equal(match.events[0]?.type, "dash");
  assert.equal(car.vx, -176);
  assert.equal(car.angle, 0);
});

test("a held gas trigger does not redirect a backward or sideways stick dash", () => {
  for (const [x, dashY] of [
    [0, 1],
    [1, 0],
  ] as const) {
    const match = playing();
    const [car] = match.cars;
    run(match, 1, drivingInput({ ...idle, jump: true }));
    run(match, 18, drivingInput(idle));
    run(match, 1, drivingInput({ ...idle, dashY, jump: true, x, y: -1 }));
    assert.equal(match.events[0]?.type, "dash");
    assert.ok(Math.abs(car.vx + dashY * 176) < 0.001);
    assert.ok(Math.abs(car.vy - x * 176) < 0.001);
  }
});

test("simultaneous kickoffs send the ball sideways with no last-car advantage", () => {
  for (const boost of [false, true]) {
    const match = playing();
    const forward = drivingInput({ ...idle, boost, y: -1 });
    run(match, 156, forward, forward);
    assert.equal(match.lastTouch, null);
    assert.ok(Math.abs(match.ball.vy) > 100);
    assert.ok(Math.abs(match.ball.x - 200) < 2);
  }
});

test("jump is edge-triggered, clears a ground ball and allows one directed air dash", () => {
  const match = playing();
  const [car] = match.cars;
  const jump = { ...idle, jump: true };
  run(match, 33, jump);
  assert.ok(car.z > 19);
  assert.ok(car.canDash);
  match.ball.x = car.x;
  run(match, 1);
  assert.equal(match.lastTouch, null);
  assert.equal(match.ball.x, car.x);
  run(match, 1, { ...jump, y: 1 });
  assert.equal(match.events[0]?.type, "dash");
  assert.equal(car.vy, 176);
  assert.equal(car.canDash, false);
  run(match, 1);
  run(match, 1, jump);
  assert.ok(!match.events.some((e) => e.type === "dash"));
  run(match, 120, jump);
  assert.equal(car.z, 0);
  assert.equal(car.dash, 0);
});

test("boost drains, recharges and collects only available grounded pickups", () => {
  const match = playing();
  const [car] = match.cars;
  run(match, 24, drivingInput({ ...idle, boost: true }));
  assert.ok(car.boost < 70 && car.vx > 40 && car.vx < 50);
  const { boost } = car;
  run(match, 60);
  assert.equal(car.boost, boost);
  run(match, 72);
  assert.ok(car.boost > boost && car.vx < 0.1);
  const [pad] = match.pads;
  assert.ok(pad);
  Object.assign(car, { boost: 0, x: pad.x, y: pad.y, z: 12 });
  run(match, 1);
  assert.equal(pad.cooldown, 0);
  car.z = 0;
  run(match, 1);
  assert.equal(match.events[0]?.type, "pad");
  assert.ok(car.boost >= 40);
  run(match, 120);
  assert.ok(car.boost < 60);
  assert.ok(pad.cooldown > 0);
});

test("rounded corners, side boards and the crossbar deflect shots", () => {
  const match = playing();
  const { ball } = match;
  Object.assign(ball, { vx: -120, vy: -120, x: 16, y: 16 });
  run(match, 1);
  assert.ok(ball.vx > 0 && ball.vy > 0);
  Object.assign(ball, { vx: 240, vy: 0, x: 389, y: 80 });
  run(match, 1);
  assert.ok(ball.vx < 0);
  Object.assign(ball, { vx: 240, x: 389, y: 120, z: 25 });
  run(match, 1);
  assert.ok(ball.vx < 0);
  assert.equal(match.lastGoal, null);
});

test("a tying goal on the final tick goes to sudden death, then a single golden goal ends play", () => {
  const match = playing();
  match.score[1] = 1;
  match.time = DT;
  Object.assign(match.ball, { vx: 240, x: 405 });
  run(match, 1);
  assert.deepEqual(match.score, [1, 1]);
  assert.equal(match.events[0]?.type, "goal");
  run(match, 210);
  assert.ok(match.overtime);
  assert.equal(match.events[0]?.type, "overtime");
  run(match, 360);
  assert.equal(match.time, 0);
  Object.assign(match.ball, { vx: -240, x: -5 });
  run(match, 211);
  assert.equal(match.phase, "over");
  assert.equal(match.events[0]?.type, "over");
  assert.equal(match.events[0]?.team, 1);
  run(match, 60, right);
  assert.deepEqual(match.score, [1, 2]);
  assert.equal(match.events.length, 0);
});

const levels: Difficulty[] = ["easy", "normal", "hard"];

for (const level of levels) {
  test(`seeded ${level} CPU match completes, stays in bounds and replays exactly`, () => {
    const first = new Match(level, 77);
    const replay = new Match(level, 77);
    let ticks = 0;

    while (first.phase !== "over" && ticks < 24_000) {
      first.step(DT, null, null);
      ticks += 1;

      for (const car of first.cars) {
        assert.ok(car.x >= 11 && car.x <= 389 && car.y >= 11 && car.y <= 229);
        assert.ok(car.boost >= 0 && car.boost <= 100 && car.z >= 0);
      }

      const { ball } = first;
      assert.ok(ball.x >= -16 && ball.x <= 416 && ball.y >= 9 && ball.y <= 231);
      assert.ok(ball.z >= 0);
    }

    assert.equal(first.phase, "over");
    assert.notEqual(first.score[0], first.score[1]);
    run(replay, ticks, null, null);
    assert.deepEqual(first, replay);
  });
}
