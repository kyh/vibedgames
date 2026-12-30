import type Phaser from "phaser";
import { AUTO, Game } from "phaser";
import { createExplosion2d } from "../effects/explosion-2d/explosion-2d.ts";
import { createHitBurst2d } from "../effects/hit-burst-2d/hit-burst-2d.ts";
import { createLandingPuff2d } from "../effects/landing-puff-2d/landing-puff-2d.ts";
import { createLightning2d } from "../effects/lightning-2d/lightning-2d.ts";
import { createShockRing2d } from "../effects/shock-ring-2d/shock-ring-2d.ts";
import { createSlashArc2d } from "../effects/slash-arc-2d/slash-arc-2d.ts";
import type { Stage } from "./main.ts";

const FLOOR = 282;

interface Demo {
  /** The part the frame sheet shows, and the two moments it shows in the other scenes, in seconds. */
  sheet?: Stage["sheet"];
  /** How far the camera zooms in on the hero. */
  close?: number;
  duration: number;
  setup: (scene: Phaser.Scene) => (delta: number, time: number) => void;
}

interface Running {
  parent: HTMLElement;
  place: string;
  size: { height: number; width: number };
}

const crossed = (from: number, time: number, at: number) => from < at && time >= at;

const hero = (scene: Phaser.Scene, x: number, y: number, color: number) => {
  const body = scene.add.graphics().setPosition(x, y).setDepth(20);
  body.fillStyle(0x20_18_24, 1).fillRoundedRect(-17, -67, 34, 67, 15);
  body.fillStyle(color, 1).fillRoundedRect(-14, -64, 28, 61, 12);
  body.fillStyle(0xf2_cf_a8, 1).fillRoundedRect(-9, -59, 19, 17, 7);

  return body;
};

const played =
  (play: (moment: (at: number) => boolean) => void, update: (delta: number) => void) =>
  (delta: number, time: number) => {
    update(delta);
    play((at) => crossed(time - delta, time, at));
  };

const demos = {
  "explosion-2d": {
    duration: 1.3,
    sheet: { from: 0.05, peaks: [0.12, 0.3], until: 1 },
    setup: (scene) => {
      const effect = createExplosion2d(scene);

      return played((at) => {
        if (at(0.05)) {
          effect.play(320, 200, 82);
        }
      }, effect.update);
    },
  },
  "hit-burst-2d": {
    close: 1.7,
    duration: 1.2,
    sheet: { from: 0.05, peaks: [0.1, 0.68], until: 0.95 },
    setup: (scene) => {
      const effect = createHitBurst2d(scene);
      hero(scene, 230, FLOOR, 0x4a_7f_c9);
      hero(scene, 330, FLOOR, 0xb0_4a_4a);

      return played((at) => {
        if (at(0.05)) {
          effect.play(316, FLOOR - 38, -0.1);
        }

        if (at(0.6)) {
          effect.play(316, FLOOR - 42, -0.25, true);
        }
      }, effect.update);
    },
  },
  "landing-puff-2d": {
    close: 1.7,
    duration: 0.9,
    sheet: { from: 0.24, peaks: [0.36, 0.45], until: 0.66 },
    setup: (scene) => {
      const effect = createLandingPuff2d(scene);
      const body = hero(scene, 320, FLOOR, 0x4a_7f_c9);
      let time = 0;

      return played(
        (at) => {
          if (at(0.3)) {
            effect.play(320, FLOOR, 1);
          }
        },
        (delta) => {
          time += delta;
          body.y = FLOOR - 110 * Math.max(0, 1 - (time / 0.3) ** 2);
          effect.update(delta);
        },
      );
    },
  },
  "lightning-2d": {
    duration: 1,
    sheet: { from: 0.05, peaks: [0.17, 0.66], until: 0.8 },
    setup: (scene) => {
      const effect = createLightning2d(scene);
      hero(scene, 120, FLOOR, 0x4a_7f_c9);
      hero(scene, 400, FLOOR, 0xb0_4a_4a);
      hero(scene, 530, FLOOR, 0xb0_4a_4a);

      return played((at) => {
        if (at(0.05)) {
          effect.play({ x: 140, y: FLOOR - 44 }, { x: 400, y: FLOOR - 38 });
        }

        if (at(0.13)) {
          effect.play({ x: 400, y: FLOOR - 38 }, { x: 530, y: FLOOR - 40 });
        }

        if (at(0.6)) {
          effect.play({ x: 420, y: 10 }, { x: 400, y: FLOOR - 40 });
        }
      }, effect.update);
    },
  },
  "shock-ring-2d": {
    duration: 1.2,
    sheet: { from: 0.05, peaks: [0.14, 0.72], until: 0.9 },
    setup: (scene) => {
      const upright = createShockRing2d(scene);
      const flat = createShockRing2d(scene, { flatten: 0.3 });

      return played(
        (at) => {
          if (at(0.05)) {
            upright.play(320, 180, 120);
          }

          if (at(0.6)) {
            flat.play(320, FLOOR, 170);
          }
        },
        (delta) => {
          upright.update(delta);
          flat.update(delta);
        },
      );
    },
  },
  "slash-arc-2d": {
    close: 1.7,
    duration: 1,
    sheet: { from: 0.05, peaks: [0.1, 0.55], until: 0.74 },
    setup: (scene) => {
      const effect = createSlashArc2d(scene);
      hero(scene, 290, FLOOR, 0x4a_7f_c9);

      return played((at) => {
        if (at(0.05)) {
          effect.play({ x: 296, y: FLOOR - 40 }, 0, 92);
        }

        if (at(0.5)) {
          effect.play({ x: 296, y: FLOOR - 40 }, 0, 92, true);
        }
      }, effect.update);
    },
  },
} satisfies Record<string, Demo>;

