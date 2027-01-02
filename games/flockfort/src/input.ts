import { isCoarsePointer } from "@repo/embed";
import { PhysicalGamepad, attachDomGamepad } from "@vibedgames/gamepad/dom";
import type { DomGamepad } from "@vibedgames/gamepad/dom";

export const IS_TOUCH = isCoarsePointer();

const LEFT = ["KeyA", "ArrowLeft"];
const RIGHT = ["KeyD", "ArrowRight"];
const UP = ["KeyW", "ArrowUp"];
const DOWN = ["KeyS", "ArrowDown"];

const GAME_KEYS = new Set([
  ...LEFT,
  ...RIGHT,
  ...UP,
  ...DOWN,
  "Space",
  "KeyQ",
  "KeyE",
  "KeyC",
  "KeyR",
  "KeyX",
  "KeyF",
]);

const TAP_MS = 230;
const TAP_SLOP = 12;

/** `power0` to `power3`: a sheep's brace, or a wolf's three abilities and its ultimate. */
export type Command = "leap" | "remove" | `power${0 | 1 | 2 | 3}` | `learn${0 | 1 | 2 | 3}`;

const COMMANDS = new Map<string, Command>([
  ["Space", "leap"],
  ["KeyQ", "power0"],
  ["KeyE", "power1"],
  ["KeyC", "power2"],
  ["KeyR", "power3"],
  ["KeyX", "remove"],
]);

const LESSONS = new Map<string, Command>([
  ["KeyQ", "learn0"],
  ["KeyE", "learn1"],
  ["KeyC", "learn2"],
  ["KeyR", "learn3"],
]);

/** Keys and mouse, a pad, or two thumbs, read as one: a walk, an aim, a press and commands. */
export class Input {
  private readonly keys = new Set<string>();
  private readonly touch: DomGamepad;
  private readonly pad = new PhysicalGamepad({
    bindings: {
      act: ["a", "rt"],
      leap: ["b", "rb"],
      next: ["right"],
      power0: ["x"],
      power1: ["y"],
      power2: ["lb"],
      power3: ["lt"],
      prev: ["left"],
      remove: ["down"],
    },
  });
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private readonly downs = new Map<number, { x: number; y: number; at: number }>();
  private readonly taps: { x: number; y: number }[] = [];
  private readonly picks: number[] = [];
  private readonly commands: Command[] = [];
  private clicks = 0;
  private held = false;
  private entered = false;
  readonly mouse = { x: 0, y: 0, used: false };
  enabled = true;

