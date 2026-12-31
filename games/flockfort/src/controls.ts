import type { ControlsManifest } from "@repo/embed";

export const CONTROLS: ControlsManifest = [
  { action: "move", input: "WASD / ←→↑↓", method: "keys" },
  { action: "build or bite", input: "LEFT CLICK", method: "keys" },
  { action: "pick a building, or shop as a wolf", input: "1–4", method: "keys" },
  { action: "add a layer or put something on a wall", input: "CLICK THE WALL", method: "keys" },
  { action: "leap over a wall", input: "SPACE", method: "keys" },
  { action: "brace the fort (sheep)", input: "Q", method: "keys" },
  { action: "abilities, R is the ultimate (wolf)", input: "Q / E / C / R", method: "keys" },
  { action: "level an ability up (wolf)", input: "SHIFT + ITS KEY", method: "keys" },
  { action: "take the last piece down", input: "X", method: "keys" },
  { action: "move", input: "DRAG", method: "touch" },
  { action: "build or bite there", input: "SECOND FINGER TAP", method: "touch" },
  { action: "move", input: "STICK", method: "controller" },
  { action: "build or bite", input: "A", method: "controller" },
  { action: "leap", input: "B", method: "controller" },
  { action: "brace, or abilities", input: "X / Y / LB / LT", method: "controller" },
];
