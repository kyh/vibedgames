import type Phaser from "phaser";
import { DEPTH, TILE } from "../config";
import { seasonOfDay } from "../data/calendar";
import type { GameScene } from "../scenes/game-scene";
import { Sound } from "./audio";

export const SKETCH_STOPS = [
  { fall: { x: 7, y: 78 }, key: "sketch1", summer: { x: 21, y: 79 } },
  { fall: { x: 30, y: 80 }, key: "sketch2", summer: { x: 27, y: 75 } },
  { fall: { x: 43, y: 78 }, key: "sketch3", summer: { x: 34, y: 79 } },
] as const;

type Walk = Pick<GameScene, "day" | "trailSeason" | "completedRequests">;
type Stop = (typeof SKETCH_STOPS)[number];

const theme = (walk: Walk) => {
  if (!walk.completedRequests.has("garden")) {
    return null;
  }
  const season = seasonOfDay(walk.day);
  return season === "summer" || season === "fall" ? season : null;
};

// A page isn't an inventory item. Remember the individual find so a return
// trip (including a save reload) cannot count the same sketch twice.
export const collectSketch = (walk: Walk, stop: Stop, x: number, y: number): boolean => {
  const season = theme(walk);
  if (!season || Math.hypot(x - stop[season].x - 0.5, y - stop[season].y - 0.5) > 1.1) {
    return false;
  }
  const { counts } = walk.trailSeason.page(walk.day);
  if (counts[stop.key]) {
    return false;
  }
  counts[stop.key] = 1;
  walk.trailSeason.add(walk.day, "garden");
  return true;
};

const paintPage = (art: Phaser.GameObjects.Graphics, fall: boolean) => {
  art.clear();
  art
    .fillStyle(fall ? 0xff_75_2a : 0xff_e6_40, 0.2)
    .fillCircle(0, 0, 11)
    .fillCircle(0, 0, 8);
  art.fillStyle(0x53_31_21).fillRect(-6, -7, 12, 14).fillRect(-5, 7, 9, 1);
  art.fillStyle(0xff_e5_a0).fillRect(-5, -6, 10, 12);
  art.fillStyle(0xff_fa_d9).fillRect(-5, -6, 9, 10);
  art.fillStyle(0xbe_8d_56).fillRect(2, 3, 3, 1).fillRect(2, 4, 1, 2);
  if (fall) {
    // A pressed maple leaf.
    art.fillStyle(0xd5_44_20).fillRect(-1, -4, 2, 8).fillRect(-3, -2, 6, 4).fillRect(-4, -1, 8, 2);
    art.fillStyle(0xff_94_22).fillRect(-2, -2, 2, 3).fillRect(-4, -2, 1, 1).fillRect(3, -2, 1, 1);
  } else {
    // A sunflower with a turned leaf.
    art.fillStyle(0x48_89_41).fillRect(-1, 0, 1, 4).fillRect(-3, 2, 2, 1);
    art.fillStyle(0xf6_a5_14).fillRect(-2, -5, 4, 7).fillRect(-4, -3, 8, 3);
    art.fillStyle(0x7d_42_1f).fillRect(-2, -3, 4, 3);
  }
  art.fillStyle(0xff_ff_d5).fillRect(6, -7, 5, 1).fillRect(8, -9, 1, 5).fillRect(-9, 3, 2, 2);
};

export const mountGardenTrail = (game: GameScene): void => {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pages = SKETCH_STOPS.map((stop) => ({
    art: game.add
      .graphics()
      .setDepth(DEPTH.night + 1)
      .setVisible(false),
    stop,
  }));
  let painted: ReturnType<typeof theme> = null;
  const update = (time: number) => {
    const season = theme(game);
    if (!season && !painted) {
      return;
    }
    const { counts } = game.trailSeason.page(game.day);
    for (const { art, stop } of pages) {
      if (season && painted !== season) {
        paintPage(art, season === "fall");
      }
      if (!season || counts[stop.key]) {
        art.setVisible(false);
        continue;
      }
      const { x, y } = stop[season];
      const lift = reduced ? 0 : Math.round(2 * Math.sin(time / 440 + x));
      art.setVisible(true).setPosition((x + 0.5) * TILE, y * TILE + lift);
      if (
        !game.controlsPaused &&
        !game.uiOpen &&
        collectSketch(game, stop, game.player.x / TILE, game.player.y / TILE)
      ) {
        art.setVisible(false);
        Sound.harvest();
        const count = counts.garden ?? 0;
        game.toast(
          count === pages.length
            ? "Sketch complete! Sign at the lantern."
            : `Hazel’s sister’s sketch · ${count}/${pages.length}`,
          "#fff3a4",
        );
        game.requestSave();
      }
    }
    painted = season;
  };
  game.events.on("postupdate", update);
  game.events.once("shutdown", () => game.events.off("postupdate", update));
};
