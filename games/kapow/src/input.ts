import { isCoarsePointer } from "@repo/embed";
import { PhysicalGamepad, attachDomGamepad } from "@vibedgames/gamepad/dom";
import type { DomGamepad } from "@vibedgames/gamepad/dom";

export const IS_TOUCH = isCoarsePointer();

const LEFT = ["KeyA", "ArrowLeft"];
const RIGHT = ["KeyD", "ArrowRight"];
const UP = ["KeyW", "ArrowUp"];
const DOWN = ["KeyS", "ArrowDown"];
const BOMB = new Set(["Space", "KeyJ", "KeyX", "Enter"]);
const GAME_KEYS = new Set([...LEFT, ...RIGHT, ...UP, ...DOWN, ...BOMB]);

/**
 * Keys, a pad, or a thumb: all read as a four-way direction plus a bomb
 * press. The newest direction held wins, so rolling from one key to the next
 * turns at once, the way grid games feel right.
 */
export class Input {
  private readonly keys = new Set<string>();
  private readonly order: string[] = [];
  private readonly touch: DomGamepad;
  private readonly pad = new PhysicalGamepad({ bindings: { bomb: ["a", "b", "x", "y", "rt"] } });
  private bombQueued = false;
  enabled = true;

  constructor() {
    window.addEventListener("keydown", (event) => {
      if (!this.enabled) {
        return;
      }

      if (GAME_KEYS.has(event.code)) {
        event.preventDefault();
      }

      if (BOMB.has(event.code) && !event.repeat) {
        this.bombQueued = true;
      }

      if (!this.keys.has(event.code)) {
        this.order.push(event.code);
      }

      this.keys.add(event.code);
    });
    window.addEventListener("keyup", (event) => {
      this.keys.delete(event.code);
      const i = this.order.indexOf(event.code);

      if (i !== -1) {
        this.order.splice(i, 1);
      }
    });
    window.addEventListener("blur", () => {
      this.clear();
    });
    this.touch = attachDomGamepad({
      buttons: [
        {
          id: "bomb",
          label: "💣",
          position: (v) => ({
            x: v.width - 92 - v.inset.right,
            y: v.height - 100 - v.inset.bottom,
          }),
          radius: 58,
        },
      ],
      render: { tint: "#ffd23c" },
      sticks: [
        {
          id: "move",
          deadZone: 8,
          hint: (v) => ({ x: v.inset.left + 93, y: v.height - v.inset.bottom - 190 }),
          radius: 58,
          region: (point, v) => point.x < v.width * 0.6,
        },
      ],
      visible: "coarse",
    });
  }

  setTouchVisible(visible: boolean) {
    this.touch.setVisible(visible);
  }

  update() {
    this.touch.update();
    this.pad.update();
  }

  clear() {
    this.keys.clear();
    this.order.length = 0;
    this.bombQueued = false;
  }

  /** True on the frame a pad or key asks to start or confirm. */
  confirm() {
    return this.pad.justPressed("bomb") || this.pad.justPressed("start");
  }

  /** The pad's left/right on a menu, once a press. */
  cycle() {
    return (this.pad.justPressed("right") ? 1 : 0) - (this.pad.justPressed("left") ? 1 : 0);
  }

  /** The direction (each -1, 0 or 1, board y down the screen) and whether a bomb was pressed. */
  read() {
    let dx = 0;
    let dy = 0;

    for (let i = this.order.length - 1; i >= 0; i -= 1) {
      const code = this.order[i] ?? "";

      if (LEFT.includes(code)) {
        dx = -1;
      } else if (RIGHT.includes(code)) {
        dx = 1;
      } else if (UP.includes(code)) {
        dy = -1;
      } else if (DOWN.includes(code)) {
        dy = 1;
      } else {
        continue;
      }

      break;
    }

    for (const stick of [this.touch.getStick(), this.pad.getStick()]) {
      if (stick.active && !stick.inDeadZone) {
        const cx = Math.cos(stick.angle);
        const cy = -Math.sin(stick.angle);
        dx = Math.abs(cx) > 0.38 ? Math.sign(cx) : 0;
        dy = Math.abs(cy) > 0.38 ? -Math.sign(cy) : 0;
      }
    }

    const bomb = this.bombQueued || this.pad.justPressed("bomb") || this.touch.justPressed("bomb");
    this.bombQueued = false;

    return { bomb: this.enabled && bomb, dx: this.enabled ? dx : 0, dy: this.enabled ? dy : 0 };
  }
}