export const demos2d = new Map<string, Demo>(Object.entries(demos));

const PLACES = {
  busy: { floor: 0x5b_7a_3c, sky: 0x8f_c4_d8 },
  dark: { floor: 0x2a_31_42, sky: 0x0c_10_19 },
  day: { floor: 0xa8_90_68, sky: 0xd6_e6_ee },
} as const;

const isPlace = (name: string): name is keyof typeof PLACES => name in PLACES;

const backdrop = (scene: Phaser.Scene, place: string, { height, width }: Running["size"]) => {
  const look = PLACES[isPlace(place) ? place : "day"];
  scene.add.rectangle(0, 0, width, height, look.sky).setOrigin(0);

  if (place === "busy") {
    const colors = [0xd9_5a_4e, 0xe8_c2_4a, 0x4a_a3_d9, 0x7a_5a_d0, 0xf4_f4_f4, 0x3f_7d_46];

    for (let i = 0; i < 40; i += 1) {
      const tall = 40 + ((i * 53) % 190);
      scene.add
        .rectangle((i * 97) % width, FLOOR, 34, tall, colors[i % colors.length] ?? 0xff_ff_ff)
        .setOrigin(0.5, 1);
    }
  }

  scene.add.rectangle(0, FLOOR, width, height - FLOOR, look.floor).setOrigin(0);
};

const drawCounter = (canvas: HTMLCanvasElement) => {
  const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
  let count = 0;

  if (gl) {
    const drawArrays = gl.drawArrays.bind(gl);
    const drawElements = gl.drawElements.bind(gl);

    gl.drawArrays = (...of) => {
      count += 1;
      drawArrays(...of);
    };

    gl.drawElements = (...of) => {
      count += 1;
      drawElements(...of);
    };
  }

  return () => {
    const seen = count;
    count = 0;

    return seen;
  };
};

export const run2d = async (demo: Demo, { parent, place, size }: Running) => {
  const ready = Promise.withResolvers<(delta: number, time: number) => void>();

  const game = new Game({
    ...size,
    audio: { noAudio: true },
    banner: false,
    parent,
    render: { preserveDrawingBuffer: true },
    scene: {
      create(this: Phaser.Scene) {
        backdrop(this, place, size);
        this.cameras.main
          .setZoom(demo.close ?? 1)
          .centerOn(320, demo.close === undefined ? size.height / 2 : 226);
        ready.resolve(demo.setup(this));
      },
    },
    type: AUTO,
  });

  const advance = await ready.promise;
  game.loop.stop();
  let now = performance.now();
  let time = 0;
  let calls = 0;
  const drawn = drawCounter(game.canvas);
  game.step(now, 0);
  const still = drawn();

  const stage: Stage = {
    calls: () => calls,
    canvas: game.canvas,
    duration: demo.duration,
    sheet: demo.sheet,
    step: (seconds) => {
      time += seconds;

      if (time > demo.duration + 0.6) {
        time = seconds;
      }

      now += seconds * 1000;
      advance(seconds, time);
      game.step(now, seconds * 1000);
      calls = drawn() - still;
    },
  };

  return stage;
};
