import assert from "node:assert/strict";
import { test } from "node:test";

import { VirtualGamepad } from "../src/core.ts";

const CLUSTER_LEFT = 480;
const CLUSTER_TOP = 170;

const outsideCluster = (p: { x: number; y: number }) => p.x < CLUSTER_LEFT || p.y < CLUSTER_TOP;

const pad = (region?: (p: { x: number; y: number }) => boolean) => {
  const gamepad = new VirtualGamepad({
    buttons: [{ id: "jump", position: () => ({ x: 556, y: 236 }), radius: 21 }],
    stick: { deadZone: 8, knobRadius: 14, radius: 40, region },
  });

  gamepad.setViewport(586, 270);

  return gamepad;
};

test("without a region, any free touch anchors the stick", () => {
  const gamepad = pad();
  gamepad.pointerDown(1, 500, 200);
  gamepad.pointerMove(1, 460, 200);
  const stick = gamepad.getStick();
  assert.equal(stick.active, true);
  assert.equal(stick.dx, -40);
});

test("a touch outside the stick region is ignored, not turned into movement", () => {
  const gamepad = pad(outsideCluster);
  gamepad.pointerDown(1, 500, 200);
  gamepad.pointerMove(1, 460, 200);
  assert.equal(gamepad.getStick().active, false);
  assert.equal(gamepad.isTouching, false);
});

test("a region still lets the stick anchor everywhere else", () => {
  const gamepad = pad(outsideCluster);
  gamepad.pointerDown(1, 120, 200);
  gamepad.pointerMove(1, 80, 200);
  const stick = gamepad.getStick();
  assert.equal(stick.active, true);
  assert.equal(stick.magnitude, 1);
});

test("a region never blocks a fixed button inside it", () => {
  const gamepad = pad(() => false);
  gamepad.pointerDown(1, 556, 236);
  assert.equal(gamepad.isButtonDown("jump"), true);
});

test("stick geometry stays a plain tuning record", () => {
  const geom = pad(() => true).getStickGeometry();
  assert.deepEqual(geom, { deadZone: 8, knobRadius: 14, radius: 40 });
});

const aimPad = () => {
  const gamepad = new VirtualGamepad({
    buttons: [
      {
        aim: { deadZone: 10, radius: 60 },
        id: "fire",
        position: () => ({ x: 500, y: 220 }),
        radius: 40,
      },
    ],
  });

  gamepad.setViewport(586, 270);

  return gamepad;
};

test("an aim button drags out a direction from where the finger landed", () => {
  const gamepad = aimPad();
  gamepad.pointerDown(1, 510, 220);
  assert.equal(gamepad.getAim("fire").inDeadZone, true);
  gamepad.pointerMove(1, 510, 160);
  const aim = gamepad.getAim("fire");
  assert.equal(aim.active, true);
  assert.equal(aim.dy, -60);
  assert.equal(aim.magnitude, 1);
  assert.equal(gamepad.isButtonDown("fire"), true);
  assert.equal(gamepad.getStick().active, false);
});

test("releasing an aim button reports the drag once, on the next frame only", () => {
  const gamepad = aimPad();
  gamepad.pointerDown(1, 500, 220);
  gamepad.pointerMove(1, 530, 220);
  gamepad.pointerUp(1);
  assert.equal(gamepad.getAim("fire").active, false);
  gamepad.nextFrame();
  assert.equal(gamepad.justReleased("fire"), true);
  assert.equal(gamepad.releasedAim("fire")?.dx, 30);
  gamepad.nextFrame();
  assert.equal(gamepad.releasedAim("fire"), null);
});

test("a tap on an aim button releases inside the dead zone", () => {
  const gamepad = aimPad();
  gamepad.pointerDown(1, 520, 230);
  gamepad.pointerUp(1);
  gamepad.nextFrame();
  assert.equal(gamepad.releasedAim("fire")?.inDeadZone, true);
});
