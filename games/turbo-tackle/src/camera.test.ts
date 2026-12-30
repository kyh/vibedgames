import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";

import { GOAL_HALF, HEIGHT, MID_Y, NET_X, WIDTH } from "./sport.ts";
import { ChaseCamera } from "./camera.ts";
import { GOAL_TIME, Match } from "./sim.ts";

test("each starting camera puts its car below the ball, looking at the opponent's goal", () => {
  const m = new Match();

  for (const c of m.cars) {
    const camera = new ChaseCamera();
    camera.update(m, c.team, 8 / 9, 0, false, false, 0, true);
    const car = new Vector3(c.x, 5, c.y).project(camera.lens);
    const ball = new Vector3(m.ball.x, 10, m.ball.y).project(camera.lens);
    assert.ok(Math.abs(car.x) < 0.01 && Math.abs(ball.x) < 0.01);
    assert.ok(car.y < ball.y && car.y > -0.9);
    assert.ok(ball.y < 0.8 && car.z < ball.z && ball.z < 1);
  }
});

test("view changes track the car during play and the scoring ball during goal cuts", () => {
  const m = new Match("normal", 36);
  const views = [new ChaseCamera(), new ChaseCamera()];

  for (let frame = 0; frame < 1200; frame += 1) {
    m.step(1 / 120, null, null);
    m.step(1 / 120, null, null);

    if (frame % 120 === 0) {
      for (const cam of views) {
        cam.snap();
      }
    }

    const wide = frame % 240 >= 120;

    for (const c of m.cars) {
      const camera = views[c.team];
      assert.ok(camera);
      camera.update(m, c.team, c.team === 1 ? 8 / 9 : 16 / 9, 1 / 60, wide, false, 0);
      const subject = m.phase === "goal" ? m.ball : c;
      const point = new Vector3(subject.x, subject.z + 5, subject.y).project(camera.lens);
      assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1);
    }
  }
});

test("tabletop mode rotates the away view without moving the camera to a different position", () => {
  const m = new Match();
  const cam = new ChaseCamera();
  const target = new Vector3(290, 1, 147);
  cam.update(m, 1, 1.6, 0, false, false, 0);
  const a = target.clone().project(cam.lens);
  cam.update(m, 1, 1.6, 0, false, true, 0);
  const b = target.clone().project(cam.lens);
  assert.ok(Math.abs(a.x + b.x) < 1e-6 && Math.abs(a.y + b.y) < 1e-6);
  assert.ok(Math.abs(a.z - b.z) < 1e-6);
});

test("wide view fits opposite corners in the narrowest side-by-side panes", () => {
  const m = new Match();
  m.phase = "play";
  const rig = new ChaseCamera();

  for (const car of m.cars) {
    for (const x of [12, NET_X, WIDTH - 12]) {
      for (const y of [14, MID_Y, HEIGHT - 14]) {
        Object.assign(car, { x, y, z: 28 });
        Object.assign(m.ball, { x: WIDTH - x, y: HEIGHT - y, z: 14 });
        rig.update(m, car.team, 2 / 3, 1 / 30, true, false, 0);

        for (const target of [new Vector3(x, 33, y), new Vector3(m.ball.x, 24, m.ball.y)]) {
          target.project(rig.lens);
          assert.ok(
            Math.abs(target.x) < 0.85 && Math.abs(target.y) < 0.73 && Math.abs(target.z) < 1,
          );
        }
      }
    }
  }
});

test("goal cut shows either net and keeps it below the banner through the celebration", () => {
  const m = new Match();
  const rig = new ChaseCamera();
  m.phase = "goal";

  for (const team of [0, 1] as const) {
    m.lastGoal = team;
    const x = team === 0 ? WIDTH : 0;

    for (const age of [0.06, 0.22, 0.45, 0.9, 1.5]) {
      m.phaseTime = GOAL_TIME - age;

      for (const aspect of [0.66, 1, 16 / 9, 3.4]) {
        rig.update(m, 0, aspect, 1 / 60, false, false, 0);

        for (const z of [MID_Y - GOAL_HALF, MID_Y + GOAL_HALF]) {
          const bar = new Vector3(x, 47, z).project(rig.lens);
          assert.ok(Math.abs(bar.x) < 0.95 && bar.y < 0.36);
          const post = new Vector3(x, 0, z).project(rig.lens);
          assert.ok(post.y > -1);
        }
      }
    }
  }
});

