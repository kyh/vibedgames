import { PhysicalGamepad } from "@vibedgames/gamepad";
import type { PadButton } from "@vibedgames/gamepad";

const buttonNames: readonly PadButton[] = [
  "a",
  "b",
  "x",
  "y",
  "lb",
  "rb",
  "lt",
  "rt",
  "select",
  "start",
  "ls",
  "rs",
  "up",
  "down",
  "left",
  "right",
];

const snapshot = (source: Gamepad, pad: PhysicalGamepad) => {
  const left = pad.getStick("left");
  const right = pad.getStick("right");
  const sticks = [left.dx, left.dy, right.dx, right.dy];

  return {
    axes: source.axes.map((axis, index) => sticks[index] ?? axis),
    buttons: source.buttons.map((button, index) => {
      const name = buttonNames[index];

      return name
        ? { pressed: pad.isButtonDown(name), touched: button.touched, value: pad.buttonValue(name) }
        : { pressed: button.pressed, touched: button.touched, value: button.value };
    }),
    connected: pad.connected,
    id: source.id,
    index: source.index,
    mapping: source.mapping,
    timestamp: source.timestamp,
    vibrationActuator: source.vibrationActuator,
  };
};

const browserPads = () => {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    return [];
  }
};

/**
 * Sample each controller once per frame. Keep the browser's digital press
 * threshold, raw analog values and button indices for Rift's calibration,
 * custom mappings, adapter profiles and split Joy-Cons.
 */
export class RiftPads {
  private readonly poll: () => readonly (Gamepad | null)[];
  private readonly readers = new Map<number, PhysicalGamepad>();
  private devices: readonly (Gamepad | null)[] = [];
  private frame: Gamepad[] = [];

  constructor(poll: () => readonly (Gamepad | null)[] = browserPads) {
    this.poll = poll;
  }

  update() {
    this.devices = this.poll();
    this.frame = [];

    for (const [slot, reader] of this.readers) {
      if (this.devices[slot]?.connected !== true) {
        reader.destroy();
        this.readers.delete(slot);
      }
    }

    for (const [slot, source] of this.devices.entries()) {
      if (source?.connected !== true) {
        continue;
      }

      let reader = this.readers.get(slot);

      if (!reader) {
        reader = new PhysicalGamepad({
          poll: () => [this.devices[slot] ?? null],
          triggerThreshold: 1,
        });
        this.readers.set(slot, reader);
      }

      reader.update();
      this.frame.push(snapshot(source, reader));
    }
  }

  read() {
    return this.frame;
  }
}

export const controllers = new RiftPads();
