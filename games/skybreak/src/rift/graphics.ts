import { describeGpu, readStored, showWebGLVeil, watchContextLoss } from "@repo/embed";
import { isPlaytestRequested } from "@vibedgames/playtest";

declare global {
  var riftQuality: "high" | "lite";
}

const chooseQuality = (gl: WebGL2RenderingContext) => {
  const query = new URLSearchParams(location.search);

  if (query.has("high")) {
    return "high";
  }

  if (query.has("lite") || isPlaytestRequested()) {
    return "lite";
  }

  const saved = readStored("skybreak:rift-quality");

  if (saved === "high" || saved === "lite") {
    return saved;
  }

  return /swiftshader|llvmpipe|software|lavapipe/iu.test(describeGpu(gl)) ? "lite" : "high";
};

export const loadEngine = async () => {
  const screen = document.querySelector("#view");

  if (!(screen instanceof HTMLCanvasElement)) {
    throw new TypeError("Missing game canvas");
  }

  const probe = document.createElement("canvas").getContext("webgl2");

  if (!probe) {
    document.querySelector("#rift-loader")?.remove();
    showWebGLVeil({ ok: false, blocked: false, reason: "WebGL 2 required" });
    throw new Error("Skybreak requires WebGL 2");
  }

  globalThis.riftQuality = chooseQuality(probe);
  probe.getExtension("WEBGL_lose_context")?.loseContext();
  watchContextLoss(screen);

  try {
    const { client } = await import("../engine/main.js");

    return client;
  } catch (error) {
    document.querySelector("#rift-loader")?.remove();
    showWebGLVeil(
      { ok: false, blocked: false, reason: "Unable to load the arena" },
      "Skybreak couldn't start. Check your connection and graphics settings.",
    );
    throw error;
  }
};
