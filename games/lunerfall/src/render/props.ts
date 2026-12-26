import type Phaser from "phaser";
import { BlendModes, GameObjects } from "phaser";

import { TILE } from "../config.ts";
import { mix, mulColor } from "../data/biomes.ts";
import type { BiomePalette } from "../data/biomes.ts";
import { CELL } from "../sys/grid.ts";
import { ensureGlow } from "../sys/fx.ts";
import { surfacesOf } from "../sys/nav.ts";
import type { World } from "../sys/world.ts";
import { hasLandmarks, monumentKey } from "./landmarks.ts";
import { canvasTexture, hash } from "./terrain.ts";

const RECTS = {
  banner: [257, 25, 28, 49],
  bannerPink: [260, 102, 28, 49],
  beam: [128, 6, 34, 68],
  beamPink: [127, 84, 33, 68],
  broken: [241, 202, 16, 44],
  crystal: [182, 213, 38, 34],
  drum: [228, 46, 16, 28],
  flag: [461, 35, 20, 39],
  gate: [165, 23, 48, 51],
  gatePink: [163, 101, 48, 51],
  golem: [437, 205, 28, 42],
  golemPink: [473, 206, 28, 41],
  grass: [497, 65, 58, 9],
  lampLong: [428, 271, 17, 72],
  lampShort: [447, 295, 17, 48],
  masks: [402, 42, 44, 32],
  pillar: [80, 30, 17, 44],
  pillarPink: [78, 108, 17, 44],
  rubble: [266, 233, 45, 14],
  sign: [276, 321, 25, 21],
  staff: [317, 43, 11, 31],
  statue: [71, 166, 39, 82],
  stones: [318, 229, 50, 18],
  swords: [359, 45, 22, 29],
  totem: [117, 179, 24, 68],
  totemPink: [145, 179, 24, 68],
} as const;

export type PropName = keyof typeof RECTS;

const GROUND_PROPS: readonly PropName[] = [
  "pillar",
  "pillarPink",
  "broken",
  "banner",
  "bannerPink",
  "swords",
  "masks",
  "crystal",
  "stones",
  "rubble",
  "golem",
  "golemPink",
  "totem",
  "totemPink",
  "staff",
  "drum",
  "flag",
];

const LIT = new Map<PropName, number>([
  ["banner", 0x34_e5_c8],
  ["bannerPink", 0xe8_3f_a0],
  ["beam", 0x34_e5_c8],
  ["beamPink", 0xe8_3f_a0],
  ["crystal", 0x34_e5_c8],
  ["gate", 0x34_e5_c8],
  ["gatePink", 0xe8_3f_a0],
  ["golem", 0x34_e5_c8],
  ["golemPink", 0xe8_3f_a0],
  ["statue", 0x34_e5_c8],
  ["totem", 0x34_e5_c8],
  ["totemPink", 0xe8_3f_a0],
]);

const SHEET = "lf-props";
const DUSTY = "rgba(38, 48, 68, 0.42)";

const register = (scene: Phaser.Scene) => {
  if (scene.textures.exists(SHEET)) {
    return;
  }

  const source = scene.textures.get("env:props").getSourceImage();

  if (!(source instanceof HTMLImageElement || source instanceof HTMLCanvasElement)) {
    throw new TypeError("The props sheet has not loaded");
  }

  const sheet = canvasTexture(scene, SHEET, source.width, source.height);
  sheet.context.drawImage(source, 0, 0);
  sheet.context.globalCompositeOperation = "source-atop";
  sheet.context.fillStyle = DUSTY;
  sheet.context.fillRect(0, 0, source.width, source.height);
  sheet.context.globalCompositeOperation = "source-over";
  sheet.refresh();

  for (const [name, [x, y, w, h]] of Object.entries(RECTS)) {
    sheet.add(name, 0, x, y, w, h);
  }
};

export const halo = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number,
  size: number,
  alpha: number,
) => {
  ensureGlow(scene);

  return scene.add
    .image(x, y, "fx-glow")
    .setTint(color)
    .setScale(size / 24)
    .setAlpha(alpha)
    .setBlendMode(BlendModes.ADD);
};

const STANDING = "standing-prop";
const MONUMENT = "monument";
const DAY_DIM = 0xb8_bc_ca;
const NIGHT_DIM = 0x62_66_7e;

