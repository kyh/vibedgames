import type { ControlsManifest } from "@repo/embed";

export const CONTROLS: ControlsManifest = [
  { action: "fly", input: "MOUSE / WASD", method: "keys" },
  { action: "guns", input: "LMB / SPACE", method: "keys" },
  { action: "special weapon", input: "RMB / X", method: "keys" },
  { action: "switch special", input: "WHEEL / C / 1–4", method: "keys" },
  { action: "pursue the target", input: "F", method: "keys" },
  { action: "barrel roll (dodge)", input: "MMB / Q E", method: "keys" },
  { action: "boost", input: "SHIFT / HOLD MMB", method: "keys" },
  { action: "fly", input: "LEFT STICK", method: "touch" },
  { action: "guns / special", input: "FIRE / SPECIAL", method: "touch" },
  { action: "pursue / roll / boost", input: "BUTTONS", method: "touch" },
  { action: "fly", input: "LEFT STICK", method: "controller" },
  { action: "guns", input: "RT / A", method: "controller" },
  { action: "special weapon", input: "X", method: "controller" },
  { action: "switch special", input: "Y", method: "controller" },
  { action: "pursue", input: "B", method: "controller" },
  { action: "roll", input: "LB / RB", method: "controller" },
  { action: "boost", input: "LT", method: "controller" },
];
