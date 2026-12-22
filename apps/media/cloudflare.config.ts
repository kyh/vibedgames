import { bindings, defineConfig, defineContainer, defineWorker, exports } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const tools = defineContainer({
  image: { dockerfile: "./container/tools.Dockerfile", buildContext: "./container" },
  instanceType: "standard-2",
  maxInstances: 20,
  name: "vibedgames-media-tools",
});

const blender = defineContainer({
  image: { dockerfile: "./container/blender.Dockerfile", buildContext: "./container" },
  instanceType: "standard-3",
  maxInstances: 10,
  name: "vibedgames-media-blender",
});

const blenderSession = defineContainer({
  image: { dockerfile: "./container/blender.Dockerfile", buildContext: "./container" },
  instanceType: "standard-3",
  maxInstances: 20,
  name: "vibedgames-media-blender-session",
});

const browser = defineContainer({
  image: { dockerfile: "./container/browser.Dockerfile", buildContext: "./container" },
  instanceType: "standard-2",
  maxInstances: 10,
  name: "vibedgames-media-browser",
});

const worker = defineWorker({
  compatibilityDate: "2026-04-12",
  compatibilityFlags: ["nodejs_compat"],
  entrypoint,
  exports: {
    BlenderScenes: exports.durableObject({ storage: "sqlite" }),
    BlenderJob: exports.durableObject({ container: blender, storage: "sqlite" }),
    BlenderSession: exports.durableObject({ container: blenderSession, storage: "sqlite" }),
    SceneJob: exports.durableObject({ storage: "sqlite" }),
    BrowserJob: exports.durableObject({ container: browser, storage: "sqlite" }),
    ContainerProxy: exports.worker(),
    RecipeJob: exports.durableObject({ container: tools, storage: "sqlite" }),
  },
  name: "vibedgames-media",
  observability: { enabled: true },
  workersDev: false,
});

export default defineConfig({
  containers: [tools, blender, blenderSession, browser],
  worker: {
    ...worker,
    env: {
      SCENES: bindings.durableObject({ exportName: "BlenderScenes" as const, worker }),
      BLENDER: bindings.durableObject({ exportName: "BlenderJob" as const, worker }),
      BLENDER_SESSIONS: bindings.durableObject({ exportName: "BlenderSession" as const, worker }),
      SCENE_JOBS: bindings.durableObject({ exportName: "SceneJob" as const, worker }),
      BROWSER: bindings.durableObject({ exportName: "BrowserJob" as const, worker }),
      TOOLS: bindings.durableObject({ exportName: "RecipeJob" as const, worker }),
    },
  },
});
