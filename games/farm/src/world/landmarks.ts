export interface Landmark {
  name: string;
  x: number;
  y: number;
  icon: string;
  hint: string;
}

// Route to the approach, never the obstacle or the roof above it.
export const LANDMARKS: readonly Landmark[] = [
  { hint: "Sleep here to start a new day.", icon: "chicken", name: "Farmhouse", x: 31, y: 16 },
  {
    hint: "Plant crops and ship your harvest by the west gate.",
    icon: "seeds",
    name: "Crop field",
    x: 10,
    y: 9,
  },
  { hint: "Stock up on seeds for the season.", icon: "egg", name: "General store", x: 56, y: 29 },
  {
    hint: "Bring a pickaxe to explore the depths.",
    icon: "ore_crystal",
    name: "Mine entrance",
    x: 44,
    y: 42,
  },
  { hint: "Buy a cow or sheep at the barn.", icon: "cow", name: "Barn", x: 62, y: 11 },
  { hint: "Visit the fenced pen to buy poultry.", icon: "chicken", name: "Coop", x: 59, y: 14 },
  {
    hint: "Cast from the north pier for carp and seasonal freshwater fish.",
    icon: "fish",
    name: "Pine Lake",
    x: 115,
    y: 16,
  },
  {
    hint: "Bake carrots or wheat at the mill north of the plots.",
    icon: "milk",
    name: "Windmill Fields",
    x: 75,
    y: 54,
  },
  {
    hint: "Try the pier for sardines and seasonal ocean fish.",
    icon: "duck",
    name: "Shell Cove",
    x: 145,
    y: 71,
  },
  {
    hint: "Follow the rails west to break rocks for stone.",
    icon: "ore_copper",
    name: "Copper Quarry",
    x: 27,
    y: 55,
  },
  {
    hint: "Look for wild mushrooms along the coast.",
    icon: "mushroom_blue",
    name: "Memorial Garden",
    x: 27,
    y: 79,
  },
];
