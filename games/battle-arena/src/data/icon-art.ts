interface Piece {
  d: string;
  color: string;
  line?: number;
  at?: string;
}

interface Pictogram {
  back: string;
  pieces: Piece[];
}

const STEEL = "#dfe8f6";
const STEEL_LOW = "#93a7ca";
const GOLD = "#ffc62e";
const WOOD = "#a9622f";
const WOOD_LOW = "#74401d";
const RED = "#f0364d";
const RED_LOW = "#b3152f";
const FIRE = "#ff7d1f";
const SUN = "#ffe05a";
const LEAF = "#58c83a";
const LEAF_LOW = "#2f8a2c";
const VIOLET = "#a35cff";
const VIOLET_LOW = "#6a2fc4";
const ICE = "#9be6ff";
const ICE_LOW = "#3f9fe6";
const CREAM = "#fff0cc";
const INK = "#4b2d1c";

const moved = (at: string, pieces: Piece[]) =>
  pieces.map((p) => ({ ...p, at: p.at === undefined ? at : `${at} ${p.at}` }));

const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

const rays = (n: number, outer: number, inner: number, turn = 0) => {
  const points = Array.from({ length: n * 2 }, (_, i) => {
    const a = turn - Math.PI / 2 + (i * Math.PI) / n;
    const r = i % 2 === 0 ? outer : inner;

    return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  });

  return `M${points.join("L")}Z`;
};

const sword = (blade = STEEL, low = STEEL_LOW, guard = GOLD) => [
  { color: blade, d: "M0 -25L6 -17V8H-6V-17Z" },
  { color: low, d: "M0 -25L6 -17V8H0Z" },
  { color: guard, d: "M-12 7H12V13H-12Z" },
  { color: WOOD, d: "M-3 13H3V22H-3Z" },
];

const dagger = (blade = STEEL, low = STEEL_LOW) => [
  { color: blade, d: "M0 -19L6 -10L4 5H-4L-6 -10Z" },
  { color: low, d: "M0 -19L6 -10L4 5H0Z" },
  { color: INK, d: "M-9 4H9V9H-9Z" },
  { color: RED, d: "M-3 9H3V18H-3Z" },
];

const arrow = (tip = STEEL, fletch = RED) => [
  { color: WOOD, d: "M-2 -12H2V20H-2Z" },
  { color: tip, d: "M0 -25L9 -10L0 -13L-9 -10Z" },
  { color: fletch, d: "M-2 9L-8 14V23L-2 18ZM2 9L8 14V23L2 18Z" },
];

const flame = () => [
  {
    color: FIRE,
    d: "M0 -25C4 -14 17 -8 17 6C17 17 9 23 0 23C-9 23 -17 17 -17 6C-17 -1 -13 -6 -10 -11C-8 -7 -6 -6 -4 -6C-6 -13 -4 -20 0 -25Z",
  },
  {
    color: SUN,
    d: "M1 -5C4 1 9 4 9 11C9 17 5 20 0 20C-5 20 -9 17 -9 11C-9 6 -5 4 -4 0C-2 2 0 0 1 -5Z",
  },
];

const shield = (face: string, low: string, rim: string) => [
  { color: rim, d: "M0 -25L21 -18V-1C21 13 11 21 0 26C-11 21 -21 13 -21 -1V-18Z" },
  { color: face, d: "M0 -18L15 -13V-1C15 9 8 15 0 19C-8 15 -15 9 -15 -1V-13Z" },
  { color: low, d: "M0 -18L15 -13V-1C15 9 8 15 0 19Z" },
];

const hammer = () => [
  { color: WOOD, d: "M-3 -4H3V25H-3Z" },
  { color: STEEL, d: "M-18 -22H18V-3H-18Z" },
  { color: STEEL_LOW, d: "M-18 -10H18V-3H-18Z" },
  { color: GOLD, d: "M-5 -24H5V-1H-5Z" },
];

