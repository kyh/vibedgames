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
  { action: "Move", input: "Left stick", method: "controller" },
  { action: "Aim", input: "Right stick", method: "controller" },
  { action: "Primary spell", input: "RT", method: "controller" },
  { action: "Jump or double jump", input: "A", method: "controller" },
  { action: "Dodge, Blink or escape", input: "B", method: "controller" },
  { action: "First chosen spell", input: "X", method: "controller" },
  { action: "Second chosen spell", input: "Y", method: "controller" },
];
