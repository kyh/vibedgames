import { heroes } from "../heroes.ts";
import type { Layer } from "./mixer.ts";

const elements = ["rift", "ember", "ice", "sun", "storm", "void"] as const;

type Element = (typeof elements)[number] | "lava";

const kinds = new Map<string, Element>(
  heroes.flatMap((hero, i) =>
    hero.spells.map(({ kind }) => [kind, elements[i] ?? "rift"] as const),
  ),
);

/** What an ability strikes with. Whatever is none has to do with the lava. */
export const elementOf = (kind: string) => kinds.get(kind) ?? "lava";

/** What a blow leaves in the ear besides the thud, by what struck. */
export const accents: Record<Element, readonly Layer[]> = {
  ember: [
    { clip: "ember", gain: 1 },
    { clip: "fire", rate: 1.7, gain: 0.45, length: 0.3 },
  ],
  ice: [
    { clip: "spike", rate: 1.1, gain: 1 },
    { clip: "glass", rate: 1.6, gain: 0.35, length: 0.3 },
  ],
  lava: [{ clip: "lava", gain: 0.8, length: 0.5 }],
  rift: [
    { clip: "slash", rate: 1.2, gain: 0.9 },
    { clip: "ring", rate: 1.6, gain: 0.35, length: 0.3 },
  ],
  storm: [
    { clip: "zap", gain: 0.9 },
    { clip: "gust", rate: 1.6, gain: 0.35, length: 0.25 },
  ],
  sun: [
    { clip: "sunburst", rate: 1.5, gain: 0.8, length: 0.35 },
    { clip: "chime", rate: 1.2, gain: 0.4 },
  ],
  void: [
    { clip: "shade", rate: 2.2, gain: 0.9, length: 0.3, back: true },
    { clip: "void", rate: 2.3, gain: 0.5, length: 0.35 },
  ],
};

const taken = 0.55;

const falls: readonly Layer[] = [
  { clip: "drum", rate: 0.9, gain: 0.45 },
  { clip: "fall", rate: 0.95, at: 0.42, gain: 0.45 },
];

export const deaths: Record<Element, readonly Layer[]> = {
  ember: [
    ...falls,
    { clip: "fire", rate: 0.85, at: taken, gain: 0.96 },
    { clip: "roar", rate: 0.8, at: taken, gain: 0.56, attack: 0.3, fade: 1.2 },
  ],
  ice: [
    ...falls,
    { clip: "frost", rate: 1.1, at: taken, gain: 0.8, length: 0.6 },
    { clip: "glass", rate: 0.7, at: taken + 0.6, gain: 1.1 },
  ],
  lava: [
    { clip: "lava", rate: 0.8, gain: 0.9 },
    { clip: "fire", rate: 0.7, gain: 0.6 },
    { clip: "drum", rate: 0.8, gain: 0.6 },
    { clip: "ember", rate: 0.7, at: 0.25, gain: 0.35 },
  ],
  rift: [
    ...falls,
    { clip: "tear", rate: 0.9, at: taken, gain: 0.8, back: true },
    { clip: "ring", rate: 0.7, at: taken, gain: 0.72 },
  ],
  storm: [
    ...falls,
    { clip: "thunder", rate: 0.9, at: taken, gain: 0.96 },
    { clip: "zap", rate: 0.8, at: taken + 0.3, gain: 0.56 },
  ],
  sun: [
    ...falls,
    { clip: "sunburst", rate: 0.7, at: taken, gain: 0.96 },
    { clip: "swell", rate: 0.9, at: taken, gain: 0.72 },
  ],
  void: [
    ...falls,
    { clip: "shade", rate: 0.75, at: taken, gain: 1.1 },
    { clip: "void", rate: 0.9, at: taken, gain: 0.72, back: true },
  ],
};

/** The knell for whoever struck the last blow. */
export const knell: readonly Layer[] = [
  { clip: "bell", rate: 0.9, at: 0.05, gain: 0.5 },
  { clip: "drum", rate: 0.65, gain: 0.5 },
];

