import type { Fighter } from "./state.ts";

export const sight = { yaw: 0, range: 10, focus: false };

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

export const freePointer = () => {
  sight.focus = false;

  if (document.pointerLockElement) {
    document.exitPointerLock();
  }
};

export const bindAim = (canvas: HTMLElement, active: () => boolean) => {
  let tracking = false;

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
    if (!active() || e.pointerType !== "mouse") {
      return;
    }

    if (e.button === 2) {
      sight.focus = true;
    }

    if (!document.pointerLockElement && "requestPointerLock" in canvas) {
      void capture();
    }
  });
  window.addEventListener("pointerup", (e) => {
    if (e.button === 2) {
      sight.focus = false;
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
      turn(0, Math.sign(e.deltaY) * 1.25);
    }
  });
};
