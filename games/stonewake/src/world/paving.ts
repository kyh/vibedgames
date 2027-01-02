/** Rings of the floor from the Heart out: outer edge in metres, stones in the ring, and what it is. */
export const paving = [
  { edge: 3.1, count: 1, kind: "seal" },
  { edge: 3.6, count: 32, kind: "band" },
  { edge: 5.7, count: 16, kind: "stone" },
  { edge: 7.7, count: 24, kind: "stone" },
  { edge: 8.25, count: 64, kind: "band" },
  { edge: 10.5, count: 24, kind: "stone" },
  { edge: 12.6, count: 32, kind: "stone" },
  { edge: 14.6, count: 40, kind: "stone" },
  { edge: 15.2, count: 96, kind: "band" },
  { edge: 17.6, count: 40, kind: "stone" },
  { edge: 19.8, count: 48, kind: "stone" },
  { edge: 20.3, count: 128, kind: "band" },
  { edge: 22.4, count: 56, kind: "stone" },
] as const;

/** How far each ring is turned, as a share of one stone. */
export const turned = (ring: number) => (ring * 0.37) % 1;

/** The enamel of each quarter: ivory's blue, clay's oxblood, the watch's green, the rift's violet. */
export const enamel = [0x2a_46_82, 0x82_2c_26, 0x2c_62_4e, 0x50_36_7e] as const;
