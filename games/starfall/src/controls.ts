import type { ControlsManifest } from "@repo/embed";

export const CONTROLS: ControlsManifest = [
  { action: "shoot · dig", input: "SPACE", method: "keys" },
  { action: "move", input: "MOUSE", method: "mouse" },
  { action: "shoot · dig", input: "CLICK", method: "mouse" },
  { action: "move", input: "DRAG", method: "touch" },
  { action: "shoot · dig", input: "HOLD", method: "touch" },
  { action: "move", input: "L-STICK", method: "controller" },
  { action: "shoot · dig", input: "RT / A", method: "controller" },
];
