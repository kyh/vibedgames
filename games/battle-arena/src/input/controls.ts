import { pauseGame } from "@repo/embed";
import { PhysicalGamepad } from "@vibedgames/gamepad";
import type { AbilityKey } from "../sim/types.ts";

const MOUSE_SENS = 0.0028;
const PITCH_MIN = -1;
const PITCH_MAX = 0.7;
const PAD_YAW_SPEED = Math.PI;
const PAD_PITCH_SPEED = Math.PI / 2;

const ABILITY_BY_CODE = new Map<string, AbilityKey>([
  ["Digit1", "Q"],
  ["Numpad1", "Q"],
  ["Digit2", "W"],
  ["Numpad2", "W"],
  ["Digit3", "E"],
  ["Numpad3", "E"],
  ["Digit4", "R"],
  ["Numpad4", "R"],
]);

const ITEM_BY_CODE = new Map<string, number>([
  ["Digit5", 0],
  ["Digit6", 1],
  ["Digit7", 2],
  ["Digit8", 3],
  ["Digit9", 4],
  ["Digit0", 5],
]);

export type MenuStep = "left" | "right" | "up" | "down" | "confirm";

const MENU_STEP = new Map<string, MenuStep>([
  ["ArrowDown", "down"],
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
  ["ArrowUp", "up"],
  ["Enter", "confirm"],
  ["NumpadEnter", "confirm"],
]);

const PAD_MENU_STEP = [
  ["a", "confirm"],
  ["down", "down"],
  ["left", "left"],
  ["right", "right"],
  ["up", "up"],
] as const;

const PAD_ITEM = ["up", "right", "down", "left", "lt"] as const;

const swallowEvent = (e: Event) => {
  e.preventDefault();
};

export class Controls {
  private readonly keys = new Set<string>();
  private abilityQueue: AbilityKey[] = [];
  private itemQueue: number[] = [];
  private menuQueue: MenuStep[] = [];
  private buyPressed = false;
  private guidePressed = false;
  private jumpPressed = false;
  private dashPressed = false;
  private yaw = 0;
  private pitch = 0;
  private lmb = false;
  private lmbEdge = false;
  private hadInput = false;
  private readonly pad = new PhysicalGamepad();
  private padFwd = 0;
  private padStrafe = 0;
  private padAttack = false;
  private uiMode = false;

  /** True while an in-match menu takes the arrow keys, Enter and the D-pad. */
  menuKeys = false;

  private padItems: number[] = [];
  private byMouse = window.matchMedia("(pointer: fine)").matches;

  private readonly canvas: HTMLElement;
  private readonly absoluteAim: boolean;

  /** `absoluteAim` is how the playtest harness steers: its synthetic mouse
   *  events carry a position but no movementX, so a relative look never turns.
   *  Under it an untrusted pointer's x IS the heading (screen centre = yaw 0,
   *  one full width = one full turn); a real mouse still steers by motion. */
  constructor(canvas: HTMLElement, opts: { absoluteAim?: boolean } = {}) {
    this.canvas = canvas;
    this.absoluteAim = opts.absoluteAim ?? false;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("mousemove", this.onMouseMove);
    this.canvas.addEventListener("mousedown", this.onMouseDown);
    window.addEventListener("mouseup", this.onMouseUp);
    window.addEventListener("blur", this.onBlur);
    window.addEventListener("pointerdown", this.onPointerDown, { capture: true });
    document.addEventListener("pointerlockchange", this.onLockChange);
    window.addEventListener("contextmenu", swallowEvent);
  }

  private get locked() {
    return document.pointerLockElement === this.canvas;
  }

  /** A mouse player whose cursor is still free: aiming starts with a click. */
  get needsClick() {
    return this.byMouse && !this.uiMode && !this.locked;
  }

  /** Request pointer lock (call from a user gesture). Safe if already locked.
   *  Newer browsers return a Promise that rejects when the request is invalid
   *  (e.g. not a trusted gesture, or an embedded document) — swallow both the
   *  sync throw and the async rejection so it never surfaces as an error. */
  lockPointer() {
    if (this.locked || this.uiMode || !this.byMouse) {
      return;
    }

    void this.requestLock();
  }

  private async requestLock() {
    await this.canvas.requestPointerLock().catch(() => null);
  }

  /** Flip between MOUSE mode (free cursor for menus) and ACTION mode.
   *  Turning action mode back on attempts an immediate relock — valid while the
   *  triggering gesture's transient activation lasts; if the browser refuses,
   *  the next canvas click relocks (the familiar FPS pattern). */
  setMouseMode(on: boolean) {
    if (this.uiMode === on) {
      return;
    }

    this.uiMode = on;
    document.body.classList.toggle("ba-mouse-mode", on);

    if (on) {
      this.lmb = false;
      this.lmbEdge = false;

      if (this.locked) {
        document.exitPointerLock();
      }
    } else {
      this.lockPointer();
    }
  }

