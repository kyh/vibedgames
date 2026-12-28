import type Phaser from "phaser";
import type { Scene } from "phaser";
import { BlendModes } from "phaser";

import { BASE_H, BASE_W } from "../config.ts";
import { canvasTexture } from "../render/terrain.ts";
import { REDUCED_MOTION } from "../sys/screen.ts";

const EDGE = "lf-edge";
const BEAM = "lf-beam";
const STEPS = 12;

const paintEdge = (scene: Scene) => {
  if (scene.textures.exists(EDGE)) {
    return;
  }

  const w = 120;
  const h = 68;
  const texture = canvasTexture(scene, EDGE, w, h);

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const d = Math.max(Math.abs(x / (w - 1) - 0.5), Math.abs(y / (h - 1) - 0.5)) * 2;
      const round = Math.hypot(x / (w - 1) - 0.5, y / (h - 1) - 0.5) * 1.42;
      const a = Math.max(0, d * 0.4 + round * 0.75 - 0.72) / 0.43;
      texture.context.fillStyle = `rgba(255,255,255,${(Math.round(Math.min(1, a) * STEPS) / STEPS).toFixed(2)})`;
      texture.context.fillRect(x, y, 1, 1);
    }
  }

  texture.refresh();
};

const paintBeam = (scene: Scene) => {
  if (scene.textures.exists(BEAM)) {
    return;
  }

  const texture = canvasTexture(scene, BEAM, 128, 1);

  for (let x = 0; x < 128; x += 1) {
    const lead = x / 127;
    texture.context.fillStyle = `rgba(255,255,255,${(lead ** 2.2 * (lead > 0.94 ? (1 - lead) / 0.06 : 1)).toFixed(3)})`;
    texture.context.fillRect(x, 0, 1, 1);
  }

  texture.refresh();
};

/** Light that belongs to the whole screen: flashes, the dawn that sweeps through, danger at the edges. */
export class ScreenFx {
  private readonly scene: Scene;
  private readonly veil: Phaser.GameObjects.Rectangle;
  private readonly edge: Phaser.GameObjects.Image;
  private readonly beam: Phaser.GameObjects.Image;
  private readonly dark: Phaser.GameObjects.Rectangle;
  private heat = 0;

  constructor(scene: Scene) {
    this.scene = scene;
    paintEdge(scene);
    paintBeam(scene);
    this.veil = scene.add
      .rectangle(0, 0, BASE_W, BASE_H, 0xff_ff_ff)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(72)
      .setAlpha(0);
    this.dark = scene.add
      .rectangle(0, 0, BASE_W, BASE_H, 0x05_07_0b)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(57)
      .setAlpha(0);
    this.edge = scene.add
      .image(0, 0, EDGE)
      .setOrigin(0)
      .setDisplaySize(BASE_W, BASE_H)
      .setScrollFactor(0)
      .setDepth(71)
      .setAlpha(0);
    this.beam = scene.add
      .image(0, 0, BEAM)
      .setOrigin(0)
      .setDisplaySize(BASE_W * 0.8, BASE_H)
      .setScrollFactor(0)
      .setDepth(70)
      .setBlendMode(BlendModes.ADD)
      .setVisible(false);
  }

  /** Night closes over everything but the one who fell, in the time a blink takes. */
  mourn() {
    this.scene.tweens.add({ alpha: 0.66, duration: 80, targets: this.dark });
  }

  flash(color: number, alpha: number, ms: number) {
    const peak = REDUCED_MOTION.matches ? alpha * 0.35 : alpha;
    this.scene.tweens.killTweensOf(this.veil);
    this.veil.setFillStyle(color).setAlpha(peak);
    this.scene.tweens.add({ alpha: 0, duration: ms, ease: "Quad.easeOut", targets: this.veil });
  }

  /** First light, left to right. */
  dawn(color: number) {
    if (REDUCED_MOTION.matches) {
      return;
    }

    this.scene.tweens.killTweensOf(this.beam);
    this.beam
      .setTint(color)
      .setAlpha(0.8)
      .setX(-BASE_W * 0.8)
      .setVisible(true);
    this.scene.tweens.add({
      duration: 900,
      ease: "Sine.easeIn",
      onComplete: () => {
        this.beam.setVisible(false);
      },
      targets: this.beam,
      x: BASE_W,
    });
  }

  /** The rim of the view beats red while one heart is left. */
  update(dt: number, hearts: number, alive: boolean) {
    const now = this.scene.time.now / 1000;
    const danger = alive && hearts > 0 && hearts <= 1;
    const beat = 0.24 + 0.16 * Math.max(0, Math.sin(now * 5.2));
    const want = danger ? beat : 0;
    this.heat += (want - this.heat) * (1 - Math.exp(-7 * dt));
    this.edge.setTint(0xb0_10_38).setAlpha(this.heat);
  }
}
