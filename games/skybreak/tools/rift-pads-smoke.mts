import assert from "node:assert/strict";
import { test } from "node:test";
import { RiftPads } from "../src/rift/pads.ts";
import { RiftTouchButtons } from "../src/rift/touch.ts";

const complete = Promise.resolve("complete" as const);

const controller = (index: number, pressed: number[]) => ({
  axes: [0.25, -0.5, -1, 0.9, 0, 0.72],
  buttons: Array.from({ length: 22 }, (_, key) => ({
    pressed: pressed.includes(key),
    touched: pressed.includes(key),
    value: Number(pressed.includes(key)),
  })),
  connected: true,
  id: `Pad ${index}`,
  index,
  mapping: "standard" as const,
  timestamp: 123,
  vibrationActuator: {
    playEffect: async () => await complete,
    reset: async () => await complete,
  },
});

test("one poll supplies independent controllers with calibration, extra inputs and rumble", () => {
  const first = controller(0, [0, 2, 5, 7, 9, 12, 18]);
  const third = controller(2, [1, 3, 4, 6, 8, 15, 21]);
  const devices = [first, null, third];
  let polls = 0;

  const pads = new RiftPads(() => {
    polls += 1;

    return devices;
  });

  pads.update();
  assert.deepEqual(pads.read(), [first, third]);
  assert.equal(pads.read()[1]?.vibrationActuator, third.vibrationActuator);
  assert.equal(polls, 1);

  devices[0] = { ...first, connected: false };
  pads.update();
  assert.deepEqual(pads.read(), [third]);

  devices[0] = controller(0, [10, 11, 13, 14]);
  devices.length = 1;
  pads.update();
  assert.deepEqual(pads.read(), devices);
});

test("analog trigger travel below the digital threshold does not shield", () => {
  const source = controller(0, []);
  const buttons = [...source.buttons];
  buttons[6] = { pressed: false, touched: true, value: 0.25 };
  const pads = new RiftPads(() => [{ ...source, buttons }]);
  pads.update();
  assert.deepEqual(pads.read()[0]?.buttons[6], buttons[6]);
});

const bits = { A: 1, B: 2, L: 32 };

const touchButtons = () => {
  const buttons = new RiftTouchButtons(Object.keys(bits));
  buttons.layout([
    { k: "A", x: 90, y: 45 },
    { k: "B", x: 100, y: 65 },
    { k: "L", x: 20, y: 35 },
  ]);

  return buttons;
};

test("multi-touch slides and quick taps reach the simulation exactly once", () => {
  const buttons = touchButtons();
  buttons.press(1, "L");
  buttons.press(2, "A");
  buttons.press(2, "B");
  buttons.release(2);
  assert.equal(buttons.read(bits), bits.A + bits.B + bits.L);
  assert.equal(buttons.read(bits), bits.L);
  buttons.release(1);
  assert.equal(buttons.read(bits), 0);
});

test("releasing one finger leaves the other active and reset clears buffered taps", () => {
  const buttons = touchButtons();
  buttons.press(1, "A");
  buttons.press(2, "A");
  assert.equal(buttons.read(bits), bits.A);
  buttons.release(1);
  assert.equal(buttons.read(bits), bits.A);
  buttons.press(3, "B");
  buttons.clear();
  assert.equal(buttons.read(bits), 0);
});

test("touch icons describe both the face label and the bound action", () => {
  const attributes = new Map<string, string>();

  const icon = {
    setAttribute(name: string, value: string) {
      attributes.set(name, value);
    },
  };

  for (const [key, label] of Object.entries({
    A: "A, attack",
    B: "B, special",
    L: "L, shield / dodge",
    R: "R, shield / dodge",
    X: "X, jump",
    Y: "Y, jump",
    Z: "Z, grab",
    start: "Pause",
  })) {
    RiftTouchButtons.label(icon, key);
    assert.equal(attributes.get("role"), "img");
    assert.equal(attributes.get("aria-label"), label);
  }
});
