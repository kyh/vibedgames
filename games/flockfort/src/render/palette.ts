/** Eight team-mate colours, told apart by hue and by lightness. */
export const COATS = [
  "#19b7b0",
  "#2f8fd8",
  "#ffc53a",
  "#38b27a",
  "#c868d0",
  "#ff9d2e",
  "#5a63d8",
  "#f58fb2",
] as const;

export const COAT_NAMES = [
  "Lagoon",
  "Brook",
  "Honey",
  "Fern",
  "Clover",
  "Marmalade",
  "Plum",
  "Rose",
];

export const coat = (skin: number) => COATS[skin % COATS.length] ?? COATS[0];

export const PAINT = {
  bark: "#8b5a3c",
  biscuit: "#ecc98a",
  cream: "#fff0cf",
  deep: "#5fae74",
  gold: "#f6b93b",
  grass: "#8fd07c",
  grassLight: "#a6dd88",
  hay: "#f3c653",
  hayDark: "#d99e35",
  ink: "#43294f",
  leaf: "#46a866",
  leafLight: "#6cc677",
  mist: "#3a4a78",
  red: "#e5593f",
  sky: "#c9ecd9",
  stone: "#9fb0bd",
  stoneDark: "#7d8f9f",
  teal: "#3aa79b",
  water: "#55c3d6",
  waterLight: "#9ee6e6",
  wood: "#c98a50",
  woodDark: "#9c6238",
} as const;
