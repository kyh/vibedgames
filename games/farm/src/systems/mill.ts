import { MAX_ENERGY } from "../config";
import { itemName, sameItem } from "../data/items";
import type { Item } from "../data/items";
import type { Inventory } from "./inventory";

export const MILL = { x: 72, y: 46 };
export const millCounter = (x: number, y: number) =>
  y === MILL.y && (x === MILL.x || x === MILL.x + 1);

interface Recipe {
  id: string;
  name: string;
  ingredients: readonly Item[];
  energy: number;
  price: number;
}

const carrot: Item = { crop: "carrot", kind: "produce" };
export const BAKES = [
  {
    energy: 18,
    id: "loaf",
    ingredients: [{ crop: "wheat", kind: "produce" }],
    name: "Wheat loaf",
    price: 28,
  },
  { energy: 25, id: "roast", ingredients: [carrot], name: "Roast carrot", price: 42 },
  {
    energy: 55,
    id: "cake",
    ingredients: [carrot, { kind: "animal_product", product: "egg" }],
    name: "Willow’s cake",
    price: 95,
  },
] as const satisfies readonly Recipe[];

export type Bake = (typeof BAKES)[number];
export type Serve = "eat" | "sell";

interface Baker {
  energy: number;
  gold: number;
  inv: Inventory;
  work: { goldEarned: number };
}

export const available = (baker: Baker, input: Item) =>
  baker.inv.count((item) => sameItem(item, input));

export const energyGain = (baker: Baker, recipe: Bake) =>
  Math.min(MAX_ENERGY - baker.energy, recipe.energy);

// The order is either eaten or sold on the spot. Nothing is withdrawn until
// every ingredient and the selected outcome have been checked again.
export const bake = (
  baker: Baker,
  recipe: Bake,
  serve: Serve,
  known: boolean,
  pending: boolean,
) => {
  if (pending) {
    return "Waiting for the farm to sync.";
  }
  if (recipe.id === "cake" && !known) {
    return "Learn the recipe from Willow first.";
  }
  if (serve === "eat" && energyGain(baker, recipe) <= 0) {
    return "Your energy is full.";
  }
  for (const item of recipe.ingredients) {
    if (available(baker, item) < 1) {
      return `Bring one ${itemName(item).toLowerCase()}.`;
    }
  }
  for (const item of recipe.ingredients) {
    baker.inv.remove(item);
  }
  if (serve === "eat") {
    baker.energy += energyGain(baker, recipe);
  } else {
    baker.gold += recipe.price;
    baker.work.goldEarned += recipe.price;
  }
  return null;
};
