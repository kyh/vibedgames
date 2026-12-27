import type Phaser from "phaser";
import type { SharedState } from "../shared/constants.ts";
import type { Cargo } from "../sys/cargo.ts";
import { drawArrow, edgeSpot } from "./edge-pips.ts";
import type { EdgeLane } from "./edge-lane.ts";

const FONT = 'ui-monospace, "SF Mono", Menlo, monospace';
const TINT = 0xff_d1_66;
const DEPTH = 96;
const ARROW = 11;
const RING_R = 90;
const LABEL_GAP = 26;

const SETTLE_MS = 2000;
const PILE_R = 320;
const URGENT_MS = 10_000;

/** The way back to what I dropped when I died: an arrow at the screen's edge
 *  with how much there is and how long it lasts, and a ring round the pile
 *  itself. Gone once the ore is, whoever took it. */
export class WreckView {
  private readonly scene: Phaser.Scene;

  private readonly cargo: Cargo;

  private readonly world: SharedState;

  private readonly lane: EdgeLane;

  private readonly gfx: Phaser.GameObjects.Graphics;

  private readonly name: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, cargo: Cargo, world: SharedState, lane: EdgeLane) {
    this.scene = scene;
    this.cargo = cargo;
    this.world = world;
    this.lane = lane;
    this.gfx = scene.add.graphics().setDepth(DEPTH);
    this.name = scene.add
      .text(0, 0, "", { color: "#ffd166", fontFamily: FONT, fontSize: "12px" })
      .setOrigin(0.5)
      .setResolution(2)
      .setDepth(DEPTH)
      .setVisible(false);
  }

  update(now: number, shown: boolean) {
    this.gfx.clear();
    this.name.setVisible(false);
    const { wreck } = this.cargo;

    if (!wreck) {
      return;
    }

    const left = wreck.until - now;
    const settled = now - wreck.at > SETTLE_MS;

    const there = this.world.shards.some((s) => Math.hypot(s.x - wreck.x, s.y - wreck.y) < PILE_R);

    if (left <= 0 || (settled && !there)) {
      this.cargo.wreck = null;

      return;
    }

    if (!shown) {
      return;
    }

    const cam = this.scene.cameras.main;
    const s = 1 / Math.max(0.01, cam.zoom);
    const alpha = left < URGENT_MS ? 0.6 + 0.4 * Math.sin(now / 110) : 0.95;
    const wanted = edgeSpot(cam.worldView, s, wreck);
    this.name.setText(`YOUR ORE ${wreck.count} · ${Math.ceil(left / 1000)}s`).setScale(s);

    if (wanted) {
      const at = this.lane.place(wanted, ARROW * 1.6 * s);
      const half = this.name.displayWidth / 2;
      const view = cam.worldView;
      const x = at.x - Math.cos(at.ang) * (LABEL_GAP * s + half * Math.abs(Math.cos(at.ang)));
      drawArrow(this.gfx, at, ARROW * s, TINT, alpha);
      this.name.setPosition(
        Math.max(view.x + half + 8 * s, Math.min(view.right - half - 8 * s, x)),
        at.y - Math.sin(at.ang) * LABEL_GAP * s,
      );
    } else {
      this.gfx.lineStyle(1.4 * s, TINT, alpha * 0.7).strokeCircle(wreck.x, wreck.y, RING_R);
      this.name.setPosition(wreck.x, wreck.y - RING_R - 12 * s);
    }

    this.name.setAlpha(alpha).setVisible(true);
  }
}
