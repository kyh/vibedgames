import { GameObjects } from "phaser";
import { colorFoliage, seasonGround } from "./seasonal-ground";
import type Phaser from "phaser";
import type { Season } from "../data/calendar";
import { getWorldMap } from "../world/map-store";

// The source tree art has four green values and a highlight. Keep bark,
// outlines and transparent shadows intact when swapping the canopy palette.
const leaves = {
  fall: [0x8c_47_3b, 0xc2_5d_34, 0xeb_86_35, 0xff_ba_52, 0xff_e0_81],
  spring: [0x98_4d_64, 0xcb_69_7d, 0xed_8b_9b, 0xff_b6_c1, 0xff_e6_dc],
  winter: [0x37_67_71, 0x63_a0_b9, 0xa3_d8_e6, 0xdc_f2_f4, 0xff_fc_ed],
};

const shade = (green: number, red: number): number => {
  if (green < 115) {
    return 0;
  }
  if (green < 149) {
    return 1;
  }
  if (green < 180) {
    return 2;
  }
  return red < 130 ? 3 : 4;
};

const animation = (scene: Phaser.Scene, name: string, season: keyof typeof leaves) => {
  const key = `canopy-${season}-${name}`;
  if (scene.anims.exists(key)) {
    return key;
  }
  const def = getWorldMap().deco[name];
  const atlas = scene.textures.get("deco-atlas");
  const source = atlas.getSourceImage();
  if (!def || !(source instanceof HTMLImageElement || source instanceof HTMLCanvasElement)) {
    return;
  }
  const { fw, fh, frames, fps } = def;
  const strip = scene.textures.createCanvas(key, fw * frames, fh);
  if (!strip) {
    return;
  }
  const ctx = strip.getContext();
  for (let i = 0; i < frames; i += 1) {
    const frame = atlas.get(`${name}/${i}`);
    ctx.drawImage(source, frame.cutX, frame.cutY, fw, fh, i * fw, 0, fw, fh);
    strip.add(i, 0, i * fw, 0, fw, fh);
  }
  colorFoliage(strip, leaves[season], shade);
  scene.anims.create({
    frameRate: fps,
    frames: Array.from({ length: frames }, (_, frame) => ({ frame, key })),
    key,
    repeat: -1,
  });
  return key;
};

export class SeasonalTrees {
  private season: Season | null = null;
  private count = -1;

  update(
    scene: Phaser.Scene,
    sprites: ReadonlyMap<number, Phaser.GameObjects.Sprite>,
    season: Season,
  ): void {
    if (season === this.season && sprites.size === this.count) {
      return;
    }
    const changed = this.season !== season;
    if (changed) {
      seasonGround(scene, season);
    }
    this.season = season;
    this.count = sprites.size;
    // The map also has decorative trees on unwalkable islands. Include them
    // on season changes, but limit object changes to the farm sprite index.
    const candidates = changed ? scene.children.list : sprites.values();
    for (const sprite of candidates) {
      if (!(sprite instanceof GameObjects.Sprite)) {
        continue;
      }
      const current = sprite.anims.currentAnim?.key;
      if (!current) {
        continue;
      }
      const tree = current.match(/spr_deco_tree_0[12]$/u)?.[0];
      if (!tree) {
        continue;
      }
      // Pines stay evergreen until snow. One broadleaf in four blooms.
      const broad = tree === "spr_deco_tree_01";
      const blossoms = season === "spring" && (sprite.x + sprite.y * 3) % 64 === 8;
      const colored = season === "winter" || (broad && (season === "fall" || blossoms));
      const original = `deco-${tree}`;
      const key = colored ? animation(scene, tree, season) : original;
      if (key && key !== current) {
        const progress = sprite.anims.getProgress();
        sprite.play(key).anims.setProgress(progress);
      }
    }
  }
}
