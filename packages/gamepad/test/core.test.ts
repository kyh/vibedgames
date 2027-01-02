import assert from "node:assert/strict";
import { test } from "node:test";

import { VirtualGamepad } from "../src/core.ts";
import { stickDirection4, stickDirection8 } from "../src/direction.ts";
import { PhysicalGamepad } from "../src/physical.ts";
import type { StickOptions } from "../src/types.ts";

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

const SCREEN = { height: 390, width: 844 };

const stickPad = (stick: StickOptions = {}) => {
  const gamepad = new VirtualGamepad({ stick });
  gamepad.setViewport(SCREEN.width, SCREEN.height, { bottom: 20, left: 40, right: 0, top: 0 });

  return gamepad;
};

test("the base slides along with a thumb past its edge, so turning back is short", () => {
  const gamepad = stickPad();
  gamepad.pointerDown(1, 200, 200);
  gamepad.pointerMove(1, 350, 200);
  const far = gamepad.getStick();
  assert.equal(far.magnitude, 1);
  assert.ok(Math.abs(far.anchorX - 286) < 0.01);
  gamepad.pointerMove(1, 270, 200);
  const back = gamepad.getStick();
  assert.ok(back.dx < 0);
  assert.equal(back.inDeadZone, false);
});

test("the base stays put inside its edge, and always when locked", () => {
  const inside = stickPad();
  inside.pointerDown(1, 200, 200);
  inside.pointerMove(1, 250, 200);
  assert.equal(inside.getStick().anchorX, 200);

  const locked = stickPad({ locked: true });
  locked.pointerDown(1, 200, 200);
  locked.pointerMove(1, 350, 200);
  assert.equal(locked.getStick().anchorX, 200);
  assert.equal(locked.getStickLayout()?.knobX, 264);
});

test("full push reads exactly 1 at every heading once the base slides", () => {
  for (let deg = 0; deg < 360; deg += 7) {
    const gamepad = stickPad();
    const a = (deg * Math.PI) / 180;
    gamepad.pointerDown(1, 400, 200);
    gamepad.pointerMove(1, 400 + Math.cos(a) * 173, 200 + Math.sin(a) * 173);
    assert.equal(gamepad.getStick().magnitude, 1);
  }
});

test("the stick hints at itself until it is first dragged, then shows only under a thumb", () => {
  const gamepad = stickPad({ radius: 50 });
  const hint = gamepad.getStickLayout();
  assert.equal(hint?.active, false);
  assert.deepEqual({ x: hint?.x, y: hint?.y }, { x: 120, y: 290 });

  gamepad.pointerDown(1, 300, 200);
  gamepad.pointerUp(1);
  assert.equal(gamepad.getStickLayout()?.active, false);

  gamepad.pointerDown(2, 300, 200);
  gamepad.pointerMove(2, 330, 200);
  const held = gamepad.getStickLayout();
  assert.equal(held?.active, true);
  assert.equal(held?.x, 300);
  gamepad.pointerUp(2);
  assert.equal(gamepad.getStickLayout(), null);
});

test("the hint can be moved or turned off", () => {
  assert.equal(stickPad({ hint: false }).getStickLayout(), null);
  assert.equal(
    stickPad({ hint: ({ width }) => ({ x: width / 2, y: 90 }) }).getStickLayout()?.x,
    422,
  );
});

const push = (gamepad: VirtualGamepad, deg: number) => {
  const a = (deg * Math.PI) / 180;
  gamepad.pointerMove(1, 200 + Math.cos(a) * 50, 200 + Math.sin(a) * 50);

  return gamepad.getStick();
};

test("a thumb trembling on a diagonal keeps its direction", () => {
  const gamepad = stickPad();
  gamepad.pointerDown(1, 200, 200);
  assert.equal(stickDirection4(push(gamepad, 40)), "right");
  assert.equal(stickDirection4(push(gamepad, 48)), "right");
  assert.equal(stickDirection4(push(gamepad, 60)), "down");
  assert.equal(stickDirection4(push(gamepad, 42)), "down");
  assert.equal(stickDirection4(push(gamepad, 30)), "right");
  assert.equal(stickDirection8(push(gamepad, 10)), "right");
  assert.equal(stickDirection8(push(gamepad, 26)), "right");
  assert.equal(stickDirection8(push(gamepad, 31)), "down-right");
  gamepad.pointerMove(1, 200, 200);
  assert.equal(stickDirection4(gamepad.getStick()), null);
  assert.equal(stickDirection4(push(gamepad, 48)), "down");
});

test("directions cover the whole circle", () => {
  const seen4 = [0, 90, 180, 270].map((deg) => {
    const gamepad = stickPad();
    gamepad.pointerDown(1, 200, 200);

    return stickDirection4(push(gamepad, deg));
  });

  const seen8 = [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
    const gamepad = stickPad();
    gamepad.pointerDown(1, 200, 200);

    return stickDirection8(push(gamepad, deg));
  });

  assert.deepEqual(seen4, ["right", "down", "left", "up"]);
  assert.deepEqual(seen8, [
    "right",
    "down-right",
    "down",
    "down-left",
    "left",
    "up-left",
    "up",
    "up-right",
  ]);
});

test("a controller stick holds its direction the same way", () => {
  let axes = [0, 0];

  const controller = new PhysicalGamepad({
    poll: () => [
      {
        axes,
        buttons: [],
        connected: true,
        id: "test",
        index: 0,
        mapping: "standard",
        timestamp: 0,
        vibrationActuator: {
          playEffect: async () => await Promise.resolve("complete"),
          reset: async () => await Promise.resolve("complete"),
        },
      },
    ],
  });

  const tilt = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    axes = [Math.cos(a), Math.sin(a)];
    controller.update();

    return stickDirection4(controller.getStick());
  };

  assert.equal(tilt(40), "right");
  assert.equal(tilt(48), "right");
  assert.equal(tilt(60), "down");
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
