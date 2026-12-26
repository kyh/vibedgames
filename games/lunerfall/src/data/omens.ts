/** What sets one night apart from the next, in wire order. */
export const OMENS = ["none", "blood", "vigil", "hunt", "storm", "shower"] as const;

export type Omen = (typeof OMENS)[number];

export interface OmenKind {
  name: string;
  /** What it asks of the player, under the night's own banner. */
  line: string;
  color: number;
  /** How the crowd grows or thins under it. */
  crowd: number;
}

export const OMEN_KINDS = {
  blood: {
    color: 0xff_4d_7a,
    crowd: 1.7,
    line: "MORE OF THEM, AND TWICE THE SHARDS",
    name: "BLOOD MOON",
  },
  hunt: {
    color: 0xff_6b_c0,
    crowd: 0.7,
    line: "THE FALLEN IS COMING FOR YOU",
    name: "THE HUNT",
  },
  none: { color: 0xf4_f7_fb, crowd: 1, line: "", name: "" },
  shower: {
    color: 0xcf_e2_ff,
    crowd: 0.95,
    line: "WATCH THE GROUND, SHARDS LIE IN THE CRATERS",
    name: "MOON SHOWER",
  },
  storm: {
    color: 0xa9_8c_ff,
    crowd: 0.9,
    line: "LURE THEM UNDER THE LIGHTNING",
    name: "THUNDER NIGHT",
  },
  vigil: {
    color: 0xff_d1_5c,
    crowd: 0.85,
    line: "LIGHT THE BEACON OR THE NIGHT RUNS LONG",
    name: "THE VIGIL",
  },
} satisfies Record<Omen, OmenKind>;