const mushroom = () => [
  { color: CREAM, d: "M-7 0H7L9 20C5 24 -5 24 -9 20Z" },
  { color: VIOLET, d: "M0 -21C15 -21 24 -10 24 1C16 6 -16 6 -24 1C-24 -10 -15 -21 0 -21Z" },
  { color: "#ffffff", d: `${circle(-10, -7, 4.5)}${circle(5, -12, 5)}${circle(14, -3, 3)}` },
];

const boot = (color: string, low: string) => [
  { color, d: "M-12 -22H5V0C12 2 21 5 21 14V17H-12Z" },
  { color: low, d: "M-12 11H21V19H-12Z" },
  { color: CREAM, d: "M-14 -24H7V-16H-14Z" },
];

const wing = () => [
  {
    color: "#ffffff",
    d: "M0 6C-10 8 -20 2 -24 -10C-16 -7 -12 -8 -9 -9C-13 -13 -14 -16 -14 -20C-6 -15 0 -10 0 6Z",
  },
];

const cloud = (color: string) => [
  {
    color,
    d: `${circle(-11, 4, 11)}${circle(4, -6, 13)}${circle(14, 6, 9)}M-14 4H16V15H-14Z`,
  },
];

const drop = (color: string) => [
  { color, d: "M0 -19C6 -8 13 -2 13 7C13 15 7 20 0 20C-7 20 -13 15 -13 7C-13 -2 -6 -8 0 -19Z" },
];

const heart = (color: string) => [
  {
    color,
    d: "M0 21C-14 11 -22 3 -22 -8C-22 -16 -16 -20 -11 -20C-6 -20 -2 -17 0 -12C2 -17 6 -20 11 -20C16 -20 22 -16 22 -8C22 3 14 11 0 21Z",
  },
];

const flake = () => [
  {
    color: "#2f7fe0",
    d: "M0 -23V23M-20 -11.5L20 11.5M20 -11.5L-20 11.5M-7 -20L0 -13L7 -20M-7 20L0 13L7 20",
    line: 6,
  },
];

const chevrons = (color: string) => [
  { color, d: "M-20 -14L-6 0L-20 14M-2 -14L12 0L-2 14", line: 8 },
];

