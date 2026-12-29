import { createController } from "./controller.ts";
import type { Adapter } from "./controller.ts";
import { captureTools } from "./capture.ts";
import { mount } from "./viewer.ts";

export { analyzePoses, guidance } from "./analysis.ts";

export type { Pose, Profile, Finding, Point, Rotation } from "./analysis.ts";

export type { Adapter, Clip, Scenario, Character, Parameter } from "./controller.ts";

export { bakeClip, phaserClip, replayClip, spriteSheet, threePose } from "./adapters.ts";

export { threeViews } from "./orbit.ts";

export const createAnimationLab = (adapter: Adapter) => {
  const controller = createController(adapter);
  const captures = captureTools(adapter, controller);

  const whenIdle =
    <Args extends unknown[], Result>(fn: (...args: Args) => Result) =>
    (...args: Args) => {
      if (captures.busy()) {
        throw new Error("Capture in progress. Wait for it to finish before changing the scene.");
      }

      return fn(...args);
    };

  const lab = {
    ...controller,
    ...captures,
    select: whenIdle(controller.select),
    seek: whenIdle(controller.seek),
    step: whenIdle(controller.step),
    play: whenIdle(controller.play),
    tick: whenIdle(controller.tick),
    setLoop: whenIdle(controller.setLoop),
    setRange: whenIdle(controller.setRange),
    setSpeed: whenIdle(controller.setSpeed),
    setParameters: whenIdle(controller.setParameters),
    sample: whenIdle(controller.sample),
    analyze: whenIdle(controller.analyze),
    testAll: whenIdle(controller.testAll),
    view: whenIdle(controller.view),
    describe: () => ({
      views: Object.keys(adapter.views ?? {}),
      parameters: Object.fromEntries(
        Object.entries(adapter.parameters ?? {}).map(([name, { min, max, step, value }]) => [
          name,
          { min, max, step, value },
        ]),
      ),
      characters: controller.list(),
    }),
  };

  const ui = mount(adapter, lab);

  const api = {
    ...lab,
    prepareCapture: whenIdle(() => {
      ui?.prepareCapture();
    }),
  };

  const target = Object.assign(window, { __ANIMATION_LAB__: api });

  return {
    tick(dt: number) {
      const elapsed = controller.tick(dt);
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
