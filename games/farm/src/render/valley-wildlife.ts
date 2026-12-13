import type Phaser from "phaser";
import { DEPTH, TILE } from "../config";
import type { Season } from "../data/calendar";
import type { Weather } from "../systems/weather";
import { getWorldMap } from "../world/map-store";
import { spriteFoot } from "../world/sprite-foot";
import { AMBIENT_ATLAS } from "./ambient-pixels";

interface Anchor {
  image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  phase: number;
}

type View = Phaser.Geom.Rectangle;
const nearby = (point: Anchor, view: View) =>
  point.x > view.x - 40 &&
  point.y > view.y - 40 &&
  point.x < view.right + 40 &&
  point.y < view.bottom + 40;

// The flower beds, wildflower clearings and orchard have different colonies.
// Keep routes tied to the world, including when the camera leaves and returns.
const clearings = [
  [28, 19, 0xff_ee_8b],
  [38, 21, 0xff_c3_d6],
  [10, 10, 0xff_fc_c1],
  [54, 32, 0xff_c8_7b],
  [33, 32, 0xff_e9_79],
  [61, 14, 0xff_c9_b2],
  [96, 25, 0x95_ee_ff],
  [107, 18, 0xb9_f0_ff],
  [128, 21, 0x93_fb_ff],
  [137, 14, 0xaa_e8_ff],
  [72, 51, 0xff_e7_72],
  [79, 57, 0xff_e7_72],
  [90, 64, 0xff_cd_68],
  [101, 49, 0xff_f5_ab],
  [25, 77, 0xff_ae_cf],
  [32, 76, 0xff_d6_fa],
  [44, 77, 0xff_b7_eb],
  [123, 59, 0xff_f5_b5],
] as const;

const anchor = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  frame: string,
  color: number,
): Anchor => ({
  image: scene.add
    .image(x, y, AMBIENT_ATLAS, frame)
    .setTint(color)
    .setDepth(DEPTH.entityBase - 0.5)
    .setVisible(false),
  phase: (x * 0.173 + y * 0.67) % (2 * Math.PI),
  x,
  y,
});

export class ValleyWildlife {
  private readonly butterflies: Anchor[];
  private readonly fires: Anchor[] = [];
  private seconds = 0;
  constructor(scene: Phaser.Scene) {
    this.butterflies = clearings.map(([x, y, color]) =>
      anchor(scene, (x + 0.5) * TILE, y * TILE, "butterfly", color),
    );
    // Follow the actual fireplace positions, including the forge. Where the
    // art contains a separate flame over a hearth, only light it once.
    const map = getWorldMap();
    for (const s of map.sprites) {
      if (s.sprite !== "spr_deco_campfire" && !s.sprite.startsWith("spr_deco_fire_")) {
        continue;
      }
      const def = map.deco[s.sprite];
      if (!def) {
        continue;
      }
      const { x, y } = spriteFoot(s, def);
      const center = y - (def.fh * s.sy) / 2;
      if (this.fires.some((f) => Math.abs(x - f.x) < 8 && Math.abs(center - f.y) < 12)) {
        continue;
      }
      const fire = anchor(scene, x, center, "halo", 0xff_a1_39);
      fire.image.setDepth(DEPTH.night + 1).setDisplaySize(62, 48);
      this.fires.push(fire);
    }
  }

  update(
    dt: number,
    view: View,
    season: Season,
    weather: Weather,
    minutes: number,
    reduced: boolean,
  ): void {
    this.seconds += dt;
    const daylight = weather === "sunny" && season !== "winter" && minutes < 18 * 60 && !reduced;
    for (const point of this.butterflies) {
      const active = daylight && nearby(point, view);
      const { image, x, y, phase } = point;
      image.setVisible(active);
      if (!active) {
        continue;
      }
      const t = this.seconds + phase;
      // Alternate rapid wing beats with a glide and a brief rest.
      const lift = Math.max(0, Math.sin(t * 0.64) + 0.38);
      const flap = Math.sin(t * 28);
      const closed = lift > 0 && flap > 0.1;
      const frame = closed ? "closed" : "butterfly";
      if (image.frame.name !== frame) {
        image.setFrame(frame);
      }
      image.setPosition(
        Math.round(x + Math.sin(t * 1.37) * lift * 14),
        Math.round(y - lift * (9 + Math.cos(t * 2.34) * 6) - Math.abs(flap) * lift),
      );
    }
    const dusk = Math.min(1, Math.max(0, (minutes - 17 * 60) / 120));
    for (const fire of this.fires) {
      const active = nearby(fire, view);
      fire.image.setVisible(active);
      if (!active) {
        continue;
      }
      const flicker = reduced ? 0 : 0.018 * Math.sin(this.seconds * 8 + fire.phase);
      fire.image.setAlpha(0.1 + dusk * 0.37 + flicker);
    }
  }
}