const ART = {
  "ability-dash": {
    back: ICE_LOW,
    pieces: [
      ...moved("translate(6 0) scale(.95)", boot("#ffffff", STEEL_LOW)),
      { color: SUN, d: "M-27 -12H-12M-29 0H-13M-27 12H-12", line: 5.5 },
    ],
  },
  "ability-jump": {
    back: VIOLET,
    pieces: [
      { color: SUN, d: "M0 -25L15 -8H7V8H-7V-8H-15Z" },
      { color: CREAM, d: "M-22 20C-12 11 12 11 22 20", line: 6 },
    ],
  },
  "attack-arrow": { back: LEAF_LOW, pieces: moved("rotate(45)", arrow()) },
  "attack-bolt": {
    back: VIOLET_LOW,
    pieces: [
      { color: VIOLET, d: rays(8, 24, 13) },
      { color: CREAM, d: circle(0, 0, 9) },
    ],
  },
  "attack-ember": {
    back: RED_LOW,
    pieces: [
      { color: FIRE, d: "M0 -25C12 -12 17 -3 17 7A17 17 0 0 1 -17 7C-17 -1 -8 -6 0 -25Z" },
      { color: SUN, d: "M0 -8C7 0 9 5 9 11A9 9 0 0 1 -9 11C-9 6 -4 2 0 -8Z" },
    ],
  },
  "attack-melee": {
    back: RED_LOW,
    pieces: [...moved("rotate(45)", sword()), ...moved("rotate(-45)", sword())],
  },
  "blackknight-e": {
    back: GOLD,
    pieces: [
      ...shield(INK, "#2f1a10", STEEL),
      { color: SUN, d: "M-4 -11H4V-4H11V4H4V13H-4V4H-11V-4H-4Z" },
    ],
  },
  "blackknight-q": {
    back: RED,
    pieces: [
      { color: CREAM, d: "M-24 10C-18 -14 10 -24 25 -13C10 -14 -6 -6 -10 14Z" },
      ...moved("translate(5 5) rotate(50) scale(.85)", hammer()),
    ],
  },
  "blackknight-r": {
    back: FIRE,
    pieces: [
      { color: SUN, d: "M-26 23L-18 6L-10 14L0 2L10 14L18 6L26 23Z" },
      ...moved("translate(0 -5) rotate(180) scale(.85)", hammer()),
    ],
  },
  "blackknight-w": {
    back: ICE_LOW,
    pieces: [
      { color: SUN, d: "M-9 -26H9V12H-9Z" },
      { color: "#ffffff", d: "M-3 -26H4V12H-3Z" },
      { color: GOLD, d: "M-25 17C-14 7 14 7 25 17C14 25 -14 25 -25 17Z" },
    ],
  },
  "item-arcaneorb": {
    back: VIOLET_LOW,
    pieces: [
      { color: GOLD, d: "M-13 15H13L17 24H-17Z" },
      { color: VIOLET, d: circle(0, -3, 19) },
      { color: "#ffffff", d: circle(-6, -9, 5) },
    ],
  },
  "item-boots": { back: LEAF, pieces: boot(WOOD, WOOD_LOW) },
  "item-bulwark": { back: ICE_LOW, pieces: shield(GOLD, "#e08a14", STEEL) },
  "item-elixir": {
    back: RED,
    pieces: [
      {
        color: STEEL,
        d: "M-6 -20H6V-8C16 -4 19 4 19 10C19 19 11 24 0 24C-11 24 -19 19 -19 10C-19 4 -16 -4 -6 -8Z",
      },
      { color: RED, d: "M-15 7H15C16 16 9 20 0 20C-9 20 -16 16 -15 7Z" },
      { color: WOOD, d: "M-8 -26H8V-18H-8Z" },
    ],
  },
  "item-phaseband": {
    back: VIOLET,
    pieces: [
      { color: GOLD, d: circle(0, 6, 14), line: 7 },
      { color: ICE, d: "M0 -25L10 -15L0 -4L-10 -15Z" },
    ],
  },
  "item-quiver": {
    back: LEAF_LOW,
    pieces: [
      ...moved("translate(-6 -6) rotate(-12) scale(.8)", arrow()),
      ...moved("translate(7 -6) rotate(12) scale(.8)", arrow(STEEL, SUN)),
      { color: WOOD, d: "M-14 -3H14L10 25H-10Z" },
      { color: GOLD, d: "M-15 -5H15V2H-15Z" },
    ],
  },
  "item-reaver": { back: FIRE, pieces: moved("rotate(40) scale(1.1)", sword(SUN, FIRE, INK)) },
  "item-ringmail": {
    back: STEEL_LOW,
    pieces: [
      {
        color: STEEL,
        d: "M-12 -22L-25 -12L-19 0L-14 -3V23H14V-3L19 0L25 -12L12 -22C8 -15 -8 -15 -12 -22Z",
      },
      { color: STEEL_LOW, d: "M-13 5H13M-13 14H13", line: 3.5 },
    ],
  },
  "item-swiftboots": {
    back: ICE_LOW,
    pieces: [
      ...moved("translate(5 2)", boot(GOLD, "#d98200")),
      ...moved("translate(-4 -1) scale(.9)", wing()),
    ],
  },
  "item-talisman": {
    back: LEAF,
    pieces: [
      { color: GOLD, d: "M-14 -25L0 -8L14 -25", line: 4 },
      { color: "#ffffff", d: circle(0, 7, 16) },
      { color: LEAF_LOW, d: "M-4 -4H4V3H11V11H4V18H-4V11H-11V3H-4Z" },
    ],
  },
  "item-tome": {
    back: VIOLET,
    pieces: [
      { color: RED_LOW, d: "M-21 -20H21V22H-21Z" },
      { color: CREAM, d: "M-17 14H21V20H-17Z" },
      { color: SUN, d: rays(5, 13, 5.5) },
    ],
  },
  "item-vampiric": {
    back: RED_LOW,
    pieces: [
      ...moved("translate(-3 -2) rotate(-35)", sword(RED, RED_LOW, INK)),
      ...moved("translate(15 11) scale(.55)", drop(RED)),
    ],
  },
  "item-vitality": { back: LEAF_LOW, pieces: heart(RED) },
  "item-wardstone": {
    back: ICE_LOW,
    pieces: [
      { color: STEEL_LOW, d: "M-15 24L-19 -8L-8 -24H9L19 -8L15 24Z" },
      { color: ICE, d: "M0 -14L10 2L0 17L-10 2Z" },
    ],
  },
  "item-whetstone": {
    back: FIRE,
    pieces: [
      ...moved("translate(3 -4) rotate(40)", sword()),
      { color: STEEL_LOW, d: "M-24 11H12L20 23H-18Z" },
    ],
  },
  "knight-e": {
    back: ICE_LOW,
    pieces: [...shield("#4f86ff", "#2c5bd6", STEEL), { color: "#ffffff", d: rays(5, 10, 4.5) }],
  },
  "knight-q": {
    back: RED,
    pieces: [
      { color: CREAM, d: "M-25 8C-18 -16 12 -25 26 -11C10 -13 -7 -4 -11 14Z" },
      ...moved("translate(4 5) rotate(55) scale(.95)", sword()),
    ],
  },
  "knight-r": {
    back: ICE_LOW,
    pieces: [
      ...[0, 120, 240].map((turn) => ({
        at: `rotate(${turn})`,
        color: "#ffffff",
        d: "M3 -25C17 -23 25 -12 24 1C19 -9 12 -13 2 -13Z",
      })),
      ...moved("rotate(45) scale(.75)", sword()),
    ],
  },
  "knight-w": {
    back: FIRE,
    pieces: [
      { color: INK, d: "M-27 25L-12 9L-15 17L0 4L-1 12L14 -3L9 25Z" },
      { color: SUN, d: "M-17 24L-5 13L-4 19L7 8L4 24Z" },
      ...moved("translate(8 -8) rotate(205) scale(.75)", sword()),
    ],
  },
  "mage-e": {
    back: RED_LOW,
    pieces: [
      ...moved("translate(-11 -4) scale(.6)", flame()),
      ...moved("translate(12 -9) scale(.55)", flame()),
      ...moved("translate(3 11) scale(.62)", flame()),
    ],
  },
  "mage-q": {
    back: VIOLET_LOW,
    pieces: [
      ...moved("translate(5 5) rotate(-45)", [
        {
          color: FIRE,
          d: "M-14 0C-14 -20 -4 -14 -7 -29C2 -24 3 -18 4 -14C6 -18 8 -20 7 -25C16 -18 14 -8 14 0Z",
        },
      ]),
      { color: FIRE, d: circle(5, 5, 15) },
      { color: SUN, d: circle(6, 6, 9) },
    ],
  },
  "mage-r": {
    back: RED,
    pieces: [
      { color: SUN, d: "M26 -26L14 14L-14 -10Z" },
      { color: FIRE, d: "M20 -25L9 9L-10 -6Z" },
      { color: INK, d: "M-22 4L-14 -11L1 -13L12 0L9 15L-6 23L-20 17Z" },
      { color: FIRE, d: "M-14 3L-6 -1L-2 7L5 5M-6 15L-2 7", line: 4 },
    ],
  },
  "mage-w": { back: ICE, pieces: flake() },
  "ranger-e": {
    back: GOLD,
    pieces: [
      { color: "#ffffff", d: circle(0, 0, 17), line: 6 },
      { color: RED, d: "M0 -27V-12M0 27V12M-27 0H-12M27 0H12", line: 5.5 },
      { color: RED, d: circle(0, 0, 5) },
    ],
  },
  "ranger-q": {
    back: LEAF_LOW,
    pieces: [-32, 0, 32].flatMap((turn) =>
      moved(`translate(0 20) rotate(${turn}) translate(0 -22) scale(.88)`, arrow()),
    ),
  },
  "ranger-r": {
    back: ICE_LOW,
    pieces: [
      ...moved("translate(-15 6) rotate(180) scale(.62)", arrow()),
      ...moved("translate(15 6) rotate(180) scale(.62)", arrow()),
      ...moved("translate(0 -1) rotate(180) scale(.95)", arrow(SUN)),
    ],
  },
  "ranger-w": {
    back: LEAF,
    pieces: [
      { color: STEEL_LOW, d: "M-24 13C-22 -16 22 -16 24 13", line: 6 },
      { color: STEEL, d: "M-21 12L-15 -3L-9 12L-3 -5L3 12L9 -5L14 12L20 -1L23 12Z" },
      { color: INK, d: "M-26 11H26V19H-26Z" },
    ],
  },
  "rogue-e": {
    back: VIOLET_LOW,
    pieces: [
      ...moved("scale(1.1)", cloud(STEEL)),
      { color: INK, d: "M-11 0L-2 4L-9 7ZM13 0L4 4L11 7Z" },
    ],
  },
  "rogue-q": {
    back: LEAF_LOW,
    pieces: [
      ...moved("translate(5 -4) rotate(45) scale(1.15)", dagger("#b7f27a", LEAF)),
      ...moved("translate(-14 14) scale(.5)", drop(LEAF)),
    ],
  },
  "rogue-r": {
    back: RED_LOW,
    pieces: [
      {
        color: "#ffffff",
        d: "M0 -23C14 -23 21 -14 21 -4C21 4 17 8 13 10V21H-13V10C-17 8 -21 4 -21 -4C-21 -14 -14 -23 0 -23Z",
      },
      { color: RED, d: `${circle(-8, -3, 6)}${circle(8, -3, 6)}M0 4L4 10H-4Z` },
      { color: INK, d: "M-5 14V21M5 14V21", line: 3 },
    ],
  },
  "rogue-w": {
    back: RED,
    pieces: [
      {
        color: "#ffffff",
        d: "M-20 -20C-12 -4 -6 8 -13 24C2 8 0 -8 -10 -22ZM-2 -22C6 -6 12 6 5 23C19 8 17 -8 8 -23Z",
      },
      ...moved("translate(18 14) scale(.45)", drop(RED)),
    ],
  },
  "status-armor": { back: GOLD, pieces: shield(STEEL, STEEL_LOW, INK) },
  "status-attack-speed": { back: FIRE, pieces: chevrons("#ffffff") },
  "status-damage-amp": {
    back: VIOLET,
    pieces: [
      { color: "#ffffff", d: rays(8, 25, 11) },
      { color: RED, d: circle(0, 0, 7) },
    ],
  },
  "status-dot": { back: LEAF_LOW, pieces: drop("#b7f27a") },
  "status-empower": {
    back: GOLD,
    pieces: [{ color: "#ffffff", d: "M5 -26L-17 4H-2L-6 26L17 -6H2Z" }],
  },
  "status-heal": {
    back: LEAF,
    pieces: [{ color: "#ffffff", d: "M-7 -22H7V-7H22V7H7V22H-7V7H-22V-7H-7Z" }],
  },
  "status-hex": { back: LEAF_LOW, pieces: mushroom() },
  "status-root": {
    back: LEAF_LOW,
    pieces: [
      { color: WOOD, d: "M0 -23V22M0 -4L-17 -15M0 6L17 -6M0 20L-16 22M0 20L16 22", line: 7 },
    ],
  },
  "status-shield": { back: ICE_LOW, pieces: shield("#ffffff", STEEL, ICE) },
  "status-slow": { back: ICE, pieces: flake() },
  "status-speed": { back: LEAF, pieces: moved("translate(3 0)", boot("#ffffff", STEEL_LOW)) },
  "status-stealth": {
    back: VIOLET_LOW,
    pieces: [
      { color: "#ffffff", d: "M-26 0C-14 -17 14 -17 26 0C14 17 -14 17 -26 0Z" },
      { color: INK, d: circle(0, 0, 8) },
      { color: RED, d: "M-20 18L20 -18", line: 6 },
    ],
  },
  "status-stun": { back: GOLD, pieces: [{ color: "#ffffff", d: rays(5, 26, 11) }] },
  "touch-hop": {
    back: LEAF,
    pieces: [
      { color: "#ffffff", d: "M0 -24L18 -4H8V10H-8V-4H-18Z" },
      { color: CREAM, d: "M-14 21H14", line: 7 },
    ],
  },
  "touch-shop": {
    back: GOLD,
    pieces: [
      { color: WOOD, d: "M-10 -12C-26 2 -24 23 0 23C24 23 26 2 10 -12Z" },
      { color: WOOD_LOW, d: "M-14 -25L-8 -14H8L14 -25C6 -20 -6 -20 -14 -25Z" },
      { color: SUN, d: circle(0, 7, 8) },
    ],
  },
  "witch-e": {
    back: LEAF,
    pieces: [
      { color: "#c8f56a", d: `${circle(-8, -17, 6)}${circle(8, -20, 4.5)}` },
      { color: "#b7f27a", d: "M-20 -9H20V-1H-20Z" },
      { color: INK, d: "M-23 -4H23C23 14 14 23 0 23C-14 23 -23 14 -23 -4Z" },
      { color: "#c8f56a", d: "M-17 -4H-7V7C-7 11 -13 11 -13 6V3H-17Z" },
    ],
  },
  "witch-q": {
    back: VIOLET_LOW,
    pieces: [
      ...moved("translate(4 4)", [{ color: LEAF, d: "M-28 -28L12 -10L-10 12Z" }]),
      { color: "#c8f56a", d: circle(7, 7, 15) },
      { color: INK, d: `${circle(2, 5, 3.5)}${circle(13, 5, 3.5)}M1 13H14V16H1Z` },
    ],
  },
  "witch-r": {
    back: LEAF_LOW,
    pieces: [{ color: SUN, d: rays(10, 28, 22) }, ...moved("scale(.86)", mushroom())],
  },
  "witch-w": {
    back: WOOD_LOW,
    pieces: [
      {
        color: LEAF,
        d: "M-18 26C-24 6 -4 6 -10 -20M4 26C-4 8 14 2 6 -24M20 26C16 14 26 8 20 -10",
        line: 7,
      },
      {
        color: "#b7f27a",
        d: "M-10 -20L-20 -15L-13 -8ZM6 -24L16 -20L9 -12ZM20 -10L11 -7L18 1ZM-14 6L-25 4L-18 13Z",
      },
    ],
  },
} satisfies Record<string, Pictogram>;

