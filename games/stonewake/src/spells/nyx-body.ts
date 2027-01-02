import * as T from "three";
import { fates, skinOf } from "../fx/skin.ts";
import type { Body, Stage } from "../fx/types.ts";
import { gloam, smooth } from "./nyx-ink.ts";

interface Darkening {
  /** How far the body is gone as it starts, while it lasts and at the end: 0 whole, 1 nothing. */
  from: number;
  held: number;
  /** Seconds to get there, to stay, and to come back. */
  into: number;
  stay: number;
  back: number;
}

const make = (stage: Stage) => {
  const foot = new T.Vector3();
  let body: Body | undefined;
  let plan: Darkening = { back: 0, from: 0, held: 0, into: 0, stay: 0 };
  let age = 0;

  return {
    object: new T.Object3D(),
    start: (wearer: Body, options: Darkening) => {
      body = wearer;
      plan = options;
      age = 0;
      skinOf(wearer.model, stage).uniforms.doom.value.set(gloam);
    },
    update: (dt: number) => {
      if (!body) {
        return false;
      }

      const { fate, pull } = skinOf(body.model, stage).uniforms;
      const { back, from, held, into, stay } = plan;
      const end = into + stay + back;
      age += dt;

      if (!body.alive || age >= end) {
        fate.value.set(0, 0, 0, 0);
        body = undefined;

        return false;
      }

      const dark = T.MathUtils.lerp(from, held, smooth(0, into, age));
      body.foot(foot).setY(0.15);
      pull.value.copy(foot);
      fate.value.set(fates.void, dark * (1 - smooth(into + stay, end, age)), 0, 0);

      return true;
    },
  };
};

/** The fighter's own skin turned to shadow with a lit edge, drawn towards its feet, and back. */
export const darken = (stage: Stage, body: Body, options: Darkening) => {
  stage.take(`nyx skin ${body.index}`, make).start(body, options);
};