  constructor(surface: HTMLElement) {
    window.addEventListener("keydown", (event) => {
      if (!this.enabled || event.target instanceof HTMLInputElement) {
        return;
      }

      if (GAME_KEYS.has(event.code)) {
        event.preventDefault();
      }

      if (!event.repeat) {
        const digit = /^(?:Digit|Numpad)(?<n>[1-9])$/u.exec(event.code)?.groups?.n;
        const command = (event.shiftKey ? LESSONS : COMMANDS).get(event.code);

        if (digit !== undefined) {
          this.picks.push(Number(digit) - 1);
        }

        if (command) {
          this.commands.push(command);
        }

        this.entered ||= event.code === "Enter";

        if (event.code === "KeyF") {
          this.clicks += 1;
        }
      }

      this.keys.add(event.code);
    });
    window.addEventListener("keyup", (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener("blur", () => {
      this.clear();
    });
    window.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "touch") {
        Object.assign(this.mouse, { used: true, x: event.clientX, y: event.clientY });
      } else if (this.fingers.has(event.pointerId)) {
        this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      }
    });
    surface.addEventListener("pointerdown", (event) => {
      if (!this.enabled) {
        return;
      }

      if (event.pointerType === "touch") {
        this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });

        if (this.fingers.size === 1) {
          this.downs.set(event.pointerId, {
            at: event.timeStamp,
            x: event.clientX,
            y: event.clientY,
          });
        }
      } else if (event.button === 0) {
        Object.assign(this.mouse, { used: true, x: event.clientX, y: event.clientY });
        this.clicks += 1;
        this.held = true;
      }
    });

    for (const type of ["pointerup", "pointercancel"] as const) {
      window.addEventListener(type, (event) => {
        this.lift(event);

        if (event.pointerType !== "touch") {
          this.held = false;
        }
      });
    }

    this.touch = attachDomGamepad({
      buttons: [{ id: "tap" }],
      render: { tint: "#fff3d6" },
      sticks: [{ id: "move", deadZone: 8, hint: false, radius: 54 }],
    });
  }

  private lift(event: PointerEvent) {
    const down = this.downs.get(event.pointerId);
    const at = { x: event.clientX, y: event.clientY };

    if (
      down &&
      this.enabled &&
      event.type === "pointerup" &&
      event.timeStamp - down.at < TAP_MS &&
      Math.hypot(at.x - down.x, at.y - down.y) < TAP_SLOP
    ) {
      this.taps.push(at);
    }

    this.downs.delete(event.pointerId);
    this.fingers.delete(event.pointerId);
  }

  setTouchVisible(visible: boolean) {
    this.touch.setVisible(visible);
  }

  update() {
    this.touch.update();
    this.pad.update();

    for (const id of ["leap", "remove", "power0", "power1", "power2", "power3"] as const) {
      if (this.pad.justPressed(id)) {
        this.commands.push(id);
      }
    }
  }

  clear() {
    this.keys.clear();
    this.fingers.clear();
    this.downs.clear();
    this.taps.length = 0;
    this.commands.length = 0;
    this.picks.length = 0;
    this.clicks = 0;
    this.held = false;
    this.entered = false;
  }

  confirm() {
    return this.pad.justPressed("act") || this.pad.justPressed("start");
  }

  command(id: Command) {
    this.commands.push(id);
  }

  pick(slot: number) {
    this.picks.push(slot);
  }

  private tapPoint() {
    const stick = this.touch.getStick();
    let far: { x: number; y: number } | null = null;
    let most = -1;

    for (const p of this.fingers.values()) {
      const d = Math.hypot(p.x - stick.anchorX - stick.dx, p.y - stick.anchorY - stick.dy);

      if (d > most) {
        far = p;
        most = d;
      }
    }

    return far;
  }

  private walk() {
    const has = (codes: string[]) => codes.some((code) => this.keys.has(code));

    for (const stick of [this.touch.getStick(), this.pad.getStick()]) {
      if (stick.active && !stick.inDeadZone) {
        return { dx: Math.cos(stick.angle), dy: Math.sin(stick.angle) };
      }
    }

    return {
      dx: Number(has(RIGHT)) - Number(has(LEFT)),
      dy: Number(has(DOWN)) - Number(has(UP)),
    };
  }

  read() {
    const tapped = this.taps.shift();
    const tapping = this.touch.isButtonDown("tap");
    const point = tapping ? this.tapPoint() : (tapped ?? null);
    const mouse = this.mouse.used && !this.touch.isTouch ? this.mouse : null;
    const presses = [this.touch.justPressed("tap"), this.pad.justPressed("act")];
    const fresh = this.clicks > 0 || tapped !== undefined || presses.includes(true);
    const holds = [this.held, tapping, this.keys.has("KeyF"), this.pad.isButtonDown("act")];
    const cycle = Number(this.pad.justPressed("next")) - Number(this.pad.justPressed("prev"));
    const skip = this.entered;
    this.clicks = 0;
    this.entered = false;

    if (!this.enabled) {
      return {
        act: false,
        aim: null,
        commands: [],
        cycle: 0,
        dx: 0,
        dy: 0,
        fresh: false,
        picks: [],
        skip: false,
      };
    }

    return {
      ...this.walk(),
      act: fresh || holds.includes(true),
      aim: point ?? mouse,
      commands: this.commands.splice(0),
      cycle,
      fresh,
      picks: this.picks.splice(0),
      skip,
    };
  }
}
