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

export interface Fur {
  fur: string;
  dark: string;
  /** Its jumper and straps. */
  belt: string;
}

/** Six wolf coats: violet, slate, wine, moss, soot and rust. */
export const FURS = [
  { belt: "#ffc53a", dark: "#684a99", fur: "#8460b8" },
  { belt: "#e4503f", dark: "#44569f", fur: "#5d74c4" },
  { belt: "#3cc7b8", dark: "#873d74", fur: "#ab5590" },
  { belt: "#ff8f2e", dark: "#2f6f63", fur: "#4a9a83" },
  { belt: "#ff6f7d", dark: "#453f5e", fur: "#625c80" },
  { belt: "#4f7be0", dark: "#8c4433", fur: "#c0684a" },
] as const satisfies readonly Fur[];

export const FUR_NAMES = ["Dusk", "Slate", "Wine", "Moss", "Soot", "Rust"];

export const BELLY = "#f7e3d2";

export const PAINT = {
  bark: "#7a5568",
  barkDark: "#54405e",
  clay: "#d9694a",
  cream: "#fff1d0",
  crown: "#9acd42",
  crownLight: "#cbe85a",
  gold: "#eba935",
  hay: "#dda23e",
  hayDark: "#a5682f",
  hayLight: "#efc463",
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
  stone: "#a6a6b6",
  stoneDark: "#7c7893",
  stoneLight: "#c6c6cf",
  teal: "#2fa79b",
  water: "#3fb2cf",
  wood: "#a7614b",
  woodDark: "#6f3f45",
  woodLight: "#cfa67e",
} as const;
