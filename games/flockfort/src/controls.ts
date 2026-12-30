import type { ControlsManifest } from "@repo/embed";

export const CONTROLS: ControlsManifest = [
  { action: "move", input: "WASD / ←→↑↓", method: "keys" },
  { action: "build or bite", input: "LEFT CLICK", method: "keys" },
  { action: "pick a piece or ware", input: "1–9", method: "keys" },
  { action: "leap over a wall", input: "SPACE", method: "keys" },
  { action: "brace or howl", input: "Q", method: "keys" },
  { action: "improve a wall", input: "E", method: "keys" },
  { action: "take the last piece down", input: "X", method: "keys" },
  { action: "move", input: "DRAG", method: "touch" },
  { action: "build or bite there", input: "SECOND FINGER TAP", method: "touch" },
  { action: "move", input: "STICK", method: "controller" },
  { action: "build or bite", input: "A", method: "controller" },
  { action: "leap", input: "B", method: "controller" },
];
