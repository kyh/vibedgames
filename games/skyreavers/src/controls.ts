import type { ControlsManifest } from "@repo/embed";

export const CONTROLS: ControlsManifest = [
  { action: "steer", input: "MOUSE / WASD", method: "keys" },
  { action: "fire", input: "LMB / SPACE", method: "keys" },
  { action: "gadget", input: "RMB / X", method: "keys" },
  { action: "next gadget", input: "WHEEL / C / 1–4", method: "keys" },
  { action: "chase the target", input: "F", method: "keys" },
  { action: "barrel roll (dodge)", input: "MMB / Q E", method: "keys" },
  { action: "afterburner", input: "SHIFT / HOLD MMB", method: "keys" },
  { action: "steer", input: "LEFT STICK", method: "touch" },
  { action: "fire / gadget", input: "FIRE / SPECIAL", method: "touch" },
  { action: "chase / roll / afterburner", input: "BUTTONS", method: "touch" },
  { action: "steer", input: "LEFT STICK", method: "controller" },
  { action: "fire", input: "RT / A", method: "controller" },
  { action: "gadget", input: "X", method: "controller" },
  { action: "next gadget", input: "Y", method: "controller" },
  { action: "chase", input: "B", method: "controller" },
  { action: "roll", input: "LB / RB", method: "controller" },
  { action: "afterburner", input: "LT", method: "controller" },
];
