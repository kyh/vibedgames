import * as T from "three";
import {
  BRIDGES,
  CELL,
  ELEV_LIFT,
  elevationFrac,
  GRID,
  isBlockedHighCell,
  isBridge,
  isRampCell,
  rampAt,
} from "../data/map.ts";
import { reducedMotion } from "../render/presentation-settings.ts";
import { createGround } from "./ground.ts";
import { createInk, GRAIN } from "./pixels.ts";
import { createScenery, CUTOUTS } from "./scenery.ts";
import { Sculpt } from "./sculpt.ts";

export const groundHeight = (x: number, y: number) => {
  if (isBlockedHighCell(Math.floor(x / CELL), Math.floor(y / CELL))) {
    return ELEV_LIFT;
  }

  if (isBridge(x, y)) {
    return 2;
  }

  return ELEV_LIFT * elevationFrac(x, y);
};

/** Pack art the map is drawn from, as paths under `assets/`. */
export const LAND_ART = [
  "terrain/tiles",
  "terrain/ground_flat",
  "terrain/ground_elevation",
  ...Object.values(CUTOUTS).map(({ file }) => file),
];

const buildStairs = (s: Sculpt) => {
  for (let j = 0; j < GRID.rows; j += 1) {
    for (let i = 0; i < GRID.cols; i += 1) {
      if (!isRampCell(i, j)) {
        continue;
      }

      const ramp = rampAt(i, j);
      const steps = 6;

      for (let k = 0; k < steps; k += 1) {
        const from = ramp?.dir === "W" ? k : steps - 1 - k;
        const tall = (ELEV_LIFT * (steps - k - 0.35)) / steps;
        const wide = CELL / steps;
        const x = (i + (from + 0.5) / steps) * CELL;
        const z = (j + 0.5) * CELL;
        s.with(0, 5, GRAIN.brick)
          .set(x, 0, z)
          .box(wide, tall - 3, CELL, "rock");
        s.with(0, 1 + (k % 2), k % 2 ? GRAIN.bright : GRAIN.flat)
          .set(x, tall - 3, z)
          .box(wide, 3, CELL, "rock");
      }
    }
  }
};

const buildBridges = (s: Sculpt, rng: () => number) => {
  for (const { x0, x1, y0 } of BRIDGES) {
    const x = x0 * CELL;
    const long = (x1 + 1) * CELL - x;
    const z = (y0 + 1) * CELL;
    s.with(0, 3)
      .set(x + long / 2, -12, z)
      .box(long, 9, 126, "timber");

    for (let k = 0; k * 16 < long; k += 1) {
      s.with(0, 1 + (k % 2), GRAIN.brush)
        .set(x + k * 16 + 8, -4 + rng(), z)
        .box(15.4, 5, 130 + rng() * 9, rng() < 0.3 ? "timber" : "plank");
    }

    for (const side of [-1, 1]) {
      for (let k = 0; k <= long; k += 64) {
        s.with(0, 4)
          .set(x + k, -62, z + side * 66)
          .lathe(
            0,
            0,
            [
              [7, 0],
              [7, 90],
            ],
            "timber",
            10,
          );
        s.with(0, 4)
          .set(x + k, 28, z + side * 66)
          .lathe(
            0,
            0,
            [
              [7.4, 0],
              [7.4, 3],
              [0, 3.2],
            ],
            (_u, v) => (v > 0.5 ? "plank" : "timber"),
            10,
          );
      }

      s.with(0, 5)
        .set(x + long / 2, 14, z + side * 66)
        .box(long, 5, 5, "plank");
    }
  }
};

/** The whole map in the pack's pixels: ground, sea, stairs, bridges and everything planted. */
export const createLandscape = (
  scene: T.Scene,
  imageFor: (file: string) => HTMLImageElement | undefined,
) => {
  let seed = 24_107;

  const rng = () => {
    seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;

    return seed / 4_294_967_296;
  };

  const need = (file: string) => {
    const image = imageFor(file);

    if (!image) {
      throw new Error(`Missing map art ${file}`);
    }

    return image;
  };

  const ground = createGround(scene, {
    meadow: need("terrain/ground_flat"),
    paving: need("terrain/ground_elevation"),
    tiles: need("terrain/tiles"),
  });

  const images = new Map(Object.values(CUTOUTS).map(({ file }) => [file, need(file)] as const));

  const scenery = createScenery(scene, images, groundHeight, rng);
  const built = new Sculpt();
  buildStairs(built);
  buildBridges(built, rng);
  const works = new T.Mesh(built.finish(), createInk(14).material);
  scene.add(works);

  return {
    reveal(x: number, y: number) {
      scenery.reveal(x, y);
    },
    dispose() {
      ground.dispose();
      scenery.dispose();
      works.geometry.dispose();
      works.material.dispose();
    },
    update(timeSeconds: number) {
      if (!reducedMotion()) {
        ground.clock.value = timeSeconds;
        scenery.clock.value = timeSeconds;
      }
    },
  };
};
