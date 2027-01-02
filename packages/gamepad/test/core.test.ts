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
    sticks: [{ deadZone: 8, id: "move", knobRadius: 14, radius: 40, region }],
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

const stickPad = (stick: Partial<StickOptions> = {}) => {
  const gamepad = new VirtualGamepad({ sticks: [{ id: "move", ...stick }] });
  gamepad.setViewport(SCREEN.width, SCREEN.height, { bottom: 20, left: 40, right: 0, top: 0 });

  return gamepad;
};

test("the base stays where the thumb landed, even past its edge", () => {
  const gamepad = stickPad();
  gamepad.pointerDown(1, 200, 200);
  gamepad.pointerMove(1, 350, 200);
  assert.equal(gamepad.getStick().anchorX, 200);
  assert.equal(gamepad.getStick().magnitude, 1);
  assert.equal(gamepad.getStickLayout()[0]?.x, 200);
  assert.equal(gamepad.getStickLayout()[0]?.knobX, 264);
});

test("the stick hints at itself until it is first dragged, then shows only under a thumb", () => {
  const gamepad = stickPad({ radius: 50 });
  const [hint] = gamepad.getStickLayout();
  assert.equal(hint?.active, false);
  assert.deepEqual({ x: hint?.x, y: hint?.y }, { x: 120, y: 290 });

  gamepad.pointerDown(1, 300, 200);
  gamepad.pointerUp(1);
  assert.equal(gamepad.getStickLayout()[0]?.active, false);

  gamepad.pointerDown(2, 300, 200);
  gamepad.pointerMove(2, 330, 200);
  const [held] = gamepad.getStickLayout();
  assert.equal(held?.active, true);
  assert.equal(held?.x, 300);
  gamepad.pointerUp(2);
  assert.deepEqual(gamepad.getStickLayout(), []);
});

