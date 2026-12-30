import { demos2d, run2d } from "./stage-2d.ts";
import { demos3d, run3d } from "./stage-3d.ts";

const WIDTH = 640;
const HEIGHT = 360;
const STEP = 1 / 60;

export interface Stage {
  /** Draw calls in the last frame, or null when the engine does not say. */
  calls: () => number | null;
  canvas: HTMLCanvasElement;
  duration: number;
  sheet?: { from: number; peaks: readonly [number, number]; until: number } | undefined;
  step: (seconds: number) => void;
}

declare global {
  interface Window {
    lab?: Stage;
  }
}

const query = new URLSearchParams(location.search);
const id = query.get("effect") ?? "hit-burst";
const place = query.get("scene") ?? "day";
const parent = document.querySelector<HTMLElement>("#stage");
const links = document.querySelector("#links");

const seedRandom = () => {
  let state = 7;

  Math.random = () => {
    state = (state * 48_271) % 2_147_483_647;

    return state / 2_147_483_647;
  };
};

const start = async () => {
  if (!parent) {
    throw new Error("The lab page has no stage");
  }

  seedRandom();
  const size = { height: HEIGHT, width: WIDTH };
  const demo2d = demos2d.get(id);
  const demo3d = demos3d.get(id);

  if (demo2d) {
    return await run2d(demo2d, { parent, place, size });
  }

  if (demo3d) {
    return await run3d(demo3d, { parent, place, size });
  }

  throw new Error(`No demo for ${id}`);
};

if (query.has("stepped")) {
  links?.remove();
} else {
  for (const name of [...demos3d.keys(), ...demos2d.keys()].toSorted()) {
    for (const scene of ["dark", "day", "busy"]) {
      const link = document.createElement("a");
      link.href = `?effect=${name}&scene=${scene}`;
      link.textContent = `${name} ${scene}`;
      links?.append(link);
    }
  }
}

const stage = await start();

window.lab = stage;

if (!query.has("stepped")) {
  setInterval(() => {
    stage.step(STEP);
  }, STEP * 1000);
}
