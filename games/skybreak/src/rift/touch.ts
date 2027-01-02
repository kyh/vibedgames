import { VirtualGamepad } from "@vibedgames/gamepad";
import type { Vec2 } from "@vibedgames/gamepad";

import { CONTROLS } from "../controls.ts";

const actions = new Map<string, string>();

for (const { action, input, method } of CONTROLS) {
  if (method === "touch") {
    for (const key of input.split(" / ")) {
      actions.set(key, action);
    }
  }
}

interface Target extends Vec2 {
  k: string;
}

/**
 * Rift's elliptical buttons can overlap and fingers may slide between them.
 * Route each resolved hit to its button's center and let VirtualGamepad track
 * held fingers and taps between simulation ticks. The two analog sticks keep
 * their calibrated fixed / floating anchors and edge compensation.
 */
export class RiftTouchButtons {
  private readonly pad: VirtualGamepad;
  private readonly targets = new Map<string, Vec2>();
  private readonly names: readonly string[];

  constructor(names: readonly string[]) {
    this.names = names;
    this.pad = new VirtualGamepad({
      buttons: names.map((id) => ({
        id,
        position: () => this.targets.get(id) ?? { x: -1, y: -1 },
        radius: 0,
      })),
    });
  }

  static label(icon: Pick<Element, "setAttribute">, button: string) {
    const pause = button === "start";
    const action = actions.get(pause ? "Pause icon" : button) ?? button;
    icon.setAttribute("role", "img");
    icon.setAttribute(
      "aria-label",
      pause ? action.charAt(0).toUpperCase() + action.slice(1) : `${button}, ${action}`,
    );
  }

  layout(buttons: readonly Target[]) {
    this.targets.clear();

    for (const button of buttons) {
      this.targets.set(button.k, button);
    }
  }

  press(pointer: number, button: string) {
    this.release(pointer);
    const target = this.targets.get(button);

    if (target) {
      this.pad.pointerDown(pointer, target.x, target.y);
    }
  }

  release(pointer: number) {
    this.pad.pointerUp(pointer);
  }

  clear() {
    this.pad.reset();
    this.pad.nextFrame();
  }

  read(bits: Readonly<Record<string, number>>) {
    this.pad.nextFrame();
    let mask = 0;

    for (const button of this.names) {
      if (this.pad.isButtonDown(button) || this.pad.justPressed(button)) {
        mask += bits[button] ?? 0;
      }
    }

    return mask;
  }
}