test("an airborne dash keeps the ball above the driver's silhouette on approach", () => {
  const m = new Match();
  m.phase = "play";
  const [c] = m.cars;
  Object.assign(c, { vx: 190, x: WIDTH - 121, y: MID_Y, z: 25 });

  for (const aspect of [2 / 3, 1, 16 / 9]) {
    const rig = new ChaseCamera();

    for (const [x, z] of [
      [WIDTH - 19, 27],
      [WIDTH - 14, 23],
      [WIDTH - 24, 17],
    ] as const) {
      Object.assign(m.ball, { x, z });
      rig.update(m, 0, aspect, 1 / 24, false, false, 0);
      const ball = new Vector3(x, z + 10, c.y).project(rig.lens);
      const roof = new Vector3(c.x + 15, c.z + 15, c.y).project(rig.lens);
      assert.ok(ball.y > roof.y && ball.y < 0.7);
    }
  }
});

test("low perspective keeps the car in the lower third with a clear view over the roof", () => {
  const m = new Match();
  m.phase = "play";

  for (const c of m.cars) {
    const rig = new ChaseCamera();
    rig.update(m, c.team, 16 / 9, 0, false, false, 0, false, true);
    const rear = c.x - Math.cos(c.angle) * 14;
    const left = new Vector3(rear, 5, c.y - 9).project(rig.lens);
    const right = new Vector3(rear, 5, c.y + 9).project(rig.lens);
    const width = Math.abs(right.x - left.x) / 2;
    const car = new Vector3(c.x, 5, c.y).project(rig.lens);
    const gaze = rig.lens.getWorldDirection(new Vector3());
    assert.ok(width > 0.098 && width < 0.129);
    assert.ok(car.y > -0.47 && car.y < -0.37);
    assert.ok(gaze.y < -0.12 && gaze.y > -0.26);
    const ball = new Vector3(m.ball.x, 10, m.ball.y).project(rig.lens);
    assert.ok(ball.y > -0.06 && ball.y < 0.18);
    const roof = new Vector3(c.x, 15, c.y).project(rig.lens);
    assert.ok(roof.y < ball.y - 0.16);
  }
});

test("a pass over the roof turns ball cam smoothly and leaves free chase facing forward", () => {
  const m = new Match();
  m.phase = "play";
  const [c] = m.cars;

  for (const track of [false, true]) {
    const rig = new ChaseCamera();
    m.ball.x = c.x + 80;

    const gaze = () => {
      rig.update(m, 0, 16 / 9, 1 / 60, false, false, 0, false, track);

      return rig.lens.getWorldDirection(new Vector3());
    };

    const initial = gaze();
    m.ball.x = c.x - 2;
    let previous = gaze();
    assert.ok(previous.angleTo(initial) < 0.03);
    m.ball.x = c.x - 70;

    for (let frame = 0; frame < 90; frame += 1) {
      const current = gaze();
      assert.ok(current.angleTo(previous) < 0.065);
      previous = current;
    }

    assert.ok(track ? previous.x < -0.97 : previous.x > 0.97);
  }
});

test("the goal fills a third of the aerial approach and stays in frame from either end", () => {
  const m = new Match();
  m.phase = "play";

  for (const c of m.cars) {
    const goal = c.team === 0 ? WIDTH : 0;
    const dir = c.team === 0 ? 1 : -1;
    Object.assign(c, { x: goal - dir * 102, y: MID_Y + 30, z: 21, vx: dir * 121 });
    Object.assign(m.ball, { x: goal - dir * 60, y: MID_Y + 17, z: 31 });
    const rig = new ChaseCamera();
    rig.update(m, c.team, 16 / 9, 0, false, false, 0, false, true);
    const left = new Vector3(goal, 47, MID_Y - GOAL_HALF).project(rig.lens);
    const right = new Vector3(goal, 47, MID_Y + GOAL_HALF).project(rig.lens);
    const width = Math.abs(right.x - left.x) / 2;
    assert.ok(width > 0.28 && width < 0.38);

    for (const post of [left, right]) {
      assert.ok(Math.abs(post.x) < 0.87 && Math.abs(post.y) < 0.7 && post.z < 1);
    }
  }
});

