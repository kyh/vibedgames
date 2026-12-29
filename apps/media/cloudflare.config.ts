import { bindings, defineConfig, defineContainer, defineWorker, exports } from "cf/config";

import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const imageOf = (image: "blender" | "browser" | "tools") => ({
  buildContext: "./container",
  dockerfile: `./container/${image}.Dockerfile`,
});

const tools = defineContainer({
  images: { tools: imageOf("tools") },
  name: "vibedgames-tools",
  schedulingPolicy: "durable-object",
});

const blender = defineContainer({
  images: { blender: imageOf("blender") },
  name: "vibedgames-blender",
  schedulingPolicy: "durable-object",
});

const scene = defineContainer({
  images: { blender: imageOf("blender") },
  name: "vibedgames-scene",
  schedulingPolicy: "durable-object",
});

const browser = defineContainer({
  images: { browser: imageOf("browser") },
  name: "vibedgames-browser",
  schedulingPolicy: "durable-object",
});

const worker = defineWorker({
  compatibilityDate: "2026-04-12",
  compatibilityFlags: ["nodejs_compat"],
  entrypoint,
  exports: {
    BlenderScenes: exports.durableObject({ storage: "sqlite" }),
    BlenderContainer: exports.durableObject({ container: blender, storage: "sqlite" }),
    BrowserContainer: exports.durableObject({ container: browser, storage: "sqlite" }),
    SceneContainer: exports.durableObject({ container: scene, storage: "sqlite" }),
    ToolsContainer: exports.durableObject({ container: tools, storage: "sqlite" }),
    SceneJob: exports.durableObject({ storage: "sqlite" }),
    DecideProxy: exports.worker(),
    // WARNING: dropping one of these four deletes what it stored for good; see src/retired.ts.
    BlenderJob: exports.durableObject({ storage: "sqlite" }),
    BlenderSession: exports.durableObject({ storage: "sqlite" }),
    BrowserJob: exports.durableObject({ storage: "sqlite" }),
    RecipeJob: exports.durableObject({ storage: "sqlite" }),
  },
  name: "vibedgames-media",
  observability: { enabled: true },
  workersDev: false,
});

export default defineConfig({
  containers: [tools, blender, scene, browser],
  worker: {
    ...worker,
    env: {
      SCENES: bindings.durableObject({ exportName: "BlenderScenes" as const, worker }),
      BLENDER: bindings.durableObject({ exportName: "BlenderContainer" as const, worker }),
      BLENDER_SESSIONS: bindings.durableObject({ exportName: "SceneContainer" as const, worker }),
      SCENE_JOBS: bindings.durableObject({ exportName: "SceneJob" as const, worker }),
      BROWSER: bindings.durableObject({ exportName: "BrowserContainer" as const, worker }),
      TOOLS: bindings.durableObject({ exportName: "ToolsContainer" as const, worker }),
    },
  },
});