export type IconName = keyof typeof ART;

export const hasIcon = (name: string): name is IconName => Object.hasOwn(ART, name);

const draw = (p: Piece, rim: number) => {
  const paint =
    p.line === undefined
      ? `fill="${rim ? "#fff" : p.color}"${rim ? ` stroke="#fff" stroke-width="${rim}"` : ""}`
      : `fill="none" stroke="${rim ? "#fff" : p.color}" stroke-width="${p.line + rim}"`;

  return `<path d="${p.d}" ${paint}${p.at === undefined ? "" : ` transform="${p.at}"`}/>`;
};

const RIM = 6.5;

const cache = new Map<IconName, string>();

/** A chunky white-rimmed pictogram on a flat colour, as an image address. */
export const iconUrl = (name: IconName) => {
  const known = cache.get(name);

  if (known !== undefined) {
    return known;
  }

  const { back, pieces }: Pictogram = ART[name];
  const layer = (rim: number) => pieces.map((p) => draw(p, rim)).join("");

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-36 -36 72 72" width="144" height="144">` +
    `<rect x="-36" y="-36" width="72" height="72" fill="${back}"/>` +
    `<path d="M-36 -36H36V-6C14 6 -14 6 -36 -6Z" fill="#fff" opacity=".16"/>` +
    `<g stroke-linejoin="round" stroke-linecap="round">` +
    `<g transform="translate(0 3)" opacity=".34" style="filter:brightness(0)">${layer(RIM)}</g>` +
    `${layer(RIM)}${layer(0)}</g></svg>`;

  const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  cache.set(name, url);

  return url;
};
