import type { ControlsManifest } from "@repo/embed";

export const CONTROLS: ControlsManifest = [
  { action: "Move", input: "WASD", method: "keys" },
  { action: "Flare", input: "LMB", method: "mouse" },
  { action: "Dash", input: "Space", method: "keys" },
  { action: "Nova", input: "Q", method: "keys" },
  { action: "Storm", input: "E", method: "keys" },
  { action: "Change target", input: "R", method: "keys" },
  { action: "Move", input: "Drag", method: "touch" },
  { action: "Cast", input: "Spell icons", method: "touch" },
];
