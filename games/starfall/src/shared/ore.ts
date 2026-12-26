export const ORE_IRON = 1;
export const ORE_LUMEN = 2;
export const ORE_CORE = 3;

interface OreSpec {
  name: string;
  tint: number;
  /** Scored per piece banked. */
  points: number;
}

export const ORE_SPECS: ReadonlyMap<number, OreSpec> = new Map([
  [ORE_IRON, { name: "IRON", points: 1, tint: 0xe0_a2_70 }],
  [ORE_LUMEN, { name: "LUMEN", points: 3, tint: 0x5c_f2_d6 }],
  [ORE_CORE, { name: "CORE", points: 8, tint: 0xc0_84_fc }],
]);

/** What a ship carries: how much of each ore, by kind. */
export type Hold = Map<number, number>;

export const holdTotal = (hold: Hold) => {
  let sum = 0;

  for (const count of hold.values()) {
    sum += count;
  }

  return sum;
};