/** Scenery steps back, and further at night, so the fight is the brightest thing on screen. */
export const dimProps = (
  props: readonly Phaser.GameObjects.GameObject[],
  tile: number,
  dark: number,
) => {
  const dim = mix(DAY_DIM, NIGHT_DIM, Math.round(dark * 12) / 12);
  const tint = mulColor(tile, dim);

  for (const prop of props) {
    if (prop instanceof GameObjects.Image && prop.name === STANDING) {
      prop.setTint(tint);
    } else if (prop instanceof GameObjects.Image && prop.name === MONUMENT) {
      prop.setTint(dim);
    }
  }
};

const stand = (
  scene: Phaser.Scene,
  out: Phaser.GameObjects.GameObject[],
  name: PropName,
  x: number,
  y: number,
  pal: BiomePalette,
  scale = 1,
) => {
  const image = scene.add
    .image(Math.round(x), y + 1, SHEET, name)
    .setOrigin(0.5, 1)
    .setDepth(-2)
    .setScale(scale)
    .setFlipX(hash(x * 0.37) > 0.5 && name !== "gate" && name !== "gatePink" && name !== "statue")
    .setTint(pal.tile);

  image.setName(STANDING);
  out.push(image);
  const light = LIT.get(name);

  if (light !== undefined) {
    const { 2: w, 3: h } = RECTS[name];
    const glow = halo(scene, x, y - h * 0.5 * scale, light, Math.max(w, h) * 1.1 * scale, 0.18);
    glow.setDepth(-3);
    out.push(glow);
    scene.tweens.add({
      alpha: 0.1,
      delay: hash(x) * 1200,
      duration: 1600 + hash(x * 3) * 900,
      ease: "Sine.easeInOut",
      repeat: -1,
      targets: glow,
      yoyo: true,
    });
  }

  return image;
};

const hangLamps = (
  scene: Phaser.Scene,
  world: World,
  pal: BiomePalette,
  out: Phaser.GameObjects.GameObject[],
) => {
  const { grid } = world;

  for (let cy = 2; cy < grid.rows - 6; cy += 1) {
    for (let cx = 3; cx < grid.cols - 3; cx += 1) {
      const under = grid.cell(cx, cy) !== CELL.empty && grid.cell(cx, cy) !== CELL.spike;
      const roll = hash(cx * 2.77 + cy * 13.1);

      if (!under || roll > 0.045 || grid.cell(cx, cy + 1) !== CELL.empty) {
        continue;
      }

      const long = roll < 0.018;
      const drop = long ? 5 : 3;
      let clear = true;

      for (let d = 1; d <= drop + 2; d += 1) {
        clear &&= grid.cell(cx, cy + d) === CELL.empty;
      }

      if (!clear) {
        continue;
      }

      const x = (cx + 0.5) * TILE;
      const y = (cy + 1) * TILE;
      const name = long ? "lampLong" : "lampShort";
      const { 3: h } = RECTS[name];

      const lamp = scene.add
        .image(x, y - 6, SHEET, name)
        .setOrigin(0.5, 0)
        .setDepth(-1)
        .setTint(pal.tile);

      const glow = halo(scene, x, y + h - 18, pal.lamp, 34, 0.42).setDepth(-1);
      out.push(lamp, glow);
      scene.tweens.add({
        angle: { from: -2.5, to: 2.5 },
        delay: roll * 9000,
        duration: 2400,
        ease: "Sine.easeInOut",
        repeat: -1,
        targets: lamp,
        yoyo: true,
      });
      scene.tweens.add({
        alpha: 0.26,
        delay: roll * 7000,
        duration: 1300,
        ease: "Sine.easeInOut",
        repeat: -1,
        targets: glow,
        yoyo: true,
      });
    }
  }
};

