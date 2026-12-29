/** Eight team-mate colours, told apart by hue and by lightness. */
export const COATS = [
  "#1fb9ad",
  "#3a8fe0",
  "#ffc53a",
  "#e4503f",
  "#c06be0",
  "#ff8f2e",
  "#5560dc",
  "#ff8fb8",
] as const;

export const COAT_NAMES = [
  "Lagoon",
  "Brook",
  "Honey",
  "Poppy",
  "Clover",
  "Marmalade",
  "Plum",
  "Rose",
];

export const coat = (skin: number) => COATS[skin % COATS.length] ?? COATS[0];

export const PAINT = {
  bark: "#7a5568",
  barkDark: "#54405e",
  clay: "#d9694a",
  cream: "#fff1d0",
  crown: "#a5d63f",
  crownLight: "#cbe85a",
  gold: "#f7b733",
  hay: "#ecc864",
  hayDark: "#cf9a45",
  hayLight: "#f8e29a",
  ink: "#3a2440",
  leaf: "#4fae4d",
  moss: "#8fc64a",
  path: "#ecd79a",
  petal: "#fff7e4",
  red: "#e4573f",
  redLight: "#f27a55",
  rope: "#e9d0a0",
  skirt: "#1f7d63",
  stem: "#5fae48",
  stone: "#c4b5a0",
  stoneDark: "#a08f8c",
  stoneLight: "#dfd2b8",
  teal: "#2fa79b",
  water: "#3fb2cf",
  wood: "#bf8660",
  woodDark: "#8f5644",
  woodLight: "#e3bb8c",
} as const;
