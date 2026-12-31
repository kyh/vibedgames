import * as THREE from "three";

import { PAINT as P } from "./palette.ts";

interface Hue {
  low: string;
  mid: string;
  top: string;
}

interface Season {
  hues: readonly [Hue, Hue, Hue, Hue, Hue];
  /** What the spring lawn becomes. */
  lawn: string;
  /** The grass on hilltops, and how strongly each level of height brings it out. */
  crest: { color: string; strong: number };
  /** Lawn, hilltops and woods on the small map. */
  map: {
    crest: readonly [number, number, number];
    lawn: readonly [number, number, number];
    wood: string;
  };
}

const SPRING_LAWN = "#93d047";

/** Spring, autumn, blossom and highland: what each paints its crowns and its lawn. */
export const SEASONS: readonly [Season, Season, Season, Season] = [
  {
    hues: [
      { low: P.skirt, mid: P.leaf, top: P.crown },
      { low: "#1f7a7c", mid: "#3fae7c", top: "#93dc7e" },
      { low: "#b04c92", mid: "#e581a8", top: "#f9bccb" },
      { low: "#bf5f3c", mid: "#f2a53e", top: "#ffdc68" },
      { low: "#1d6474", mid: "#2f8f78", top: "#66bd76" },
    ],
    crest: { color: "#dfe58a", strong: 0.3 },
    lawn: SPRING_LAWN,
    map: { crest: [206, 226, 120], lawn: [143, 208, 124], wood: "#3f9a55" },
  },
  {
    hues: [
      { low: "#a04a3c", mid: "#e27a3a", top: "#ffb850" },
      { low: "#a0602c", mid: "#e0a138", top: "#fbdc68" },
      { low: "#8a3352", mid: "#cf4f58", top: "#f38f72" },
      { low: "#8c6a2c", mid: "#c9a43e", top: "#ecd76c" },
      { low: "#2b6560", mid: "#5a925a", top: "#a5c063" },
    ],
    crest: { color: "#86b84c", strong: 0.46 },
    lawn: "#cfca52",
    map: { crest: [142, 186, 84], lawn: [221, 205, 118], wood: "#c8692f" },
  },
  {
    hues: [
      { low: "#b2558f", mid: "#ea8db0", top: "#fcc9d4" },
      { low: "#2a8068", mid: "#5bb97a", top: "#a9e08a" },
      { low: "#8a5fb0", mid: "#bf95dd", top: "#e7cdf4" },
      { low: "#c0688a", mid: "#f5b1b8", top: "#ffe6dc" },
      { low: "#23706c", mid: "#419c7c", top: "#82cd88" },
    ],
    crest: { color: "#dcec9a", strong: 0.32 },
    lawn: "#86d273",
    map: { crest: [212, 236, 150], lawn: [158, 222, 158], wood: "#e07ba6" },
  },
  {
    hues: [
      { low: "#1d5a68", mid: "#2f8c80", top: "#78c891" },
      { low: "#2a5380", mid: "#4684a8", top: "#8fc9ca" },
      { low: "#4b4a94", mid: "#7f80c8", top: "#bcbeee" },
      { low: "#2a6a58", mid: "#4aa06c", top: "#9cd488" },
      { low: "#1d4c66", mid: "#2b747c", top: "#5fb391" },
    ],
    crest: { color: "#c2e09a", strong: 0.34 },
    lawn: "#72c281",
    map: { crest: [186, 224, 150], lawn: [122, 200, 168], wood: "#2f7486" },
  },
];

const tones = (season: Season) =>
  season.hues.flatMap((h) => [h.low, h.mid, h.top].map((c) => new THREE.Color(c)));

export const HUE_TONES = SEASONS[0].hues.length * 3;

/** What the painted lawn and crowns read their season from. */
export const season = {
  uCrest: { value: new THREE.Vector4(1, 1, 1, 0) },
  uHues: { value: tones(SEASONS[0]) },
  uLawn: { value: new THREE.Vector3(1, 1, 1) },
};

export const paletteOf = (n: number) => SEASONS[n] ?? SEASONS[0];

/** Repaint every lawn and crown for a season. */
export const setSeason = (n: number) => {
  const next = paletteOf(n);
  const from = new THREE.Color(SPRING_LAWN);
  const to = new THREE.Color(next.lawn);
  const crest = new THREE.Color(next.crest.color);
  season.uCrest.value.set(crest.r, crest.g, crest.b, next.crest.strong);
  season.uHues.value = tones(next);
  season.uLawn.value.set(to.r / from.r, to.g / from.g, to.b / from.b);
};
