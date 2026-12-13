import type Phaser from "phaser";
import { TILE, CHAR_ORIGIN_Y } from "../config";
import { getWorldMap } from "../world/map-store";
import { layerByName, tileFlipX, tileIndex } from "../world/worldmap";
import { paintLandscape } from "./title-landscape";
import { LOGO_HEIGHT, LOGO_WIDTH, paintLogo } from "./title-logo";

const SKY = "title-valley";
const LOGO = "title-logo";

const house = (
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  x: number,
  y: number,
  mill: boolean,
) => {
  const map = getWorldMap();
  const [col, row, w, h] = mill ? ([40, 14, 3, 6] as const) : ([32, 19, 5, 5] as const);
  for (const name of ["building", "decoration_02"]) {
    const layer = layerByName(map, name);
    if (!layer) {
      continue;
    }
    for (let i = 0; i < w * h; i += 1) {
      const dx = i % w;
      const dy = Math.floor(i / w);
      const v = layer.grid[(row + dy) * map.w + col + dx] ?? -1;
      if (v >= 0) {
        root.add(
          scene.add
            .image(x + (dx - (w - 1) / 2) * TILE, y + (dy - h + 0.5) * TILE, "atlas", tileIndex(v))
            .setFlipX(tileFlipX(v)),
        );
      }
    }
  }
};

const farmyard = (
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  w: number,
  h: number,
) => {
  const deco = (name: string, x: number, y: number, scale = 1) => {
    const key = `spr_deco_${name}`;
    const spr = scene.add
      .sprite(Math.round(x), Math.round(y), "deco-atlas", `${key}/0`)
      .setOrigin(0.5, 1)
      .setScale(scale);
    if (scene.anims.exists(`deco-${key}`)) {
      spr.play(`deco-${key}`);
    }
    root.add(spr);
    return spr;
  };
  const shadow = (x: number, y: number, width: number) =>
    root.add(scene.add.ellipse(x, y, width, width * 0.22, 0x28_54_32, 0.32));
  const ground = Math.round(h * 0.73);
  const left = Math.round(w * 0.17);
  const right = Math.round(w * 0.83);
  for (let i = 0; i < w; i += 14) {
    if (i > w * 0.36 && i < w * 0.65) {
      continue;
    }
    const y = Math.round(h * 0.615 + 4 * Math.sin(i));
    deco(i % 3 === 0 ? "tree_01" : "tree_02", i, y, 0.62 + 0.13 * Math.sin(i));
  }
  shadow(left, ground, 84);
  house(scene, root, left, ground, false);
  const smoke = scene.add
    .sprite(left - 19, ground - 77, "deco-atlas", "chimneysmoke_04/0")
    .setOrigin(0.5, 1)
    .play("deco-chimneysmoke_04");
  root.add(smoke);
  deco("flowers_house_02", left + 16, ground + 1);
  deco("crate_01", left + 33, ground + 2);
  shadow(right, ground, 52);
  house(scene, root, right, ground, true);
  deco("windmill", right, ground - 57, 0.91).setOrigin(0.5);
  deco("barrel_water", right + 23, ground + 2);
  for (const side of [0, 1]) {
    for (let i = 0; i < w * 0.32; i += 16) {
      root.add(scene.add.image(side === 0 ? i : w - i, ground + 14, "atlas", 167));
    }
    deco("tree_01", side * w, ground + 10, 2);
    deco("tree_02", side === 0 ? 23 : w - 23, ground + 19, 1.3);
  }
  const feet = Math.round(h * 0.87);
  const farmer = Math.round(w * 0.47);
  shadow(farmer, feet, 23);
  root.add(
    scene.add
      .sprite(farmer, feet, "p-idle")
      .setScale(1.55)
      .setOrigin(0.5, CHAR_ORIGIN_Y)
      .play("p-idle"),
  );
  const chicken = farmer + 24;
  shadow(chicken, feet + 1, 16);
  root.add(
    scene.add
      .sprite(chicken, feet - 7, "obj-chicken")
      .setScale(0.78)
      .setFlipX(true)
      .play("chicken-walk"),
  );
  shadow(farmer - 26, feet - 2, 24);
  root.add(scene.add.sprite(farmer - 26, feet - 11, "obj-sheep").play("sheep-idle"));
  // Near rows are planted in pairs, leaving the farm lane open.
  for (const side of [0, 1]) {
    const count = Math.max(2, Math.floor((w * 0.45 - 38) / 19));
    for (let j = 0; j < 3; j += 1) {
      for (let i = 0; i < count; i += 1) {
        const x = side === 0 ? 8 + i * 19 : w - 8 - i * 19;
        const y = Math.round(h * 0.86) + j * 16;
        root.add(scene.add.image(x, y + 3, "obj-soil").setScale(1.2));
        const crop =
          side === 0 ? ["wheat", "pumpkin", "sunflower"] : ["sunflower", "cabbage", "wheat"];
        root.add(scene.add.image(x, y - 3, `crop-${crop[j]}`, 5).setScale(1.25));
      }
    }
  }
  for (let i = 0; i < w; i += 13) {
    if (i < w * 0.34 || i > w * 0.64) {
      root.add(scene.add.image(i, h - 4, "atlas", i % 2 === 0 ? 225 : 159));
    }
  }
};

export const drawTitleFarm = (scene: Phaser.Scene, w: number, h: number, menuTop: number) => {
  const root = scene.add.container(0, 0).setDepth(-1);
  const scale = Math.min(w / 220, h / 212, Math.max(2, w / 340));
  const width = Math.ceil(w / scale);
  const height = Math.ceil(h / scale);
  const sky = scene.textures.createCanvas(SKY, width, height);
  if (sky) {
    paintLandscape(sky.context, width, height);
    sky.refresh();
    root.add(scene.add.image(0, 0, SKY).setOrigin(0));
  }
  const birds = [0, 1, 2].map((i) => {
    const bird = scene.add
      .sprite(-20 - i * 19, height * 0.16 + i * 5, "obj-bird")
      .setScale(0.68)
      .play("bird-fly");
    root.add(bird);
    return scene.tweens.add({
      duration: 24_000,
      repeat: -1,
      repeatDelay: 9000,
      targets: bird,
      x: width + 50 - i * 19,
    });
  });
  farmyard(scene, root, width, height);
  root.setScale(scale);
  const texture = scene.textures.createCanvas(LOGO, LOGO_WIDTH, LOGO_HEIGHT);
  if (texture) {
    paintLogo(texture.context);
    texture.refresh();
  }
  const heightLimit = Math.min(h * 0.32, menuTop - h * 0.05, (w * 0.84 * LOGO_HEIGHT) / LOGO_WIDTH);
  const logo = scene.add
    .image(w / 2, Math.min(h * (w < h ? 0.18 : 0.2), menuTop - heightLimit / 2 - h * 0.026), LOGO)
    .setScale(heightLimit / LOGO_HEIGHT);
  return () => {
    for (const tween of birds) {
      tween.remove();
    }
    root.destroy();
    logo.destroy();
    scene.textures.remove(SKY);
    scene.textures.remove(LOGO);
  };
};
