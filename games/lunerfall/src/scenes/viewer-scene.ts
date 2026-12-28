import { createAnimationLab, phaserClip } from "@vibedgames/animation-lab";
import type Phaser from "phaser";
import { Scene, Scenes } from "phaser";

import { BASE_H, BASE_W, COLORS, HERO_ORIGIN_Y } from "../config.ts";
import { clipsFor, firstFrame, HERO_NAMES } from "../data/animations.ts";
import type { HeroName } from "../data/animations.ts";
import { STRIKE_FRAME, kitClipKey } from "../data/clip-timing.ts";
import { HEROES } from "../data/heroes.ts";
import { clipGameMs } from "../entities/player.ts";
import { HIT_BACK, HIT_DOWN, HIT_UP } from "../entities/player-body.ts";

interface Char {
  key: HeroName;
}

const CHARS: readonly Char[] = HERO_NAMES.map((key) => ({ key }));

const STAGE_X = BASE_W / 2;
const GROUND_Y = 214;
const HERO_SCALE_ED = 3.9;

const hotkeyFor = (char: Char, clip: string) => {
  const { kit } = HEROES[char.key];

  if (kit.swings.some((s) => s.clip === clip)) {
    return "J";
  }

  const sp = kit.special;

  if (sp.clip === clip || ("outClip" in sp && sp.outClip === clip)) {
    return "K";
  }

  switch (clip) {
    case "run": {
      return "← →";
    }

    case "jump": {
      return "↑ / Spc";
    }

    case "dash": {
      return "L";
    }

    default: {
      return "";
    }
  }
};

export class ViewerScene extends Scene {
  private lab?: ReturnType<typeof createAnimationLab>;
  private active = "";
  private sprite?: Phaser.GameObjects.Sprite;
  private fxLayer?: Phaser.GameObjects.Graphics;
  constructor() {
    super("viewer");
  }

  create() {
    this.add.rectangle(0, 0, BASE_W, BASE_H, 0x47_50_66).setOrigin(0);
    this.add.rectangle(0, BASE_H * 0.5, BASE_W, BASE_H * 0.5, 0x61_6d_83).setOrigin(0);
    this.add.rectangle(0, GROUND_Y, BASE_W, 2, COLORS.teal, 0.35).setOrigin(0, 0.5).setDepth(1);
    this.add.ellipse(STAGE_X, GROUND_Y + 2, 76, 16, COLORS.ink, 0.4).setDepth(2);
    this.fxLayer = this.add.graphics().setDepth(4);

    this.lab = createAnimationLab({
      title: "Lunerfall",
      canvas: this.game.canvas,
      afterRender: (draw) => {
        this.game.events.once("postrender", draw);
      },
      toggles: {
        Hitboxes: {
          overlay: true,
          initial: true,
          get: () => this.fxLayer?.visible ?? false,
          set: (enabled) => {
            this.fxLayer?.setVisible(enabled);
          },
        },
      },
      characters: CHARS.map((char) => ({
        id: char.key,
        clips: () =>
          clipsFor(this, char.key).map(({ clip }) => {
            const animation = this.anims.get(kitClipKey(this, char.key, clip));

            if (!animation) {
              throw new Error(`Missing animation: ${clip}`);
            }

            const gm = clipGameMs(HEROES[char.key], clip);

            const timeline = phaserClip(
              clip,
              animation,
              (frame) => {
                if (this.sprite?.texture.key !== char.key) {
                  this.sprite?.destroy();
                  this.sprite = this.add
                    .sprite(STAGE_X, GROUND_Y, char.key, firstFrame(this, char.key))
                    .setOrigin(0.5, HERO_ORIGIN_Y)
                    .setScale(HERO_SCALE_ED)
                    .setDepth(5);
                }

                this.sprite.setFrame(frame);
                const id = `${char.key}:${clip}`;

                if (this.active !== id) {
                  this.drawFx(char, clip);
                  this.active = id;
                }
              },
              gm ?? undefined,
            );

            const strike = STRIKE_FRAME.get(char.key)?.[clip];
            const time = strike === undefined ? undefined : timeline.frames[strike];

            return {
              ...timeline,
              events:
                time === undefined
                  ? []
                  : [{ time, label: `Strike · ${Math.round(time * 1000)} ms` }],
              key: hotkeyFor(char, clip),
              detail: `${animation.frames.length} frames · ${Math.round(
                animation.duration,
              )} ms authored${gm === null ? "" : ` · ${Math.round(gm)} ms gameplay`}`,
            };
          }),
      })),
    });
    this.events.once(Scenes.Events.SHUTDOWN, () => {
      this.lab?.dispose();
      this.sprite = undefined;
      this.active = "";
    });
  }
  override update(_time: number, delta: number) {
    this.lab?.tick(delta / 1000);
  }

  private drawFx(char: Char, clip: string) {
    const g = this.fxLayer;

    if (!g) {
      return;
    }

    g.clear();

    const { kit } = HEROES[char.key];
    const sw = kit.swings.find((s) => s.clip === clip);

    if (sw) {
      const S = HERO_SCALE_ED;
      const x0 = STAGE_X - HIT_BACK * S;
      const w = (HIT_BACK + sw.reach) * S;
      const y0 = GROUND_Y - HIT_UP * S;
      const h = (HIT_UP + HIT_DOWN) * S;
      g.fillStyle(COLORS.teal, 0.12).fillRect(x0, y0, w, h);
      g.lineStyle(1, COLORS.teal, 0.6).strokeRect(x0, y0, w, h);
    }

    const sp = kit.special;

    if (sp.clip === clip && sp.kind === "aoe") {
      const r = sp.radius * HERO_SCALE_ED;
      g.fillStyle(COLORS.magenta, 0.1).fillCircle(STAGE_X, GROUND_Y - 60, r);
      g.lineStyle(1, COLORS.magenta, 0.6).strokeCircle(STAGE_X, GROUND_Y - 60, r);
    }
  }
}
