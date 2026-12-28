import { createController } from "./controller.ts";
import type { Adapter } from "./controller.ts";
import { captureTools } from "./capture.ts";
import { mount } from "./viewer.ts";

export { analyzePoses, guidance } from "./analysis.ts";

export type { Pose, Profile, Finding, Point, Rotation } from "./analysis.ts";

export type { Adapter, Clip, Scenario, Character, Parameter } from "./controller.ts";

export { phaserClip, replayClip, spriteSheet, threePose } from "./adapters.ts";

export const createAnimationLab = (adapter: Adapter) => {
  const controller = createController(adapter);
  const lab = { ...controller, ...captureTools(adapter, controller) };
  const ui = mount(adapter, lab);

  const api = {
    ...lab,
    prepareCapture: () => {
      ui?.prepareCapture();
    },
  };

  const target = Object.assign(window, { __ANIMATION_LAB__: api });

  return {
    tick(dt: number) {
      const elapsed = lab.tick(dt);
      ui?.refresh();

      return elapsed;
    },
    dispose() {
      ui?.dispose();

      if (target.__ANIMATION_LAB__ === api) {
        Reflect.deleteProperty(window, "__ANIMATION_LAB__");
      }
    },
  };
};
