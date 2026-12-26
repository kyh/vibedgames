import type Phaser from "phaser";

import { BASE_H, BASE_W } from "./config.ts";
import { mix, mulColor } from "./data/biomes.ts";
import type { BiomePalette } from "./data/biomes.ts";
import {
  hasLandmarks,
  MARK_KINDS,
  markKey,
  monumentKey,
  paintMark,
  paintMonument,
} from "./render/landmarks.ts";
import { skylineWork } from "./render/night-sky.ts";
import { canvasTexture, css, hash } from "./render/terrain.ts";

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

type Sheet = "rocks" | "bushes";

const DRESSING_FRAMES = {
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

type SheetKey = "tree" | Sheet;

const framesOf: (sheet: SheetKey) => (readonly [string, Rect])[] = (sheet) =>
  sheet === "tree"
    ? TREE_ROWS.flatMap((row, r) => row.map((rect, c) => [`tree-cut-${r}-${c}`, rect] as const))
    : DRESSING_FRAMES[sheet].map((rect, i) => [`scenery-${i}`, rect] as const);

interface Bake {
  sheet: SheetKey;
  slot: string;
  dye: number;
  haze: number;
  depth: number;
}

const bakedKey = ({ sheet, slot }: Bake, side: string) => `lf-far-${sheet}-${slot}-${side}`;

const bakeSheet = (scene: Phaser.Scene, bake: Bake, side: string) => {
  const { sheet } = bake;
  const source = scene.textures.get(`env:${sheet}`).getSourceImage();

  if (!(source instanceof HTMLImageElement || source instanceof HTMLCanvasElement)) {
    throw new TypeError(`The ${sheet} sheet has not loaded`);
  }

  const texture = canvasTexture(scene, bakedKey(bake, side), source.width, source.height);
  const ctx = texture.context;
  ctx.drawImage(source, 0, 0);

  for (const [color, alpha, op] of [
    [bake.dye, 1, "multiply"],
    [bake.haze, bake.depth, "source-atop"],
  ] as const) {
    ctx.globalCompositeOperation = op;
    ctx.fillStyle = css(color, alpha);
    ctx.fillRect(0, 0, source.width, source.height);
  }

  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  texture.refresh();

  for (const [name, rect] of framesOf(sheet)) {
    if (!texture.has(name)) {
      texture.add(name, 0, ...rect);
    }
  }
};

interface Layer {
  row: number;
  depth: number;
  sf: number;
  step: number;
  scale: number;
  haze: number;
  dye: number;
}

const FAR: Layer = {
  depth: -33,
  dye: 0x8b_97_ad,
  haze: 0.62,
  row: 3,
  scale: 1.7,
  sf: 0.18,
  step: 170,
};

const NEAR: Layer = {
  depth: -12,
  dye: 0xff_ff_ff,
  haze: 0.12,
  row: 1,
  scale: 1.15,
  sf: 0.58,
  step: 170,
};

const LAYERS: Layer[] = [
  FAR,
  { depth: -24, dye: 0x6d_7a_90, haze: 0.34, row: 2, scale: 1.4, sf: 0.34, step: 150 },
  NEAR,
];

/** Name tag on the near layer, so a caller can pick it out of the returned
 * list (the trailer drops it on combat shots — see GameScene.trailerStage). */
export const FG_TREE_NAME = "fg-tree";

const FG_LAYER: Layer = {
  depth: -4,
  dye: 0xff_ff_ff,
  haze: 0,
  row: 0,
  scale: 1.25,
  sf: 1.12,
  step: 320,
};

interface Dressing {
  sheet: Sheet;
  frames: readonly number[];
  step: number;
  scale: number;
}

interface Composition {
  trees: number;
  far: Dressing;
  near: Dressing;
}

const RUINS: Dressing = { frames: [2, 3, 4, 5], scale: 1.15, sheet: "rocks", step: 360 };
const STONES: Dressing = { frames: [0, 1], scale: 0.9, sheet: "rocks", step: 270 };
const BUSHES: Dressing = { frames: [0, 1], scale: 0.8, sheet: "bushes", step: 350 };

const composition: (name: string) => Composition = (name) => {
  switch (name) {
    case "EMBERDEEP": {
      return { far: RUINS, near: STONES, trees: 0.16 };
    }

    case "FROSTVAULT": {
      return { far: RUINS, near: { ...STONES, frames: [6] }, trees: 0.22 };
    }

    case "VENOMHOLLOW": {
      return {
        far: { ...RUINS, scale: 0.9, step: 520 },
        near: BUSHES,
        trees: 0.24,
      };
    }

    case "VOIDSANCTUM": {
      return {
        far: { ...RUINS, scale: 1.35 },
        near: { ...STONES, frames: [7] },
        trees: 0,
      };
    }

    default: {
      return {
        far: { ...RUINS, step: 480 },
        near: BUSHES,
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

const MARK_HAZE = [0.7, 0.5, 0.34];
const MARK_STEP = [156, 196, 390];

const MARKS = MARK_HAZE.flatMap((_, layer) =>
  Array.from({ length: MARK_KINDS }, (__, kind) => ({ kind, layer })),
);

const HILL = "lf-hill";
const HILL_W = 512;
const HILL_H = 26;
const ROOT = 7;
const DARK_STEPS = 12;
const MOONLIT = 0x8a_94_b4;

const hillHeight = (at: number) => {
  const x = Math.floor(((at % HILL_W) + HILL_W) % HILL_W);
  const even = x - (x % 2);
  const a = (even / HILL_W) * Math.PI * 2;

  return Math.round(11 + Math.sin(a * 2) * 5 + Math.sin(a * 5 + 1) * 4 + hash(even) * 3);
};

const paintHill = (scene: Phaser.Scene) => {
  if (scene.textures.exists(HILL)) {
    return;
  }

  const texture = canvasTexture(scene, HILL, HILL_W, HILL_H);
  texture.context.fillStyle = "#fff";

  for (let x = 0; x < HILL_W; x += 2) {
    const h = hillHeight(x);
    texture.context.fillRect(x, HILL_H - h, 2, h);
  }

  texture.refresh();
};

type Lit = Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite;

const hazeOf = (pal: BiomePalette, layer: number) =>
  mix(pal.sky[2], mulColor(0x2c_35_48, pal.tree), 0.32 + layer * 0.27);

const FRONT = "front";

const treeBake = (pal: BiomePalette, layer: Layer, i: number) =>
  ({
    depth: layer.haze,
    dye: mulColor(layer.dye, pal.tree),
    haze: mix(hazeOf(pal, i), pal.sky[2], 0.3),
    sheet: "tree",
    slot: `${layer.row}`,
  }) satisfies Bake;

const frontBake = (pal: BiomePalette) =>
  ({ depth: 0, dye: pal.tree, haze: 0, sheet: "tree", slot: FRONT }) satisfies Bake;

const dressBake = (pal: BiomePalette, layer: Layer, d: Dressing, i: number) =>
  ({
    depth: layer.haze + 0.12,
    dye: pal.tree,
    haze: hazeOf(pal, i),
    sheet: d.sheet,
    slot: `d${layer.row}`,
  }) satisfies Bake;

const bakesOf = (pal: BiomePalette) => {
  const scenery = composition(pal.name);

  return [
    ...(scenery.trees > 0 ? LAYERS.map((layer, i) => treeBake(pal, layer, i)) : []),
    dressBake(pal, FAR, scenery.far, LAYERS.indexOf(FAR)),
    dressBake(pal, NEAR, scenery.near, LAYERS.indexOf(NEAR)),
    frontBake(pal),
  ];
};

/**
 * Every sheet the far scenery of a biome needs, one a slice.
 * @yields {void} after each sheet.
 */
export const sceneryWork = function* sceneryWork(
  scene: Phaser.Scene,
  pal: BiomePalette,
  side: string,
) {
  for (const bake of bakesOf(pal)) {
    bakeSheet(scene, bake, side);
    yield;
  }

  if (hasLandmarks(pal)) {
    for (const { kind, layer } of MARKS) {
      paintMark(
        scene,
        pal,
        { depth: MARK_HAZE[layer] ?? 0, haze: hazeOf(pal, layer), kind, layer },
        side,
      );
      yield;
    }

    paintMonument(scene, pal, side);
    yield;
  }

  yield* skylineWork(scene, pal);
};

export const dropScenery = (scene: Phaser.Scene, pal: BiomePalette, side: string) => {
  for (const bake of bakesOf(pal)) {
    scene.textures.remove(bakedKey(bake, side));
  }

  if (hasLandmarks(pal)) {
    for (const { kind, layer } of MARKS) {
      scene.textures.remove(markKey(layer, kind, side));
    }

    scene.textures.remove(monumentKey(side));
  }
};

/** What stands behind the map, and how it takes the dark. */
export interface Parallax {
  objects: Lit[];
  /** 0 in a calm, 1 at the height of a night. */
  setDark: (dark: number) => void;
}

/** Hills, trees and ruins at their own distances. Each layer meets the ground
 * when the camera rests on it, and sinks slower than the world as it climbs.
 * Everything is rooted behind its own hill, so nothing shows a cut base.
 * The sheets are `sceneryWork`'s, already baked on this side. */
export const buildParallax: (
  scene: Phaser.Scene,
  vista: Vista,
  pal: BiomePalette,
  side: string,
) => Parallax = (scene, vista, pal, side) => {
  paintHill(scene);
  const lit: { spr: Lit; base: number }[] = [];
  const salt = pal.sky[2] % 89;
  const scenery = composition(pal.name);
  const restY = Math.max(0, vista.height - BASE_H);
  const rideX = Math.max(0, vista.width - BASE_W);
  const groundAt = (sf: number) => vista.groundY - restY + restY * sf;
  const reach = (sf: number) => BASE_W + rideX * sf;

  const keep = <T extends Lit>(spr: T, base = 0xff_ff_ff) => {
    lit.push({ base, spr });

    return spr;
  };

  const plant = (at: { x: number; y: number }, L: Layer, key: string, seed: number) =>
    keep(
      scene.add
        .image(at.x, at.y, key, `tree-cut-${L.row}-${Math.floor(hash(seed * 1.7) * 8)}`)
        .setOrigin(0.5, 1)
        .setScrollFactor(L.sf)
        .setDepth(L.depth)
        .setFlipX(hash(seed * 5.5) > 0.5),
    );

  const dress = (d: Dressing, L: Layer, layer: number, floor: (x: number) => number) => {
    const key = bakedKey(dressBake(pal, L, d, layer), side);
    const count = Math.ceil(reach(L.sf) / d.step) + 1;

    for (let i = 0; i < count; i += 1) {
      const seed = i + 1300 - L.depth + salt;
      const frame = d.frames[Math.floor(hash(seed * 2.7) * d.frames.length)] ?? 0;
      const x = (i + 0.35 + hash(seed * 4.1) * 0.35) * d.step;
      keep(
        scene.add
          .image(x, floor(x), key, `scenery-${frame}`)
          .setOrigin(0.5, 1)
          .setScrollFactor(L.sf)
          .setDepth(L.depth + 0.1)
          .setScale(d.scale)
          .setFlipX(hash(seed * 8.3) > 0.5),
      );
    }
  };

  for (const [i, L] of LAYERS.entries()) {
    const width = reach(L.sf) + 40;
    const y = Math.round(groundAt(L.sf) - 6 + i * 4);
    const shift = i * 170;
    const haze = hazeOf(pal, i);
    const floor = (x: number) => y + 1 - hillHeight(x + 20 + shift) + ROOT;

    const hill = keep(
      scene.add
        .tileSprite(-20, y - HILL_H + 1, width, HILL_H, HILL)
        .setOrigin(0)
        .setScrollFactor(L.sf)
        .setDepth(L.depth + 0.5),
      haze,
    );

    hill.tilePositionX = shift;
    keep(
      scene.add
        .image(-20, y, "__WHITE")
        .setOrigin(0)
        .setDisplaySize(width, BASE_H)
        .setScrollFactor(L.sf)
        .setDepth(L.depth + 0.5),
      haze,
    );

    const key = bakedKey(treeBake(pal, L, i), side);

    if (hasLandmarks(pal)) {
      const every = MARK_STEP[i] ?? L.step;

      for (let m = 0; m * every < reach(L.sf); m += 1) {
        const seed = m * 3.7 + i * 41 + salt;
        const x = Math.round((m + 0.15 + hash(seed) * 0.7) * every);
        keep(
          scene.add
            .image(x, floor(x) + 2, markKey(i, (m + i) % MARK_KINDS, side))
            .setOrigin(0.5, 1)
            .setScrollFactor(L.sf)
            .setDepth(L.depth + 0.05),
        );
      }
    }

    const spacing = L.step / scenery.trees;
    const n = scenery.trees > 0 ? Math.ceil(reach(L.sf) / spacing) + 1 : 0;

    for (let t = 0; t < n; t += 1) {
      const seed = L.row * 100 + t + salt;
      const x = t * spacing + (hash(seed * 4.2) - 0.5) * spacing * 0.7;
      plant({ x, y: floor(x) }, L, key, seed).setScale(L.scale * (0.82 + hash(seed * 3.3) * 0.5));
    }

    if (L === FAR) {
      dress(scenery.far, L, i, floor);
    } else if (L === NEAR) {
      dress(scenery.near, L, i, floor);
    }
  }

  const front = bakedKey(frontBake(pal), side);
  const nearSpacing = FG_LAYER.step / scenery.trees;
  const near = scenery.trees > 0 ? Math.ceil(reach(FG_LAYER.sf) / nearSpacing) + 1 : 0;

  for (let i = 0; i < near; i += 1) {
    const x = i * nearSpacing + hash((900 + i + salt) * 6.4) * nearSpacing * 0.6;
    plant({ x, y: groundAt(FG_LAYER.sf) + 8 }, FG_LAYER, front, 900 + i + salt)
      .setScale(FG_LAYER.scale)
      .setName(FG_TREE_NAME);
  }

  const frontY = Math.round(groundAt(FG_LAYER.sf)) - 4;
  const frontW = reach(FG_LAYER.sf) + 40;
  const frontTint = mulColor(0x12_15_1f, pal.tree);
  keep(
    scene.add
      .tileSprite(-20, frontY, frontW, HILL_H, HILL)
      .setOrigin(0)
      .setScrollFactor(FG_LAYER.sf)
      .setDepth(FG_LAYER.depth + 0.1),
    frontTint,
  );
  keep(
    scene.add
      .image(-20, frontY + HILL_H - 1, "__WHITE")
      .setOrigin(0)
      .setDisplaySize(frontW, BASE_H)
      .setScrollFactor(FG_LAYER.sf)
      .setDepth(FG_LAYER.depth + 0.1),
    frontTint,
  );

  let shown = -1;

  return {
    objects: lit.map((l) => l.spr),
    setDark: (dark) => {
      const step = Math.round(dark * DARK_STEPS);

      if (step === shown) {
        return;
      }

      shown = step;
      const light = mix(0xff_ff_ff, MOONLIT, step / DARK_STEPS);

      for (const { base, spr } of lit) {
        if (spr.active) {
          spr.setTint(mulColor(base, light));
        }
      }
    },
  };
};