test("the hint can be moved or turned off", () => {
  assert.deepEqual(stickPad({ hint: false }).getStickLayout(), []);
  assert.deepEqual(stickPad({ hint: () => null }).getStickLayout(), []);
  assert.deepEqual(stickPad({ region: ({ x }) => x > 422 }).getStickLayout(), []);
  assert.equal(
    stickPad({ hint: ({ width }) => ({ x: width / 2, y: 90 }) }).getStickLayout()[0]?.x,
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

const half = SCREEN.width / 2;

const sticksPad = (...sticks: StickOptions[]) => {
  const gamepad = new VirtualGamepad({ buttons: [{ id: "rest" }], sticks });
  gamepad.setViewport(SCREEN.width, SCREEN.height);

  return gamepad;
};

test("a game can list as many sticks as it wants, each with its own finger", () => {
  const gamepad = sticksPad({ id: "one" }, { id: "two" }, { id: "three" });
  gamepad.pointerDown(1, 700, 100);
  gamepad.pointerDown(2, 100, 300);
  gamepad.pointerDown(3, 400, 200);
  gamepad.pointerDown(4, 500, 200);
  gamepad.pointerMove(2, 100, 240);
  gamepad.pointerMove(3, 440, 200);
  assert.equal(gamepad.getStick().anchorX, 700);
  assert.equal(gamepad.getStick("one").inDeadZone, true);
  assert.equal(gamepad.getStick("two").dy, -60);
  assert.equal(gamepad.getStick("three").dx, 40);
  assert.equal(gamepad.isButtonDown("rest"), true);
  assert.deepEqual(
    gamepad.getStickLayout().map((s) => s.id),
    ["one", "two", "three"],
  );
  gamepad.pointerUp(1);
  gamepad.pointerDown(5, 50, 50);
  assert.equal(gamepad.getStick("one").anchorX, 50);
});

test("each touch goes to the first free stick whose region holds it", () => {
  const gamepad = sticksPad(
    { id: "aim", region: ({ x }) => x < half },
    { id: "move", region: ({ x }) => x >= half },
  );

  gamepad.pointerDown(1, 600, 200);
  gamepad.pointerDown(2, 100, 200);
  gamepad.pointerDown(3, 120, 200);
  assert.equal(gamepad.getStick("move").anchorX, 600);
  assert.equal(gamepad.getStick("aim").anchorX, 100);
  assert.equal(gamepad.isButtonDown("rest"), true);
});

test("a pad can have no sticks, and an unknown stick reads idle", () => {
  const gamepad = sticksPad();
  gamepad.pointerDown(1, 100, 200);
  assert.equal(gamepad.getStick().active, false);
  assert.equal(gamepad.getStick("nope").active, false);
  assert.equal(gamepad.releasedStick("nope"), null);
  assert.equal(gamepad.isButtonDown("rest"), true);
});

test("a stick with a position stays there and measures from where the finger landed", () => {
  const gamepad = sticksPad({
    baseRadius: 50,
    id: "cast",
    position: ({ width }) => ({ x: width - 100, y: 300 }),
    radius: 70,
  });

  assert.equal(gamepad.getStickLayout()[0]?.active, false);
  gamepad.pointerDown(1, 690, 300);
  assert.equal(gamepad.getStick("cast").active, false);
  gamepad.pointerDown(2, 764, 300);
  assert.equal(gamepad.getStick("cast").inDeadZone, true);
  gamepad.pointerMove(2, 764, 100);
  const [layout] = gamepad.getStickLayout();
  assert.deepEqual([layout?.x, layout?.y], [744, 300]);
  assert.deepEqual([layout?.knobX, layout?.knobY], [744, 230]);
  assert.equal(layout?.baseRadius, 50);
  gamepad.pointerUp(2);
  assert.equal(gamepad.getStickLayout()[0]?.knobY, 300);
});

test("lifting a finger reports the drag once, on the next frame only", () => {
  const gamepad = stickPad();
  gamepad.pointerDown(1, 500, 220);
  gamepad.pointerMove(1, 530, 220);
  gamepad.pointerUp(1);
  assert.equal(gamepad.getStick().active, false);
  gamepad.nextFrame();
  assert.equal(gamepad.releasedStick()?.dx, 30);
  assert.equal(gamepad.releasedStick("move")?.dragged, true);
  gamepad.nextFrame();
  assert.equal(gamepad.releasedStick(), null);
});

test("a release tells a tap from a drag that came back", () => {
  const gamepad = stickPad();
  gamepad.pointerDown(1, 500, 220);
  gamepad.pointerMove(1, 503, 220);
  gamepad.pointerUp(1);
  gamepad.nextFrame();
  assert.equal(gamepad.releasedStick()?.dragged, false);

  gamepad.pointerDown(1, 500, 220);
  gamepad.pointerMove(1, 560, 220);
  gamepad.pointerMove(1, 503, 220);
  gamepad.pointerUp(1);
  gamepad.nextFrame();
  assert.equal(gamepad.releasedStick()?.dragged, true);
  assert.equal(gamepad.releasedStick()?.inDeadZone, true);
});

test("a cancelled touch and a reset report no release", () => {
  const gamepad = stickPad();
  gamepad.pointerDown(1, 500, 220);
  gamepad.pointerMove(1, 560, 220);
  gamepad.pointerCancel(1);
  gamepad.nextFrame();
  assert.equal(gamepad.releasedStick(), null);
  assert.equal(gamepad.getStick().travelX, 0);

  gamepad.pointerDown(1, 500, 220);
  gamepad.pointerMove(1, 560, 220);
  gamepad.pointerUp(1);
  gamepad.reset();
  gamepad.nextFrame();
  assert.equal(gamepad.releasedStick(), null);
});

test("travel is the finger's movement since the last frame, for turning a camera", () => {
  const gamepad = stickPad();
  gamepad.pointerDown(1, 500, 220);
  gamepad.pointerMove(1, 520, 220);
  gamepad.pointerMove(1, 530, 215);
  gamepad.nextFrame();
  assert.deepEqual([gamepad.getStick().travelX, gamepad.getStick().travelY], [30, -5]);
  gamepad.nextFrame();
  assert.equal(gamepad.getStick().travelX, 0);
  assert.equal(gamepad.getStick().dx, 30);
  gamepad.pointerMove(1, 534, 215);
  gamepad.pointerUp(1);
  gamepad.nextFrame();
  assert.equal(gamepad.getStick().active, false);
  assert.equal(gamepad.getStick().travelX, 4);
});

test("scale grows every size of a stick together", () => {
  const gamepad = stickPad({ deadZone: 10, knobRadius: 20, radius: 50, scale: () => 2 });
  gamepad.pointerDown(1, 300, 200);
  gamepad.pointerMove(1, 315, 200);
  assert.equal(gamepad.getStick().inDeadZone, true);
  gamepad.pointerMove(1, 400, 200);
  assert.equal(gamepad.getStick().magnitude, 1);
  const [layout] = gamepad.getStickLayout();
  assert.deepEqual([layout?.radius, layout?.baseRadius, layout?.knobRadius], [100, 100, 40]);
});
