type Slot = readonly [x: number, y: number];

/** A walled yard: 2x2 slots in the order a sheep walks round them, doorways one tile wide. */
export interface Yard {
  walls: readonly Slot[];
  /** The slot kept for something that pays. */
  prize: Slot;
}

/** How wide and deep every plan is, in tiles. */
export const YARD = { deep: 8, wide: 11 };

/** The open spot inside every plan where its builder stands. */
export const HEARTH = { x: 5, y: 2.5 };

const PLANS: readonly Yard[] = [
  {
    prize: [3, 3],
    walls: [
      [0, 0],
      [2, 0],
      [4, 0],
      [6, 0],
      [8, 0],
      [8, 2],
      [8, 4],
      [8, 6],
      [6, 6],
      [4, 6],
      [2, 6],
      [0, 6],
      [0, 3],
      [5, 3],
    ],
  },
  {
    prize: [6, 3],
    walls: [
      [0, 6],
      [0, 4],
      [0, 2],
      [0, 0],
      [2, 0],
      [4, 0],
      [7, 0],
      [9, 0],
      [9, 2],
      [9, 4],
      [9, 6],
      [6, 6],
      [4, 6],
      [2, 6],
      [4, 3],
    ],
  },
  {
    prize: [9, 6],
    walls: [
      [8, 0],
      [6, 0],
      [4, 0],
      [2, 0],
      [0, 0],
      [0, 2],
      [0, 4],
      [0, 6],
      [2, 6],
      [4, 6],
      [6, 6],
      [9, 3],
      [7, 3],
      [5, 3],
      [3, 3],
    ],
  },
];

const flip = ([x, y]: Slot) => [YARD.wide - 2 - x, y] as const;

/** One of the plans, as drawn or mirrored. */
export const planYard = (rng: () => number) => {
  const plan: Yard = PLANS[Math.floor(rng() * PLANS.length)] ?? { prize: [0, 0], walls: [] };

  if (rng() < 0.5) {
    return plan;
  }

  return { prize: flip(plan.prize), walls: plan.walls.map(flip) };
};
