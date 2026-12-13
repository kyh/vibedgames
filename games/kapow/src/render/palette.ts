/**
 * The look's colours, sampled from the reference and named by role. Every
 * mesh and canvas texture takes its colour from here (see art/LOOK.md).
 */
export const INK = "#231a2b";

export const FLOOR_TINTS = ["#d9eadf", "#f0e2c8", "#dcd7ea", "#f3d9cf"] as const;

/** Grout between floor tiles, as a share darker than the tile. */
export const GROUT = 0.86;

export const PAD = "#33325a";
export const PAD_LINE = "#ffd23c";
export const BRIDGE = "#b9bfc8";
export const BRIDGE_STRIPE = "#2b2b36";
export const HAZARD = "#ffd23c";

export const WATER = "#37b8cf";
export const WATER_DEEP = "#2aa5c4";
export const FOAM = "#e8f9ff";
export const POOL_RIM = "#f4f1ea";

export const VENT = "#7f9cc0";
export const VENT_DARK = "#5b7499";
export const VENT_FACE = "#2f3a54";
export const VENT_BLADE = "#f1f4f8";
export const VENT_HUB = "#e8463a";

export const BRICK = "#d1483d";
export const BRICK_DARK = "#a2332c";
export const MORTAR = "#f1c3a4";
export const CAP = "#f3eadc";
export const KNOB = "#e2793a";

export const CRATE = "#faf7e9";
export const CRATE_BASE = "#d58b5f";

export const ZONE = "#f4a0ab";
export const ZONE_SHADE = "#d06f8c";

export const DANGER = "#de4a44";
export const DANGER_HOT = "#ff7d45";
export const FIRE = "#ffd84a";
export const FIRE_HOT = "#ffb02e";

export const SCORCH = "#3f4541";

export const BOMB = "#1f2238";
export const BOMB_HOT = "#4a4f7a";
export const SPARK = "#ffcf3a";

export const RING = "#e8343c";
export const ARROW = "#ffc627";

/** Character colourways: [main, second]. Bright, distinct on every floor tint. */
export const COATS = [
  ["#ffd23c", "#2b2433"],
  ["#e8463a", "#f4efe6"],
  ["#3aa0e8", "#1f2c58"],
  ["#5cc46a", "#1f3a2a"],
  ["#f27ab8", "#ffffff"],
  ["#8d5ce0", "#ffd23c"],
  ["#ff8a3c", "#2b2433"],
  ["#30c9c2", "#20354a"],
  ["#2c2e52", "#ffd23c"],
  ["#f4efe6", "#e8463a"],
] as const;

export const COAT_NAMES = [
  "SUNNY",
  "CHERRY",
  "SKY",
  "MINT",
  "BUBBLEGUM",
  "GRAPE",
  "TANGERINE",
  "LAGOON",
  "MIDNIGHT",
  "CREAM",
] as const;

/** Comic word fills: [top, bottom]. */
export const WORD_FILLS = [
  ["#fff27a", "#ff9a1f"],
  ["#bff1ff", "#2f9be8"],
  ["#ffd1e4", "#ff4f8b"],
  ["#fff27a", "#ff9a1f"],
] as const;

export const BURST_COLOURS = ["#e8343c", "#30c9c2", "#ff5fa2", "#3aa0e8"] as const;
