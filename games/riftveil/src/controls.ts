import type { ControlsManifest } from "@repo/embed";

export const CONTROLS: ControlsManifest = [
  { action: "Move", input: "WASD", method: "keys" },
  { action: "Primary spell", input: "LMB", method: "mouse" },
  { action: "Dodge, Blink or escape", input: "Shift", method: "keys" },
  { action: "Jump or double jump", input: "Space", method: "keys" },
  { action: "Standings and map", input: "Tab", method: "keys" },
  { action: "First chosen spell", input: "Q", method: "keys" },
  { action: "Second chosen spell", input: "E", method: "keys" },
  { action: "Aim", input: "Mouse", method: "mouse" },
  { action: "Aim", input: "Arrows", method: "keys" },
  { action: "Aim", input: "Right drag", method: "touch" },
  { action: "Move", input: "Left drag", method: "touch" },
  { action: "Cast", input: "Spell icons", method: "touch" },
];
