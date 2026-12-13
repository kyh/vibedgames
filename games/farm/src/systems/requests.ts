import { itemName, sameItem, sellValue } from "../data/items";
import type { Item } from "../data/items";
import { LANDMARKS } from "../world/landmarks";
import type { Landmark } from "../world/landmarks";
import type { World } from "../world/world";
import type { Inventory } from "./inventory";
import type { NpcId } from "../data/npcs";

export interface Request {
  id: string;
  title: string;
  author: NpcId;
  place: Landmark;
  letter: string;
  note: string;
  need: string;
  returnNote: string;
  accepts?: (item: Item) => boolean;
}

const stop = (name: string) => {
  const place = LANDMARKS.find((p) => p.name === name);
  if (!place) {
    throw new Error(`Missing stop ${name}`);
  }
  return place;
};

export const REQUESTS: readonly Request[] = [
  {
    author: "willow",
    id: "porch",
    letter:
      "The storm blew out all six trail lanterns. Let’s start at your porch. Get one seed growing and I’ll bring over a fresh wick.",
    need: "Plant and water one crop",
    note: "Hoe the patch in front of the farmhouse. Plant seeds, then use the watering can on that square. Tap the tile or press E, Space or controller A to use each tool.",
    place: stop("Farmhouse"),
    returnNote:
      "Your porch is glowing again. Water your crop each morning and sleep at the farmhouse so it grows.",
    title: "The first light",
  },
  {
    accepts: (i) => i.kind === "fish",
    author: "finn",
    id: "pine",
    letter:
      "I used to watch the little silver fish gather under the pier light. Bring a fish for supper and we’ll see if they remember.",
    need: "One fish",
    note: "Stand at the tip of the pier and cast into the lake. Any fish will do.",
    place: stop("Pine Lake"),
    returnNote: "See that silver ripple under the boards? They remember.",
    title: "Supper on the pier",
  },
  {
    accepts: (i) => i.kind === "resource" && (i.res === "stone" || i.res === "copper"),
    author: "hazel",
    id: "forge",
    letter:
      "The last gust took the lamp and half the wall with it. I’ve got mortar left over from the forge. Could you find me a solid stone?",
    need: "One stone or copper ore",
    note: "Break a boulder with the pickaxe. You can also dig for copper in the mine.",
    place: stop("Copper Quarry"),
    returnNote: "That post will outlast us both. Now I can see the last cart coming home.",
    title: "A steady footing",
  },
  {
    accepts: (i) => i.kind === "produce" || i.kind === "animal_product",
    author: "willow",
    id: "mill",
    letter:
      "The miller won’t stop work long enough to eat. Bring something from your farm and I’ll put a pot on the stove while he fixes the lamp.",
    need: "One crop or animal product",
    note: "Water a planted crop every day until harvest, or bring fresh goods from your coop or barn.",
    place: stop("Windmill Fields"),
    returnNote:
      "The miller traded me a sack of flour. You’ll smell fresh bread all the way down the lane.",
    title: "Bread for the night shift",
  },
  {
    accepts: (i) => i.kind === "resource" && (i.res === "wood" || i.res === "copper"),
    author: "finn",
    id: "cape",
    letter:
      "A boat missed the jetty last night. The beacon needs a new frame before the tide turns. Do you have a spare plank?",
    need: "One wood or copper ore",
    note: "Fell a tree with the axe for wood. A copper brace will hold just as well.",
    place: stop("Shell Cove"),
    returnNote: "Two flashes from the water! The crew saw us.",
    title: "Last boat home",
  },
  {
    accepts: (i) => i.kind === "forage" || (i.kind === "produce" && i.crop === "sunflower"),
    author: "hazel",
    id: "garden",
    letter:
      "My sister kept a sketchbook of every mushroom on this island. I’d like to leave one by her lantern. A flower would be lovely too.",
    need: "One mushroom or sunflower",
    note: "Follow the trail west through the trees to a small sandbar. Walk over a mushroom to pick it up.",
    place: stop("Memorial Garden"),
    returnNote: "I found her little sketch of this very path. Thank you for walking it with me.",
    title: "In remembrance",
  },
];

export const restoreRequests = (raw?: readonly string[]): Set<string> =>
  new Set(REQUESTS.filter((r) => Array.isArray(raw) && raw.includes(r.id)).map((r) => r.id));
export const trailComplete = (completed: ReadonlySet<string>) =>
  REQUESTS.every((r) => completed.has(r.id));
export const litAt = (completed: ReadonlySet<string>, x: number, y: number) =>
  (trailComplete(completed) && LANDMARKS.some((p) => p.x === x && p.y === y)) ||
  REQUESTS.some((r) => r.place.x === x && r.place.y === y && completed.has(r.id));

export interface RequestState {
  tendedCrop?: boolean;
  completed: Set<string>;
  inv: Inventory;
  world: World;
  tx: number;
  ty: number;
}

const offering = (inv: Inventory, request: Request) => {
  let best: Item | null = null;
  for (const slot of [...inv.slots, ...inv.pack]) {
    if (
      slot &&
      slot.qty > 0 &&
      request.accepts?.(slot.item) &&
      (!best || sellValue(slot.item) < sellValue(best))
    ) {
      best = slot.item;
    }
  }
  return best;
};

export const requestStatus = (state: RequestState, request: Request) => {
  const { completed, inv, world, tx, ty } = state;
  if (completed.has(request.id)) {
    return { kind: "lit" } as const;
  }
  const item = offering(inv, request);
  if (!request.accepts) {
    const tended =
      state.tendedCrop ||
      [...world.crops].some(([i, c]) => world.watered[i] === 1 || c.daysGrown > 0);
    if (!tended) {
      return { kind: "plant" } as const;
    }
  } else if (!item) {
    return { kind: "gather" } as const;
  } else if (Math.max(Math.abs(tx - request.place.x), Math.abs(ty - request.place.y)) > 3) {
    return { item, kind: "travel" } as const;
  }
  return {
    item,
    kind: "ready",
    label: item ? `Give 1 × ${itemName(item)}` : "Light the porch",
  } as const;
};

// Re-evaluate inventory and position when the player confirms. A delayed co-op
// correction must never substitute a different item for the one on the button.
export const deliver = (state: RequestState, request: Request, shown: Item | null) => {
  const status = requestStatus(state, request);
  if (status.kind !== "ready") {
    return 0;
  }
  const { item } = status;
  if (item && (!shown || !sameItem(shown, item) || !state.inv.remove(item))) {
    return 0;
  }
  state.completed.add(request.id);
  return 50 + (item ? sellValue(item) : 0);
};
