import type Phaser from "phaser";
import { SHIP_RADIUS } from "../shared/constants.ts";
import { PATHS, TREES, pathDepth } from "../shared/upgrades.ts";
import type { Path, Skills } from "../shared/upgrades.ts";

const R = SHIP_RADIUS;

const barrels = (g: Phaser.GameObjects.Graphics, tier: number, s: number, sw: number) => {
  g.lineStyle(sw * 1.4, TREES.gunner.tint, 1);
  g.lineBetween(R * 0.3 * s, -4 * s, (R + 2) * s, -4 * s);
  g.lineBetween(R * 0.3 * s, 4 * s, (R + 2) * s, 4 * s);

  if (tier >= 2) {
    g.lineBetween(R * s, 0, (R + 5) * s, 0);
  }

  if (tier >= 3) {
    g.fillStyle(0xff_ff_ff, 1);
    g.fillCircle((R + 3) * s, -4 * s, 1.3 * s);
    g.fillCircle((R + 3) * s, 4 * s, 1.3 * s);
    g.fillCircle((R + 6) * s, 0, 1.5 * s);
  }
};

const jaws = (g: Phaser.GameObjects.Graphics, tier: number, s: number, sw: number) => {
  g.lineStyle(sw * 1.4, TREES.miner.tint, 1);
  const reach = R + 3 + tier * 1.5;

  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(1 * s, side * (R - 1) * s);
    g.lineTo((R + 1) * s, side * (R - 1) * s);
    g.lineTo(reach * s, side * 2.5 * s);
    g.strokePath();

    if (tier >= 2) {
      g.lineBetween((R + 1) * s, side * (R - 1) * s, (R - 1) * s, side * 4 * s);
    }
  }

  if (tier >= 3) {
    g.fillStyle(TREES.miner.tint, 1).fillCircle((R + 3) * s, 0, 2 * s);
  }
};

const plates = (g: Phaser.GameObjects.Graphics, tier: number, s: number, sw: number) => {
  const { tint } = TREES.tank;

  for (const side of [-1, 1]) {
    for (let k = 0; k < Math.min(2, tier); k += 1) {
      const out = R + 2 + k * 2.6;
      g.lineStyle(sw * 1.6, tint, 1 - k * 0.25);
      g.beginPath();
      g.arc(0, 0, out * s, side * 0.55, side * 2.2, side < 0);
      g.strokePath();
    }
  }

  if (tier >= 3) {
    g.lineStyle(sw * 2, 0xff_ff_ff, 0.95);
    g.beginPath();
    g.moveTo((R - 1) * s, -6 * s);
    g.lineTo((R + 5) * s, 0);
    g.lineTo((R - 1) * s, 6 * s);
    g.strokePath();
  }
};

const fins = (g: Phaser.GameObjects.Graphics, tier: number, s: number, sw: number) => {
  g.lineStyle(sw * 1.4, TREES.raider.tint, 1);

  for (const side of [-1, 1]) {
    for (let k = 0; k < tier; k += 1) {
      const back = -R + 4 - k * 3.4;
      g.lineBetween(back * s, side * 4 * s, (back - 5) * s, side * (9 + k) * s);
    }
  }
};

const FITTINGS: Record<Path, typeof barrels> = {
  gunner: barrels,
  miner: jaws,
  raider: fins,
  tank: plates,
};

/** What each path adds to a hull, in the path's colour: guns at the nose, jaws
 *  for a digger, plates for a tank, fins for a raider. Drawn at scale `s`, nose
 *  to +x. */
export const drawFittings = (
  g: Phaser.GameObjects.Graphics,
  skills: Skills,
  s: number,
  sw: number,
) => {
  for (const path of PATHS.toReversed()) {
    const depth = pathDepth(skills, path);

    if (depth > 0) {
      FITTINGS[path](g, depth, s, sw);
    }
  }
};