/** What happens on the floor, whoever does it. */
export const moments = {
  jump: [
    { clip: "cloak", gain: 0.5 },
    { clip: "swish", rate: 1.1, gain: 0.3 },
  ],
  doubleJump: [
    { clip: "gust", rate: 1.8, gain: 0.45, length: 0.35 },
    { clip: "cloak", rate: 1.15, gain: 0.35 },
  ],
  land: [{ clip: "land", gain: 0.5 }],
  tumble: [
    { clip: "fall", gain: 0.55 },
    { clip: "grit", at: 0.04, gain: 0.2, length: 0.35 },
  ],
  escape: [
    { clip: "ring", rate: 1.3, gain: 0.5, length: 0.5 },
    { clip: "gust", rate: 1.3, gain: 0.5, length: 0.4 },
  ],
  fizzle: [
    { clip: "snap", rate: 0.7, gain: 0.45, length: 0.3 },
    { clip: "gust", rate: 0.7, gain: 0.35, length: 0.3 },
  ],
  return: [
    { clip: "ring", rate: 1.7, gain: 0.8 },
    { clip: "snap", rate: 0.9, gain: 0.5 },
  ],
  block: [
    { clip: "stone", rate: 1.9, gain: 0.45, length: 0.2 },
    { clip: "grit", gain: 0.3, length: 0.3 },
  ],
  shatter: [
    { clip: "glass", rate: 0.9, gain: 0.9 },
    { clip: "rubble", rate: 1.2, gain: 0.5 },
    { clip: "chime", rate: 0.7, at: 0.05, gain: 0.3 },
  ],
  burn: [{ clip: "ember", rate: 1.1, gain: 0.3 }],
  heal: [{ clip: "heal", rate: 1.25, gain: 0.35, length: 0.6, fade: 0.3 }],
} satisfies Record<string, readonly Layer[]>;

/** Sounds of the interface and the match. */
export const cues = new Map<string, readonly Layer[]>([
  ["browse", [{ clip: "tick", gain: 0.6 }]],
  [
    "pick",
    [
      { clip: "chime", gain: 0.6 },
      { clip: "drum", rate: 1.4, gain: 0.5, length: 0.5 },
    ],
  ],
  [
    "arm",
    [
      { clip: "chime", rate: 1.5, gain: 0.35, length: 0.35 },
      { clip: "cloak", rate: 1.2, gain: 0.3 },
      { clip: "tick", rate: 1.2, gain: 0.3 },
    ],
  ],
  [
    "drop",
    [
      { clip: "cloak", rate: 0.9, gain: 0.5 },
      { clip: "chime", rate: 0.8, gain: 0.3, length: 0.25, back: true },
    ],
  ],
  [
    "deny",
    [
      { clip: "drum", rate: 2, gain: 0.5, length: 0.12 },
      { clip: "drum", rate: 1.7, at: 0.1, gain: 0.5, length: 0.14 },
      { clip: "tick", rate: 0.6, gain: 0.35 },
    ],
  ],
  [
    "lava",
    [
      { clip: "lava", rate: 1.1, gain: 0.8, length: 0.8 },
      { clip: "ember", gain: 0.5 },
    ],
  ],
  [
    "ready",
    [
      ...[0, 0.8, 1.6].flatMap<Layer>((at) => [
        { clip: "drum", at, gain: 0.8 },
        { clip: "stone", rate: 1.5, at, gain: 0.25, length: 0.25 },
      ]),
      { clip: "roar", until: 2.5, rate: 0.7, attack: 1, gain: 0.2 },
    ],
  ],
  [
    "fight",
    [
      { clip: "drum", rate: 0.8, gain: 0.8 },
      { clip: "horn", gain: 0.9, rate: 1.2, length: 1.1, fade: 0.4 },
      { clip: "ring", rate: 1.1, gain: 0.5 },
    ],
  ],
  [
    "closing",
    [
      { clip: "horn", rate: 0.75, gain: 0.8 },
      { clip: "rubble", rate: 0.6, at: 0.15, gain: 0.6 },
      { clip: "slam", rate: 0.7, at: 0.1, gain: 0.5 },
    ],
  ],
  [
    "won",
    [
      { clip: "bell", rate: 1, gain: 0.7 },
      { clip: "bell", rate: 1.5, at: 0.16, gain: 0.6 },
      { clip: "drum", gain: 0.7 },
    ],
  ],
  [
    "lost",
    [
      { clip: "bell", rate: 0.7, gain: 0.7 },
      { clip: "bell", rate: 0.56, at: 0.3, gain: 0.6 },
      { clip: "drum", rate: 0.7, gain: 0.6 },
    ],
  ],
  ["victory", [{ clip: "won", gain: 1 }]],
  ["defeat", [{ clip: "lost", gain: 1 }]],
]);
