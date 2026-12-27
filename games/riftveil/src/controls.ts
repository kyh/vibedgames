import type { ControlsManifest } from "@repo/embed";

export const CONTROLS: ControlsManifest = [
  { action: "Move", input: "WASD", method: "keys" },
  { action: "Flare", input: "LMB", method: "mouse" },
  { action: "Dash / escape", input: "Shift", method: "keys" },
  { action: "Jump", input: "Space", method: "keys" },
  { action: "Nova", input: "Q", method: "keys" },
  { action: "Storm", input: "E", method: "keys" },
  { action: "Aim", input: "Mouse", method: "mouse" },
  { action: "Aim", input: "Arrows", method: "keys" },
  { action: "Aim", input: "Right drag", method: "touch" },
  { action: "Move", input: "Left drag", method: "touch" },
  { action: "Cast", input: "Spell icons", method: "touch" },
];
