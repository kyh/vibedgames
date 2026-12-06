import type { ControlsManifest } from "@repo/embed";

import { handCameraState } from "./input/camera.ts";

export const CONTROLS: ControlsManifest = [
  { action: "serve · power shot · rematch", input: "SPACE", method: "keys" },
  { action: "steer the paddle", input: "MOUSE", method: "mouse" },
  { action: "serve · power shot · rematch", input: "CLICK", method: "mouse" },
  { action: "steer the paddle", input: "FINGER", method: "touch" },
  { action: "serve · power shot · rematch", input: "TAP", method: "touch" },
  { action: "steer the paddle", input: "✋ HAND", method: "camera" },
  { action: "serve · power shot · rematch", input: "✊ FIST", method: "camera" },
  { action: "steer the paddle", input: "STICK", method: "controller" },
  { action: "serve · power shot · rematch", input: "A", method: "controller" },
];

/** What this session can actually use: no hand cam until it is live. */
export const visibleControls = () => {
  const camera = handCameraState() === "live";

  return CONTROLS.filter((entry) => camera || entry.method !== "camera");
};
