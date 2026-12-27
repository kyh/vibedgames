import { BlendModes } from "phaser";
import type Phaser from "phaser";
import type { Vec } from "../shared/constants.ts";
import { SHOP_R } from "../shared/terrain.ts";
import type { Shops } from "../sys/shops.ts";
import { drawArrow, edgeSpot } from "./edge-pips.ts";
import type { EdgeLane } from "./edge-lane.ts";
import type { EdgeSpot } from "./edge-pips.ts";
import { SHOP_TINT } from "./tint.ts";
import { strokeRegularPolygon } from "./vector-shapes.ts";

const FONT = 'ui-monospace, "SF Mono", Menlo, monospace';
const PX_PER_M = 10;
const NEAR_ARROW = 15;
const FAR_ARROW = 8;
const LABEL_GAP = 34;
const SPIN = 0.00012;
const DASHES = 36;
const ARROW_DEPTH = 95;

const ARM_LINES = [
  [62, -9, 98, -9],
  [62, 9, 98, 9],
  [98, -20, 98, 20],
  [110, -20, 110, 20],
  [98, -20, 110, -20],
  [98, 20, 110, 20],
] as const;

const label = (scene: Phaser.Scene, size: number, depth: number) =>
  scene.add
    .text(0, 0, "", { color: "#a9ffc2", fontFamily: FONT, fontSize: `${size}px` })
    .setOrigin(0.5)
    .setResolution(2)
    .setDepth(depth)
    .setVisible(false);

const drawHull = (g: Phaser.GameObjects.Graphics) => {
  g.fillStyle(0x06_12_12, 0.9).fillCircle(0, 0, 62);
  g.lineStyle(2, SHOP_TINT, 0.95).strokeCircle(0, 0, 62);
  g.lineStyle(1, SHOP_TINT, 0.45).strokeCircle(0, 0, 50);
  g.lineStyle(1.6, SHOP_TINT, 0.9);
  strokeRegularPolygon(g, 0, 0, 30, 6, 0);

  for (let arm = 0; arm < 4; arm += 1) {
    const a = (arm * Math.PI) / 2;
    const cos = Math.cos(a);
    const sin = Math.sin(a);

    g.lineStyle(1.6, SHOP_TINT, 0.85);

    for (const [a0, c0, a1, c1] of ARM_LINES) {
      g.lineBetween(
        cos * a0 - sin * c0,
        sin * a0 + cos * c0,
        cos * a1 - sin * c1,
        sin * a1 + cos * c1,
      );
    }

    g.fillStyle(SHOP_TINT, 0.9).fillCircle(cos * 118, sin * 118, 2.6);
    g.lineStyle(1, SHOP_TINT, 0.4);
    g.lineBetween(cos * 30, sin * 30, cos * 50, sin * 50);
  }
};

const drawRim = (g: Phaser.GameObjects.Graphics) => {
  g.fillStyle(SHOP_TINT, 0.035).fillCircle(0, 0, SHOP_R);
  g.lineStyle(1.6, SHOP_TINT, 0.6);

  for (let i = 0; i < DASHES; i += 1) {
    const a = (i / DASHES) * Math.PI * 2;
    g.beginPath();
    g.arc(0, 0, SHOP_R, a, a + (Math.PI / DASHES) * 1.1);
    g.strokePath();
  }
};

interface Station {
  spot: Vec;
  hull: Phaser.GameObjects.Graphics;
  rim: Phaser.GameObjects.Graphics;
  sign: Phaser.GameObjects.Text;
}

/** The shops in the world, and the arrows at the screen's edge that lead to
 *  them: a big one with its distance to the nearest, small ones to the rest. */
export class ShopView {
  private readonly scene: Phaser.Scene;

  private readonly shops: Shops;

  private readonly lane: EdgeLane;

  private stations: Station[] = [];

  private built: readonly Vec[] = [];