  get inMouseMode() {
    return this.uiMode;
  }

  /** Touch look stick: fold a deflection (unit-clamped, y-down screen axes)
   *  into yaw/pitch at the same rates as the physical pad's right stick.
   *  MOUSE-mode guarded like every other look path (menus own the pointer). */
  applyStickLook(dx: number, dy: number, dt: number) {
    if (this.uiMode || (dx === 0 && dy === 0)) {
      return;
    }

    this.yaw -= dx * dt * PAD_YAW_SPEED;
    this.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this.pitch - dy * dt * PAD_PITCH_SPEED));
    this.hadInput = true;
  }

  /** Poll the physical gamepad and fold it into the keyboard/mouse fields.
   *  Call once per frame, before the frame's reads (works without pointer
   *  lock — pad look integrates yaw/pitch directly, dt-scaled). */
  update(dt: number) {
    this.pad.update();
    this.padFwd = 0;
    this.padStrafe = 0;
    this.padAttack = false;

    if (!this.pad.connected) {
      return;
    }

    const move = this.pad.getStick("left");

    if (!move.inDeadZone && move.distance > 0) {
      const scale = move.magnitude / move.distance;
      this.padStrafe = move.dx * scale;
      this.padFwd = -move.dy * scale;
      this.hadInput = true;
    }

    if (!this.uiMode) {
      const look = this.pad.getStick("right");

      if (!look.inDeadZone && look.distance > 0) {
        const scale = (look.magnitude / look.distance) * dt;
        this.yaw -= look.dx * scale * PAD_YAW_SPEED;
        this.pitch = Math.max(
          PITCH_MIN,
          Math.min(PITCH_MAX, this.pitch - look.dy * scale * PAD_PITCH_SPEED),
        );
        this.hadInput = true;
      }

      this.padAttack = this.pad.isButtonDown("rt");

      if (this.pad.justPressed("rt")) {
        this.lmbEdge = true;
        this.hadInput = true;
      }
    }

    if (this.menuKeys) {
      this.readMenuPad();
    } else {
      this.readActionPad();
    }
  }

  private readMenuPad() {
    for (const [button, step] of PAD_MENU_STEP) {
      if (this.pad.justPressed(button)) {
        this.menuQueue.push(step);
      }
    }

    if (this.pad.justPressed("b") || this.pad.justPressed("select")) {
      this.buyPressed = true;
    }
  }

  private readActionPad() {
    if (this.pad.justPressed("a")) {
      this.jumpPressed = true;
    }

    if (this.pad.justPressed("b")) {
      this.dashPressed = true;
    }

    if (this.pad.justPressed("x")) {
      this.abilityQueue.push("Q");
    }

    if (this.pad.justPressed("y")) {
      this.abilityQueue.push("W");
    }

    if (this.pad.justPressed("lb")) {
      this.abilityQueue.push("E");
    }

    if (this.pad.justPressed("rb")) {
      this.abilityQueue.push("R");
    }

    if (this.pad.justPressed("select")) {
      this.buyPressed = true;
    }

    for (const [n, button] of PAD_ITEM.entries()) {
      if (this.pad.justPressed(button)) {
        this.padItems.push(n);
      }
    }

    if (this.pad.justPressed("start")) {
      pauseGame();
    }

    if (this.pad.justPressed("ls")) {
      this.guidePressed = true;
    }
  }

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const { code } = e;

    if (this.menuKeys) {
      const step = MENU_STEP.get(code);

      if (code === "Escape") {
        this.buyPressed = true;

        return;
      }

      if (step) {
        e.preventDefault();
        this.menuQueue.push(step);

        return;
      }
    }

    if (e.repeat) {
      return;
    }

    this.keys.add(code);
    this.hadInput = true;
    const ability = ABILITY_BY_CODE.get(code);
    const item = ITEM_BY_CODE.get(code);

    if (ability) {
      this.abilityQueue.push(ability);
    } else if (item !== undefined) {
      this.itemQueue.push(item);
    } else if (code === "KeyB") {
      this.buyPressed = true;
    } else if (code === "KeyH") {
      this.guidePressed = true;
    } else if (code === "Space") {
      this.jumpPressed = true;
      e.preventDefault();
    } else if (code === "ShiftLeft" || code === "ShiftRight") {
      this.dashPressed = true;
    } else if (code === "Tab" && !this.uiMode) {
      e.preventDefault();
    }
  };

  private readonly onPointerDown = (e: PointerEvent) => {
    this.byMouse = e.pointerType === "mouse";
  };

  private readonly onLockChange = () => {
    if (!this.locked && !this.uiMode) {
      pauseGame();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private readonly onMouseMove = (e: MouseEvent) => {
    if (this.uiMode) {
      return;
    }

    if (this.absoluteAim && !e.isTrusted) {
      this.yaw = (0.5 - e.clientX / window.innerWidth) * Math.PI * 2;
      this.hadInput = true;

      return;
    }

    this.yaw -= e.movementX * MOUSE_SENS;
    this.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this.pitch - e.movementY * MOUSE_SENS));
    this.hadInput = true;
  };

  private readonly onMouseDown = (e: MouseEvent) => {
    if (this.uiMode) {
      return;
    }

    this.lockPointer();

    if (e.button === 0) {
      this.lmb = true;
      this.lmbEdge = true;
      this.hadInput = true;
    }
  };

  private readonly onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.lmb = false;
    }
  };

  private readonly onBlur = () => {
    this.keys.clear();
    this.lmb = false;
    this.lmbEdge = false;
  };

  /** Camera-relative move axes: forward (+W/-S), strafe (+D/-A). The scene
   *  composes these with the facing direction. */
  moveAxes() {
    let fwd = this.padFwd;
    let strafe = this.padStrafe;

    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) {
      fwd += 1;
    }

    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) {
      fwd -= 1;
    }

    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) {
      strafe += 1;
    }

    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) {
      strafe -= 1;
    }

    return { fwd, strafe };
  }

  /** Current heading (radians). aim = (sin yaw, cos yaw) on the ground plane. */
  aimYaw() {
    return this.yaw;
  }

  /** Current view tilt (radians; >0 looks up). Camera-only — aim stays planar. */
  aimPitch() {
    return this.pitch;
  }

  /** Seed the heading once (e.g. to the hero's spawn facing) so the view
   *  doesn't snap on the first frame. */
  setYaw(y: number) {
    this.yaw = y;
  }

  attackDown() {
    return this.lmb || this.padAttack;
  }

  /** Edge-triggered LMB press. Distinguishes an airborne click (→ JUMP ability)
   *  from the held basic attack; drained every frame so a grounded click never
   *  lingers to fire a jump-strike on the next hop. */
  consumeAttackEdge() {
    const e = this.lmbEdge;
    this.lmbEdge = false;

    return e;
  }

  /** Edge-triggered Shift (cast the hero's DASH ability). */
  consumeDash() {
    const d = this.dashPressed;
    this.dashPressed = false;

    return d;
  }

  /** Drain queued ability presses (edge-triggered). */
  consumeAbilities() {
    const out = this.abilityQueue;
    this.abilityQueue = [];

    return out;
  }

  /** Drain queued item-belt presses (slot indices). */
  consumeItems() {
    const out = this.itemQueue;
    this.itemQueue = [];

    return out;
  }

  /** Drain D-pad and left-trigger item presses, as places among the items that do something. */
  consumePadItems() {
    const out = this.padItems;
    this.padItems = [];

    return out;
  }

  /** Drain the moves a player made through an open menu, by key or pad. */
  consumeMenu() {
    const out = this.menuQueue;
    this.menuQueue = [];

    return out;
  }

  consumeBuy() {
    const b = this.buyPressed;
    this.buyPressed = false;

    return b;
  }

  /** Edge-triggered Space (jump/hop). */
  consumeJump() {
    const j = this.jumpPressed;
    this.jumpPressed = false;

    return j;
  }

  scoreHeld() {
    return this.keys.has("Tab") || this.pad.isButtonDown("rs");
  }

  consumedAnyInput() {
    return this.hadInput;
  }

  consumeGuide() {
    const pressed = this.guidePressed;
    this.guidePressed = false;

    return pressed;
  }

  /** Release remembered input at pause/transport boundaries. Sample both pad
   * buffers so a held button cannot become a fresh press after resuming. */
  resetInput() {
    this.keys.clear();
    this.abilityQueue = [];
    this.itemQueue = [];
    this.menuQueue = [];
    this.buyPressed = false;
    this.guidePressed = false;
    this.jumpPressed = false;
    this.dashPressed = false;
    this.lmb = false;
    this.lmbEdge = false;
    this.padFwd = 0;
    this.padStrafe = 0;
    this.padAttack = false;
    this.pad.update();
    this.pad.update();
  }

  dispose() {
    this.pad.destroy();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("mousemove", this.onMouseMove);
    this.canvas.removeEventListener("mousedown", this.onMouseDown);
    window.removeEventListener("mouseup", this.onMouseUp);
    window.removeEventListener("blur", this.onBlur);
    window.removeEventListener("pointerdown", this.onPointerDown, { capture: true });
    document.removeEventListener("pointerlockchange", this.onLockChange);
    window.removeEventListener("contextmenu", swallowEvent);
  }
}
