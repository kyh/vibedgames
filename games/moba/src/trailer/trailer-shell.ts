export interface TrailerScene {
  /** Stable id, exposed on window.__trailer for tooling. */
  id: string;
  /** Milliseconds of film the scene lasts. */
  duration: number;
  /** Stage the scene: entities, camera, world state. */
  setup: () => void;
  /** Per-frame choreography. t = film ms since the scene began. */
  run: (t: number) => void;
}

export interface TrailerConfig {
  /** Fires once on the first trusted click or key press. Unlock audio here. */
  onGesture?: () => void;
  scenes: TrailerScene[];
}

export interface TrailerState {
  sceneId: string;
  sceneIndex: number;
  t: number;
  done: boolean;
}

declare global {
  interface Window {
    __trailer?: TrailerState;
    __trailerJump?: (sceneIndex: number) => void;
  }
}

const CSS = `
.vgt-root { position: fixed; inset: 0; z-index: 2147480000; pointer-events: none;
  display: flex; align-items: center; justify-content: center; }
.vgt-stage { position: relative; aspect-ratio: 16 / 9;
  width: min(100vw, calc(100vh * 16 / 9)); overflow: hidden;
  box-shadow: 0 0 0 200vmax #000; }
.vgt-cut { position: absolute; inset: 0; background: #000; opacity: 1; }
`;

const FADE_OUT_MS = 260;
const LOOP_GAP_MS = 900;

const buildDom = () => {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.append(style);
  let parent: HTMLElement = document.body;

  for (const name of ["vgt-root", "vgt-stage", "vgt-cut"]) {
    const node = document.createElement("div");
    node.className = name;
    parent.append(node);
    parent = node;
  }

  return parent;
};

const leaveOnEscape = () => {
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") {
      return;
    }

    const url = new URL(window.location.href);

    for (const p of ["trailer", "loop"]) {
      url.searchParams.delete(p);
    }

    window.location.href = url.toString();
  });
};

const onFirstGesture = (run: () => void) => {
  const fire = (e: Event) => {
    if (!e.isTrusted) {
      return;
    }

    window.removeEventListener("pointerdown", fire);
    window.removeEventListener("keydown", fire);
    run();
  };

  window.addEventListener("pointerdown", fire);
  window.addEventListener("keydown", fire);
};

/** Plays the scenes back to back with hard cuts. The caller owns the clock: pass each frame's film ms to the returned function. */
export const createTrailer = ({ onGesture, scenes }: TrailerConfig) => {
  const loops = new URLSearchParams(window.location.search).has("loop");
  const plate = buildDom();
  const total = scenes.reduce((sum, scene) => sum + scene.duration, 0);
  const state: TrailerState = { done: false, sceneId: "", sceneIndex: -1, t: 0 };
  window.__trailer = state;
  leaveOnEscape();

  if (onGesture) {
    onFirstGesture(onGesture);
  }

  let played = 0;
  let rest = 0;

  const open = (index: number, t: number) => {
    const scene = scenes[index];

    if (!scene) {
      return;
    }

    played = scenes.slice(0, index).reduce((sum, item) => sum + item.duration, 0);
    Object.assign(state, { done: false, sceneId: scene.id, sceneIndex: index, t });
    scene.setup();
  };

  window.__trailerJump = (index) => {
    open(Math.max(0, Math.min(scenes.length - 1, Math.floor(index))), 0);
  };

  return (dt: number) => {
    if (state.sceneIndex < 0) {
      open(0, 0);
    } else if (state.done) {
      rest += dt;

      if (loops && rest >= LOOP_GAP_MS) {
        open(0, 0);
      }
    } else {
      state.t += dt;
    }

    const scene = scenes[state.sceneIndex];

    if (scene && state.t >= scene.duration) {
      if (state.sceneIndex === scenes.length - 1) {
        rest = state.done ? rest : 0;
        state.done = true;
        state.t = scene.duration;
      } else {
        open(state.sceneIndex + 1, state.t - scene.duration);
      }
    }

    if (!state.done) {
      scenes[state.sceneIndex]?.run(state.t);
    }

    const at = played + state.t;
    const dark = Math.max(0, 1 - (total - at) / FADE_OUT_MS);
    plate.style.opacity = String(Math.min(1, dark));
  };
};
