import type Phaser from "phaser";

import { BASE_H, BASE_W } from "./config.ts";
import { mulColor } from "./data/biomes.ts";
import type { BiomePalette } from "./data/biomes.ts";
import { mix } from "./render/night-sky.ts";
import { canvasTexture, hash } from "./render/terrain.ts";

type Rect = readonly [x: number, y: number, width: number, height: number];

const TREE_ROWS: readonly (readonly Rect[])[] = [
  [
    [55, 69, 84, 83],
    [163, 77, 97, 76],
    [300, 79, 76, 74],
    [394, 88, 64, 69],
    [479, 76, 70, 84],
    [562, 76, 63, 84],
    [639, 69, 90, 90],
    [745, 69, 105, 90],
  ],
  [
    [56, 180, 84, 83],
    [164, 188, 97, 76],
    [301, 190, 76, 74],
    [395, 199, 64, 69],
    [480, 187, 70, 84],
    [563, 187, 63, 84],
    [640, 180, 90, 90],
    [746, 180, 105, 90],
  ],
  [
    [53, 291, 84, 83],
    [161, 299, 97, 76],
    [298, 301, 76, 74],
    [392, 310, 64, 69],
    [477, 298, 70, 84],
    [560, 298, 63, 84],
    [637, 291, 90, 90],
    [743, 291, 105, 90],
  ],
  [
    [57, 397, 84, 83],
    [165, 405, 97, 76],
    [302, 407, 76, 74],
    [396, 416, 64, 69],
    [481, 404, 70, 84],
    [564, 404, 63, 84],
    [641, 397, 90, 90],
    [747, 397, 105, 90],
  ],
];

type Sheet = "rocks" | "bushes" | "bamboo";

const DRESSING_FRAMES = {
  bamboo: [
    [16, 73, 174, 149],
    [205, 72, 174, 149],
    [385, 59, 167, 162],
    [559, 42, 203, 179],
  ],
  bushes: [
    [173, 192, 190, 35],
    [564, 195, 190, 35],
    [906, 195, 190, 35],
  ],
  rocks: [
    [48, 125, 81, 35],
    [49, 188, 81, 35],
    [392, 344, 204, 123],
    [608, 343, 204, 123],
    [434, 483, 51, 79],
    [514, 484, 46, 78],
    [645, 39, 81, 42],
    [768, 39, 81, 42],
  ],
} satisfies Record<Sheet, readonly Rect[]>;

const registerScenery = (scene: Phaser.Scene) => {
  const tex = scene.textures.get("env:tree");

  for (const [r, row] of TREE_ROWS.entries()) {
    for (const [c, rect] of row.entries()) {
      const key = `tree-cut-${r}-${c}`;

      if (!tex.has(key)) {
        tex.add(key, 0, ...rect);
      }
    }
  }

  const sheets: readonly Sheet[] = ["rocks", "bushes", "bamboo"];

  for (const sheet of sheets) {
    const texture = scene.textures.get(`env:${sheet}`);

    for (const [i, rect] of DRESSING_FRAMES[sheet].entries()) {
      const key = `scenery-${i}`;

      if (!texture.has(key)) {
        texture.add(key, 0, ...rect);
      }
    }
  }
};

interface Layer {
  row: number;
  depth: number;
  sf: number;
  step: number;
  scale: number;
  alpha: number;
  tint: number;
}

const LAYERS: Layer[] = [
  { alpha: 0.6, depth: -33, row: 3, scale: 1.7, sf: 0.18, step: 170, tint: 0x8b_97_ad },
  { alpha: 0.75, depth: -24, row: 2, scale: 1.4, sf: 0.34, step: 150, tint: 0x6d_7a_90 },
  { alpha: 0.95, depth: -12, row: 1, scale: 1.15, sf: 0.58, step: 170, tint: 0xff_ff_ff },
];

/** Name tag on the near layer, so a caller can pick it out of the returned
 * list (the trailer drops it on combat shots — see GameScene.trailerStage). */
export const FG_TREE_NAME = "fg-tree";

const FG_LAYER: Layer = {
  alpha: 1,
  depth: -4,
  row: 0,
  scale: 1.25,
  sf: 1.12,
  step: 320,
  tint: 0xff_ff_ff,
};

interface Dressing {
  sheet: Sheet;
  frames: readonly number[];
  step: number;
  depth: number;
  sf: number;
  scale: number;
  alpha: number;
}

interface Composition {
  trees: number;
  far: Dressing;
  near: Dressing;
}

const composition: (name: string) => Composition = (name) => {
  const ruins: Dressing = {
    alpha: 0.48,
    depth: -30,
    frames: [2, 3, 4, 5],
    scale: 1.15,
    sf: 0.22,
    sheet: "rocks",
    step: 360,
  };

  const stones: Dressing = {
    alpha: 0.68,
    depth: -9,
    frames: [0, 1],
    scale: 0.9,
    sf: 0.72,
    sheet: "rocks",
    step: 270,
  };

  const bushes: Dressing = {
    alpha: 0.62,
    depth: -8,
    frames: [0, 1],
    scale: 0.8,
    sf: 0.72,
    sheet: "bushes",
    step: 350,
  };

  switch (name) {
    case "EMBERDEEP": {
      return { far: ruins, near: stones, trees: 0.45 };
    }

    case "FROSTVAULT": {
      return { far: ruins, near: { ...stones, alpha: 0.62, frames: [6] }, trees: 0.4 };
    }

    case "VENOMHOLLOW": {
      return {
        far: {
          alpha: 0.52,
          depth: -29,
          frames: [2, 3],
          scale: 0.95,
          sf: 0.27,
          sheet: "bamboo",
          step: 330,
        },
        near: bushes,
        trees: 0.6,
      };
    }

    case "VOIDSANCTUM": {
      return {
        far: { ...ruins, alpha: 0.57, scale: 1.35 },
        near: { ...stones, alpha: 0.64, frames: [7] },
        trees: 0.3,
      };
    }

    default: {
      return {
        far: {
          alpha: 0.32,
          depth: -31,
          frames: [2],
          scale: 0.8,
          sf: 0.2,
          sheet: "bamboo",
          step: 580,
        },
        near: bushes,
        trees: 1,
      };
    }
  }
};