const dressSurfaces = (
  scene: Phaser.Scene,
  world: World,
  pal: BiomePalette,
  out: Phaser.GameObjects.GameObject[],
) => {
  const shrine = world.districts.find((d) => d.kind === "shrine");

  for (const s of surfacesOf(world.grid)) {
    const width = s.x1 - s.x0 + 1;
    const y = (s.r + 1) * TILE;
    const step = 7;

    for (let i = 0; i * step + 2 < width; i += 1) {
      const seed = s.x0 * 1.7 + s.r * 9.3 + i * 4.1;
      const cx = s.x0 + 1 + i * step + Math.floor(hash(seed) * 4);
      const inShrine = shrine !== undefined && cx >= shrine.x0 && cx < shrine.x0 + shrine.width;

      if (cx > s.x1 - 1 || inShrine || world.grid.padUnder((cx + 0.5) * TILE, y)) {
        continue;
      }

      const onPlank = world.grid.isOneWayCell(cx, s.r + 1);

      if (onPlank || hash(seed * 3.3) > 0.62) {
        continue;
      }

      const name = GROUND_PROPS[Math.floor(hash(seed * 7.9) * GROUND_PROPS.length)] ?? "pillar";
      stand(scene, out, name, (cx + 0.5) * TILE, y, pal);
    }
  }
};

const raiseShrine = (
  scene: Phaser.Scene,
  world: World,
  pal: BiomePalette,
  side: string,
  out: Phaser.GameObjects.GameObject[],
) => {
  const [, centre] = world.altars;
  const shrine = world.districts.find((d) => d.kind === "shrine");

  if (!centre || !shrine) {
    return;
  }

  const ground = centre.y + 2 * TILE;

  if (hasLandmarks(pal)) {
    const monument = scene.add
      .image(centre.x, centre.y + 1, monumentKey(side))
      .setOrigin(0.5, 1)
      .setDepth(-5)
      .setName(MONUMENT);

    out.push(monument);
  } else {
    stand(scene, out, "statue", centre.x, centre.y, pal, 1.35).setDepth(-5);
  }

  stand(scene, out, "beam", centre.x - 6 * TILE, centre.y + TILE, pal).setDepth(-5);
  stand(scene, out, "beamPink", centre.x + 6 * TILE, centre.y + TILE, pal).setDepth(-5);
  stand(scene, out, "gate", (shrine.x0 + 4) * TILE, ground, pal, 1.25);
  stand(scene, out, "gatePink", (shrine.x0 + shrine.width - 4) * TILE, ground, pal, 1.25);
  out.push(halo(scene, centre.x, centre.y - 50, pal.lamp, 130, 0.16).setDepth(-6));
};

/** Everything that stands or hangs in the map behind the fighters. */
export const placeProps = (scene: Phaser.Scene, world: World, pal: BiomePalette, side: string) => {
  register(scene);
  const out: Phaser.GameObjects.GameObject[] = [];

  if (world.districts.length > 0) {
    raiseShrine(scene, world, pal, side, out);
    dressSurfaces(scene, world, pal, out);
    hangLamps(scene, world, pal, out);
  }

  return out;
};

/** Spring pads: a lit slab with a rising chevron that says "up". */
export const placePads = (scene: Phaser.Scene, world: World, pal: BiomePalette) => {
  const out: Phaser.GameObjects.GameObject[] = [];

  for (let cy = 0; cy < world.grid.rows; cy += 1) {
    for (let cx = 0; cx < world.grid.cols; cx += 1) {
      if (world.grid.cell(cx, cy) !== CELL.pad || world.grid.cell(cx - 1, cy) === CELL.pad) {
        continue;
      }

      let end = cx;

      while (world.grid.cell(end + 1, cy) === CELL.pad) {
        end += 1;
      }

      const width = (end - cx + 1) * TILE;
      const x = cx * TILE + width / 2;
      const y = cy * TILE;
      const slab = scene.add.rectangle(x, y + 1, width - 2, 3, pal.lamp, 1).setDepth(1);
      const glow = halo(scene, x, y - 6, pal.lamp, 26, 0.5).setDepth(1);
      out.push(slab, glow);

      for (let i = 0; i < 2; i += 1) {
        const mark = scene.add
          .triangle(x, y - 6, 0, 5, 5, 0, 10, 5, pal.lamp, 0.9)
          .setDepth(1)
          .setAlpha(0);

        out.push(mark);
        scene.tweens.add({
          alpha: { from: 0.9, to: 0 },
          delay: i * 520,
          duration: 1040,
          repeat: -1,
          targets: mark,
          y: y - 30,
        });
      }
    }
  }

  return out;
};