  private readonly arrows: Phaser.GameObjects.Graphics;

  private readonly name: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, shops: Shops, lane: EdgeLane) {
    this.lane = lane;
    this.scene = scene;
    this.shops = shops;
    this.arrows = scene.add.graphics().setDepth(ARROW_DEPTH);
    this.name = label(scene, 12, ARROW_DEPTH);
  }

  /** Once per frame. Arrows only show in flight. */
  update(spots: readonly Vec[], now: number, inFlight: boolean) {
    if (spots !== this.built) {
      this.build(spots);
    }

    for (const st of this.stations) {
      st.hull.setRotation(now * SPIN);
      st.rim.setRotation(-now * SPIN * 0.6);
      st.rim.setAlpha(0.8 + 0.2 * Math.sin(now / 420));
    }

    this.arrows.clear();
    this.name.setVisible(false);

    if (inFlight && !this.shops.dock) {
      this.lead(now);
    }
  }

  private build(spots: readonly Vec[]) {
    for (const st of this.stations) {
      st.hull.destroy();
      st.rim.destroy();
      st.sign.destroy();
    }

    this.built = spots;

    this.stations = spots.map((spot) => {
      const hull = this.scene.add.graphics().setPosition(spot.x, spot.y).setDepth(3);
      const rim = this.scene.add.graphics().setPosition(spot.x, spot.y).setDepth(2);
      rim.setBlendMode(BlendModes.ADD);
      drawHull(hull);
      drawRim(rim);

      const sign = label(this.scene, 13, 4)
        .setPosition(spot.x, spot.y + 142)
        .setText("SHOP")
        .setLetterSpacing(4)
        .setVisible(true);

      return { hull, rim, sign, spot };
    });
  }

  private lead(now: number) {
    const cam = this.scene.cameras.main;
    const s = 1 / Math.max(0.01, cam.zoom);
    const near = this.shops.nearest();

    if (!near) {
      return;
    }

    const at = edgeSpot(cam.worldView, s, near.spot);

    if (at) {
      this.leadNearest(this.lane.place(at, NEAR_ARROW * 1.6 * s), near.dist, s, now);
    }

    for (const spot of this.built) {
      const far = spot === near.spot ? null : edgeSpot(cam.worldView, s, spot);

      if (far) {
        const room = FAR_ARROW * 1.4 * s;
        drawArrow(this.arrows, this.lane.place(far, room), FAR_ARROW * s, SHOP_TINT, 0.42);
      }
    }
  }

  private leadNearest(at: EdgeSpot, dist: number, s: number, now: number) {
    const ready = this.shops.canBuy();
    const beat = ready ? 0.5 + 0.5 * Math.sin(now / 160) : 0;
    const size = NEAR_ARROW * s * (1 + beat * 0.25);
    this.arrows.fillStyle(0x02_05_0e, 0.55).fillCircle(at.x, at.y, size * 1.5);
    drawArrow(this.arrows, at, size, SHOP_TINT, ready ? 1 : 0.8);
    this.arrows.lineStyle(1.4 * s, SHOP_TINT, 0.35 + beat * 0.5);
    this.arrows.strokeCircle(at.x, at.y, size * 1.5);
    const meters = `${Math.round(dist / PX_PER_M)}m`;
    this.name
      .setText(ready ? `UPGRADE READY · ${meters}` : `SHOP · ${meters}`)
      .setScale(s)
      .setAlpha(ready ? 1 : 0.8)
      .setVisible(true);
    const half = this.name.displayWidth / 2;
    const view = this.scene.cameras.main.worldView;
    const x = at.x - Math.cos(at.ang) * (LABEL_GAP * s + half * Math.abs(Math.cos(at.ang)));
    this.name.setPosition(
      Math.max(view.x + half + 8 * s, Math.min(view.right - half - 8 * s, x)),
      at.y - Math.sin(at.ang) * LABEL_GAP * s,
    );
  }
}