/** The slice of world a camera has to be able to see. */
export interface Vista {
  width: number;
  height: number;
  groundY: number;
}

const HILL = "lf-hill";
const HILL_W = 512;
const HILL_H = 26;

const paintHill = (scene: Phaser.Scene) => {
  if (scene.textures.exists(HILL)) {
    return;
  }

  const texture = canvasTexture(scene, HILL, HILL_W, HILL_H);
  texture.context.fillStyle = "#fff";

  for (let x = 0; x < HILL_W; x += 2) {
    const a = (x / HILL_W) * Math.PI * 2;
    const h = 11 + Math.sin(a * 2) * 5 + Math.sin(a * 5 + 1) * 4 + hash(x) * 3;
    texture.context.fillRect(x, HILL_H - Math.round(h), 2, Math.round(h));
  }

  texture.refresh();
};

/** Hills, trees and ruins at their own distances. Each layer meets the ground
 * when the camera rests on it, and sinks slower than the world as it climbs. */
export const buildParallax = (scene: Phaser.Scene, vista: Vista, pal: BiomePalette) => {
  registerScenery(scene);
  paintHill(scene);
  const out: Phaser.GameObjects.GameObject[] = [];
  const scenery = composition(pal.name);
  const restY = Math.max(0, vista.height - BASE_H);
  const rideX = Math.max(0, vista.width - BASE_W);
  const groundAt = (sf: number) => vista.groundY - restY + restY * sf;
  const reach = (sf: number) => BASE_W + rideX * sf;

  for (const [i, L] of LAYERS.entries()) {
    const width = reach(L.sf) + 40;
    const y = groundAt(L.sf) - 6 + i * 4;
    const haze = mix(pal.sky[2], mulColor(0x2c_35_48, pal.tree), 0.32 + i * 0.27);

    const hill = scene.add
      .tileSprite(-20, y - HILL_H + 1, width, HILL_H, HILL)
      .setOrigin(0)
      .setScrollFactor(L.sf)
      .setDepth(L.depth - 0.5)
      .setTint(haze);

    hill.tilePositionX = i * 170;

    const slope = scene.add
      .rectangle(-20, y, width, BASE_H, haze)
      .setOrigin(0)
      .setScrollFactor(L.sf)
      .setDepth(L.depth - 0.5);

    out.push(hill, slope);
  }

  const plant = (
    x: number,
    y: number,
    seed: number,
    L: Pick<Layer, "row" | "sf" | "depth" | "alpha" | "tint">,
    scale: number,
  ) => {
    const tree = scene.add
      .image(x, y, "env:tree", `tree-cut-${L.row}-${Math.floor(hash(seed * 1.7) * 8)}`)
      .setOrigin(0.5, 1)
      .setScrollFactor(L.sf)
      .setDepth(L.depth)
      .setScale(scale)
      .setAlpha(L.alpha)
      .setFlipX(hash(seed * 5.5) > 0.5)
      .setTint(mulColor(L.tint, pal.tree));

    out.push(tree);

    return tree;
  };

  for (const L of LAYERS) {
    const spacing = L.step / scenery.trees;
    const n = Math.ceil(reach(L.sf) / spacing) + 1;

    for (let i = 0; i < n; i += 1) {
      const seed = L.row * 100 + i;
      const x = i * spacing + (hash(seed * 4.2) - 0.5) * spacing * 0.7;
      const y = groundAt(L.sf) + (hash(seed * 9.1) - 0.5) * 6;
      plant(x, y, seed, L, L.scale * (0.82 + hash(seed * 3.3) * 0.5));
    }
  }

  const nearSpacing = FG_LAYER.step / scenery.trees;
  const near = Math.ceil(reach(FG_LAYER.sf) / nearSpacing) + 1;

  for (let i = 0; i < near; i += 1) {
    const x = i * nearSpacing + hash((900 + i) * 6.4) * nearSpacing * 0.6;
    plant(x, groundAt(FG_LAYER.sf) + 8, 900 + i, FG_LAYER, FG_LAYER.scale).setName(FG_TREE_NAME);
  }

  for (const layer of [scenery.far, scenery.near]) {
    const count = Math.ceil(reach(layer.sf) / layer.step) + 1;

    for (let i = 0; i < count; i += 1) {
      const seed = i + 1300 - layer.depth;
      const frame = layer.frames[Math.floor(hash(seed * 2.7) * layer.frames.length)] ?? 0;
      const x = (i + 0.35 + hash(seed * 4.1) * 0.35) * layer.step;

      out.push(
        scene.add
          .image(x, groundAt(layer.sf) + 3, `env:${layer.sheet}`, `scenery-${frame}`)
          .setOrigin(0.5, 1)
          .setScrollFactor(layer.sf)
          .setDepth(layer.depth)
          .setScale(layer.scale)
          .setAlpha(layer.alpha)
          .setFlipX(hash(seed * 8.3) > 0.5)
          .setTint(pal.tree),
      );
    }
  }

  return out;
};
