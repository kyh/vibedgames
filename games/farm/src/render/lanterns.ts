import { Scenes } from "phaser";
import { TILE, DEPTH } from "../config";
import type { GameScene } from "../scenes/game-scene";
import { REQUESTS } from "../systems/requests";
import type { Request } from "../systems/requests";
import { mountGardenTrail } from "./garden-trail";

// A floating light marks a walkable approach without introducing a new solid prop.
export const mountLanterns = (game: GameScene) => {
  mountGardenTrail(game);
  const ribbons = { fall: 0xff_76_3e, spring: 0xff_92_ae, summer: 0x92_e5_50, winter: 0x97_e2_ff };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lamps = REQUESTS.map((request) => {
    const { x, y } = request.place;
    const lamp = game.add
      .graphics()
      .setDepth(DEPTH.particles)
      .setPosition(x * TILE - 7, y * TILE - 7);
    const glow = game.add
      .graphics()
      .setDepth(DEPTH.night + 1)
      .setPosition(lamp.x, lamp.y);
    const paint = () => {
      const lit = game.completedRequests.has(request.id);
      lamp.clear();
      lamp.lineStyle(1, 0x43_25_1b).strokeRoundedRect(-2, -8, 4, 5, 2);
      lamp
        .fillStyle(0x44_22_1b)
        .fillRect(-4, -5, 8, 11)
        .fillRect(-5, -4, 10, 2)
        .fillRect(-5, 4, 10, 2);
      lamp.fillStyle(0xd6_87_36).fillRect(-3, -5, 6, 1).fillRect(-3, 4, 6, 1);
      lamp.fillStyle(lit ? 0xff_9b_18 : 0x86_51_37).fillRect(-3, -2, 6, 6);
      lamp.fillStyle(lit ? 0xff_f3_88 : 0xc9_91_57).fillRect(-2, -2, 4, 5);
      lamp.fillStyle(lit ? 0xff_fe_e1 : 0xff_dc_93).fillRect(-2, -2, 1, 3);
      glow.setVisible(lit);
      if (lit) {
        const earned = game.trailSeason.page(game.day).ribbons ?? [];
        for (const [i, season] of earned.entries()) {
          const dx = 3 * i - Math.floor(earned.length * 1.5);
          const height = 4 + (i % 2);
          lamp.fillStyle(0x56_34_24).fillRect(dx, 6, 3, height);
          lamp.fillStyle(ribbons[season]).fillRect(dx, 6, 2, height - 1);
        }
      }
    };
    glow.fillStyle(0xff_b2_2b, 0.09);
    for (const r of [19, 14, 10, 8, 6]) {
      glow.fillCircle(0, 0, r);
    }
    glow.fillStyle(0xff_f8_b2, 0.94).fillRect(-2, -1, 4, 4);
    paint();
    if (!reduced) {
      game.tweens.add({
        alpha: 0.57,
        duration: 850 + x,
        ease: "Sine.InOut",
        repeat: -1,
        targets: glow,
        yoyo: true,
      });
    }
    return { paint, request };
  });
  const light = (request: Request) => lamps.find((l) => l.request === request)?.paint();
  game.events.on("lantern-lit", light);
  const refresh = () => {
    for (const lamp of lamps) {
      lamp.paint();
    }
  };
  game.events.on("trail-ribbon", refresh);
  game.events.once(Scenes.Events.SHUTDOWN, () => {
    game.events.off("trail-ribbon", refresh);
    game.events.off("lantern-lit", light);
  });
};
