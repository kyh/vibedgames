import type { Fighter } from "./state.ts";

/** Where the player looks. `ease` is how far the picture still trails a jump of `range`. */
export const sight = { yaw: 0, range: 10, focus: false, ease: 0 };

const reachTo = (range: number) => {
  const next = Math.max(1, Math.min(26, range));
  sight.ease += sight.range - next;
  sight.range = next;
};

/** Brings the aim in to `range`, and lets the picture follow. */
export const pullIn = (range: number) => {
  reachTo(Math.min(sight.range, range));
};

export const settleSight = (dt: number) => {
  sight.ease *= Math.exp(-16 * dt);
};

export const aimAt = (a: Fighter) => ({
  x: a.x + Math.sin(sight.yaw) * sight.range,
  z: a.z - Math.cos(sight.yaw) * sight.range,
});

const turn = (dx: number, dy: number) => {
  sight.yaw += dx;
  sight.range = Math.max(1, Math.min(26, sight.range - dy));
};

export const lookKeys = (keys: Record<string, boolean>, dt: number) => {
  const axis = (a: string, b: string) => Number(Boolean(keys[a])) - Number(Boolean(keys[b]));
  turn(axis("ArrowRight", "ArrowLeft") * dt * 2.9, axis("ArrowDown", "ArrowUp") * dt * 14);
};

/** The right stick turns and sets the range, at the arrow keys' speed. */
export const lookStick = (x: number, y: number, dt: number) => {
  turn(x * dt * 2.9, y * dt * 14);
};

/** A finger dragging the right half of the screen, by how far it moved. */
export const lookDrag = (x: number, y: number) => {
  turn((x * 6) / innerHeight, (y * 31) / innerHeight);
};

export const resetSight = (a: Fighter) => {
  sight.yaw = Math.atan2(a.fx, -a.fz);
  sight.range = 10;
};

let asked = false;

export const freePointer = () => {
  sight.focus = false;

  if (document.pointerLockElement) {
    asked = true;
    document.exitPointerLock();
  }
};

export interface MouseHandlers {
  press: (button: number) => void;
  release: (button: number) => void;
  /** The browser kept an Escape for itself, to let go of the mouse. */
  escape: () => void;
}

/** Mouse events, since a second button held with the first sends no pointer event of its own. */
export const bindAim = (canvas: HTMLElement, active: () => boolean, on: MouseHandlers) => {
  let tracking = false;
  let touched = false;

  const capture = async () => {
    try {
      await canvas.requestPointerLock();
    } catch {
      canvas.style.cursor = "none";
    }
  };

  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });
  canvas.addEventListener("pointerdown", (e) => {
    touched = e.pointerType !== "mouse";
  });
  canvas.addEventListener("mousedown", (e) => {
    if (!active() || touched) {
      return;
    }

    if (e.button === 2) {
      sight.focus = true;
    }

    if (!document.pointerLockElement && "requestPointerLock" in canvas) {
      void capture();
    }

    on.press(e.button);
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button === 2) {
      sight.focus = false;
    }

    on.release(e.button);
  });
  document.addEventListener("pointerlockchange", () => {
    const wanted = asked;
    asked = false;

    if (!document.pointerLockElement && !wanted && active()) {
      sight.focus = false;
      on.escape();
    }
  });
  canvas.addEventListener("mouseleave", () => {
    tracking = false;
  });
  canvas.addEventListener("mousemove", (e) => {
    if (active() && (tracking || document.pointerLockElement === canvas)) {
      const speed = sight.focus ? 0.0018 : 0.0038;
      turn(e.movementX * speed, e.movementY * speed * 11);
    }

    tracking = active();
  });
  canvas.addEventListener("wheel", (e) => {
    if (active()) {
      reachTo(sight.range - Math.sign(e.deltaY) * 1.25);
    }
  });
};