test("the high diagonal opening shows both drivers and the full attacking goal from either side", () => {
  const m = new Match();

  for (const car of m.cars) {
    const rig = new ChaseCamera();
    rig.update(m, car.team, 16 / 9, 0, true, false, 0);
    const cam = rig.lens;
    const goal = car.team === 0 ? WIDTH : 0;
    const direction = cam.getWorldDirection(new Vector3());
    assert.ok(direction.y < -0.56 && direction.y > -0.7);
    assert.ok(Math.abs(Math.abs(direction.x) - Math.abs(direction.z)) < 0.05);

    for (const z of [MID_Y - GOAL_HALF, MID_Y + GOAL_HALF]) {
      for (const height of [0, 47]) {
        const corner = new Vector3(goal, height, z).project(cam);
        assert.ok(corner.x > 0.25 && corner.x < 0.95 && corner.y > 0 && corner.y < 0.94);
      }
    }

    const local = new Vector3(car.x, 5, car.y).project(cam);
    const ball = new Vector3(m.ball.x, 10, m.ball.y).project(cam);
    const away = m.cars[car.team === 0 ? 1 : 0];
    const rival = new Vector3(away.x, 5, away.y).project(cam);
    assert.ok(local.x < ball.x && ball.x < rival.x && rival.x < 0.8);
    assert.ok(local.y < ball.y && ball.y < rival.y && local.y > -0.7);
    assert.ok(local.z < rival.z && rival.z < 1);
  }
});

test("high view follows an airborne shot without rotating when the driver reverses", () => {
  const rig = new ChaseCamera();
  const m = new Match();
  m.phase = "play";
  Object.assign(m.cars[0], { x: WIDTH - 102, y: MID_Y + 30, z: 21 });
  Object.assign(m.ball, { x: WIDTH - 60, y: MID_Y + 17, z: 31 });
  rig.update(m, 0, 16 / 9, 0, true, false, 0);
  const cam = rig.lens;
  const heading = cam.getWorldDirection(new Vector3());
  const roof = new Vector3(m.cars[0].x, 31, m.cars[0].y).project(cam);
  const ball = new Vector3(m.ball.x, 41, m.ball.y).project(cam);
  const ring = new Vector3(m.ball.x, 0, m.ball.y).project(cam);
  assert.ok(roof.x < ball.x && roof.y < ball.y && ball.y - ring.y > 0.24);
  const left = new Vector3(WIDTH, 47, MID_Y - GOAL_HALF).project(cam);
  const right = new Vector3(WIDTH, 47, MID_Y + GOAL_HALF).project(cam);
  const width = Math.abs(right.x - left.x) / 2;
  assert.ok(width > 0.24 && width < 0.33);

  m.cars[0].angle += Math.PI;
  m.ball.z += 28;
  rig.update(m, 0, 16 / 9, 1 / 60, true, false, 0);
  assert.ok(heading.distanceTo(cam.getWorldDirection(new Vector3())) < 1e-6);
});

test("narrow screens frame both drivers at kickoff, even when serving off center", () => {
  for (const sport of ["soccer", "basketball", "volleyball"] as const) {
    const m = new Match("normal", 1, sport);
    const rig = new ChaseCamera();

    for (const phaseTime of [2, 0.1]) {
      m.phaseTime = phaseTime;

      for (const player of m.cars) {
        for (const aspect of [390 / 844, 320 / 740, 8 / 9, 422 / 390]) {
          rig.update(m, player.team, aspect, 0, true, false, 0);

          for (const car of m.cars) {
            const point = new Vector3(car.x, 5, car.y).project(rig.lens);
            assert.ok(Math.abs(point.x) < 0.8 && Math.abs(point.y) < 0.8);
          }
        }
      }
    }
  }
});
