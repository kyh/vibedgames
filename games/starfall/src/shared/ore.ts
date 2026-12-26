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

/** Most of one ore a ship can carry. The wire and a death's drop hold as much,
 *  so none is lost on the way. */
export const HOLD_KIND_MAX = 999;

/** Most pieces of one kind a single raider's hit shakes loose (PLUNDER). */
export const KNOCK_MAX = 8;

const PACK_STEP = HOLD_KIND_MAX + 1;

/** A hold as one number, for the wire. */
export const packHold = (hold: Hold) =>
  [...ORE_SPECS.keys()].reduceRight(
    (sum, kind) => sum * PACK_STEP + Math.min(HOLD_KIND_MAX, hold.get(kind) ?? 0),
    0,
  );

export const unpackHold = (packed: number) => {
  const hold: Hold = new Map();
  let rest = Math.max(0, Math.floor(packed));

  for (const kind of ORE_SPECS.keys()) {
    hold.set(kind, rest % PACK_STEP);
    rest = Math.floor(rest / PACK_STEP);
  }

  return hold;
};

export const holdTotal = (hold: Hold) => {
  let sum = 0;

  for (const count of hold.values()) {
    sum += count;
  }

  return sum;
};
