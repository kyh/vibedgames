import * as T from "three";
import { bolt } from "./bolts.ts";
import { dust } from "./dust.ts";
import { flames } from "./flames.ts";
import { shards } from "./rubble.ts";
import { skinOf } from "./skin.ts";
import { embers, sparks } from "./sparks.ts";
import { spike } from "./spikes.ts";
import type { Body, Stage } from "./types.ts";

export interface Ailing {
  /** Seconds left of each. */
  burn: number;
  chill: number;
  shock: number;
  root: number;
  /** Health: 0 puts everything out. */
  h: number;
}

const spot = new T.Vector3();
const other = new T.Vector3();
const foot = new T.Vector3();

const ease = (value: number, left: number, dt: number, speed: number) =>
  left > 0 ? Math.min(1, value + dt * speed, 0.1 + left * 4) : Math.max(0, value - dt * 5);

/** What lingers on one fighter: fire, frost, sparks and solid ice. Update it every frame. */
export const createStates = (stage: Stage, body: Body) => {
  const skin = skinOf(body.model, stage);
  const shown = skin.uniforms.states.value;
  let fire = 0;
  let cold = 0;
  let spark = 0;
  let bound = false;

  const edge = () => {
    body.foot(foot);

    for (let i = 0; i < 6; i += 1) {
      skin.point(spot);
      const high = spot.y - foot.y;

      if (high < 0.55 || (high > 1 && high < 1.35)) {
        return;
      }
    }
  };

  const freeze = (root: number) => {
    body.foot(foot);

    for (let i = 0; i < 5; i += 1) {
      const turn = (i / 5) * Math.PI * 2 + Math.random() * 0.5;
      const near = 0.2 + Math.random() * 0.2;
      spot.set(foot.x + Math.cos(turn) * near, 0, foot.z + Math.sin(turn) * near);

      spike(stage, {
        at: spot,
        color: "#5fb4e6",
        delay: Math.random() * 0.08,
        hold: root,
        lean: turn,
        melts: 0.06,
        tall: 0.2 + Math.random() ** 2 * 0.3,
        tilt: 0.25 + Math.random() * 0.45,
        wide: 0.06 + Math.random() * 0.08,
      });
    }
  };

  const shatter = () => {
    body.foot(foot).setY(0.5);

    shards(stage, {
      at: foot,
      color: "#7cc6ef",
      count: 40,
      life: [0.8, 1.5],
      radius: 0.4,
      size: [0.03, 0.1],
      speed: [1.5, 4.5],
      spread: 1.6,
    });

    const mist = { color: "#c6def0", count: 3, density: 0.18, life: [0.35, 0.7] as const };
    dust(stage, { ...mist, at: foot, size: [0.3, 0.5], speed: [1, 2] });
  };

  return {
    clear: () => {
      shown.set(0, 0, 0, 0);
      bound = false;
    },
    update: ({ burn, chill, h, root, shock }: Ailing, dt: number) => {
      const lives = h > 0;
      shown.x = lives ? ease(shown.x, burn, dt, 7) : Math.max(0, shown.x - dt * 3);
      shown.y = lives ? ease(shown.y, chill, dt, 5) : Math.max(0, shown.y - dt * 3);
      shown.z = lives ? ease(shown.z, shock, dt, 12) : Math.max(0, shown.z - dt * 6);
      const held = lives && root > 0;
      shown.w = held ? Math.min(1, shown.w + dt * 7) : 0;

      if (held && !bound) {
        freeze(root);
      } else if (!held && bound) {
        shatter();
      }

      bound = held;
      const calm = stage.reduced ? 0.4 : 1;
      fire += dt * shown.x * 24 * calm;
      cold += dt * shown.y * 5 * calm;
      spark += dt * shown.z * 13 * calm;

      while (fire > 1) {
        fire -= 1;
        edge();

        flames(stage, {
          at: spot,
          count: 1,
          life: [0.3, 0.55],
          rise: 0.5,
          size: [0.09, 0.19],
          speed: 0.15,
          tall: 1.9,
        });

        if (Math.random() < 0.5) {
          embers(stage, {
            at: spot,
            color: "#ff8a36",
            count: 1,
            life: [0.5, 1.1],
            speed: [0.3, 0.9],
          });
        }

        if (Math.random() < 0.1) {
          dust(stage, {
            at: spot,
            color: "#2b2523",
            count: 1,
            density: 0.28,
            life: [0.7, 1.2],
            rise: 0.9,
            size: [0.16, 0.3],
            speed: 0.2,
          });
        }
      }

      while (cold > 1) {
        cold -= 1;
        edge();

        if (Math.random() < 0.45) {
          shards(stage, {
            at: spot,
            color: "#8fd2f5",
            count: 1,
            gravity: 7,
            life: [0.6, 1],
            size: [0.01, 0.022],
            speed: 0.4,
          });
        } else {
          dust(stage, {
            at: spot,
            color: "#cfe3f2",
            count: 1,
            density: 0.16,
            life: [0.6, 1.1],
            rise: -0.25,
            size: [0.14, 0.26],
            speed: 0.15,
          });
        }
      }

      while (spark > 1) {
        spark -= 1;
        skin.point(spot);
        skin.point(other);

        bolt(stage, {
          branches: 0,
          color: "#7fdcff",
          from: spot,
          life: 0.14,
          stray: 0.34,
          to: other,
          width: 0.09,
        });

        if (Math.random() < 0.4) {
          const hot = { color: "#a8ecff", count: 2, life: [0.15, 0.3] as const };
          sparks(stage, { ...hot, at: spot, size: 0.008, speed: [1, 3], spread: 3 });
        }
      }
    },
  };
};
