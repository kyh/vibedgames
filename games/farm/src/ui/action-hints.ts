import type { Inventory } from "../systems/inventory.ts";
import { hotbarKey } from "../render/hotbar-layout.ts";
import { localCatch } from "../data/fish.ts";
import { fishingSpotAt } from "../world/regions.ts";
import { CROPS, isMature } from "../data/crops.ts";
import type { Item, ToolId } from "../data/items.ts";
import { seasonOfDay } from "../data/calendar.ts";
import { GROUND, tileIdx } from "../world/world.ts";
import type { CropState, World, WorldObject } from "../world/world.ts";

/** What the farmer is looking at, read from the scene at the moment of the ask. */
export interface HintContext {
  world: World;
  tx: number;
  ty: number;
  item: Item | null;
  energy: number;
  canCharge: number;
  day: number;
  hasPickaxe: boolean;
  amHost: boolean;
  guide?: { device: "keys" | "touch" | "pad"; inventory: Inventory };
}

const REST = "Out of energy — rest at home";

const holdsTool = (item: Item | null, tool: ToolId) => item?.kind === "tool" && item.tool === tool;

const objectHint = (c: HintContext, object: WorldObject) => {
  switch (object.type) {
    case "house": {
      return c.amHost
        ? "Sleep to restore energy and begin a new day"
        : "The host starts the next day";
    }

    case "shop": {
      return "Buy seeds and supplies";
    }

    case "bin": {
      return "Review goods for shipping";
    }

    case "cave": {
      return c.hasPickaxe ? "Enter the mine" : "Bring a pickaxe to enter the mine";
    }

    case "barn":
    case "coop": {
      return "Visit the animal shop";
    }

    case "forage": {
      return "Collect wild produce";
    }

    case "tree": {
      if (!holdsTool(c.item, "axe")) {
        return "Equip an axe to chop";
      }

      return c.energy > 0 ? "Chop wood" : REST;
    }

    case "rock": {
      if (!holdsTool(c.item, "pickaxe")) {
        return "Equip a pickaxe to mine";
      }

      return c.energy > 0 ? "Break stone" : REST;
    }

    default: {
      return null;
    }
  }
};

const seedHint = (c: HintContext, item: Extract<Item, { kind: "seed" }>, idx: number) => {
  if ((c.world.tilled[idx] ?? 0) === 0) {
    return "Till the soil before planting";
  }

  const crop = CROPS[item.crop];

  return crop.seasons.includes(seasonOfDay(c.day))
    ? `Plant ${crop.name}`
    : `${crop.name} needs another season`;
};

const hoeHint = (c: HintContext) => {
  if (c.energy <= 0) {
    return REST;
  }

  if ((c.world.tilled[tileIdx(c.tx, c.ty)] ?? 0) !== 0) {
    return "Select seeds to plant here";
  }

  return c.world.canTill(c.tx, c.ty) ? "Till soil for seeds" : "Find bare soil to till";
};

const canHint = (c: HintContext) => {
  if ((c.world.watered[tileIdx(c.tx, c.ty)] ?? 0) !== 0) {
    return "Soil watered · Plant seeds here";
  }

  if (c.energy <= 0) {
    return REST;
  }

  if (c.world.getGround(c.tx, c.ty) === GROUND.water) {
    return "Refill your watering can";
  }

  if (c.canCharge <= 0) {
    return "Empty can — refill at the pond";
  }

  return (c.world.tilled[tileIdx(c.tx, c.ty)] ?? 0) === 0
    ? "Till the soil before watering"
    : "Water the soil for overnight growth";
};

const rodHint = (c: HintContext) => {
  if (c.world.getGround(c.tx, c.ty) !== GROUND.water) {
    return "Face water to fish";
  }

  const fish = localCatch(fishingSpotAt(c.tx, c.ty), seasonOfDay(c.day));

  return fish.length ? `Cast · More ${fish.map((f) => f.name).join(", ")}` : "Cast into the water";
};

const TOOL_HINTS = {
  axe: () => "Face a tree to chop wood",
  can: canHint,
  hoe: hoeHint,
  pickaxe: () => "Face a rock to gather stone",
  rod: rodHint,
  sword: () => "Bring your sword into the mine",
} satisfies { [K in ToolId]: (c: HintContext) => string };

const cropHint = (c: HintContext, crop: CropState, idx: number) => {
  const def = CROPS[crop.crop];

  if (isMature(def, crop.daysGrown)) {
    return `Harvest the ripe ${def.name.toLowerCase()}`;
  }

  const days = def.growthDays - crop.daysGrown;

  if (!def.seasons.includes(seasonOfDay(c.day + days))) {
    return `${def.name} will wilt before harvest`;
  }

  if ((c.world.watered[idx] ?? 0) !== 0) {
    if (!c.amHost) {
      return `Watered · Host advances the day · ${days}d left`;
    }

    return days === 1
      ? "Watered · Sleep to harvest tomorrow"
      : `Watered · Sleep to grow · ${days} days left`;
  }

  if (c.energy <= 0) {
    return REST;
  }

  if (c.canCharge <= 0) {
    return "Empty can — refill at the pond";
  }

  return `Water ${def.name.toLowerCase()} · ${days} ${days === 1 ? "day" : "days"} to harvest`;
};

const pick = (
  { device, inventory }: NonNullable<HintContext["guide"]>,
  test: (item: Item) => boolean,
  label: string,
) => {
  const index = inventory.slots.findIndex((slot) => slot !== null && test(slot.item));

  if (index === -1) {
    if (!inventory.pack.some((slot) => slot !== null && test(slot.item))) {
      return null;
    }

    const bag = { keys: "I", pad: "Y", touch: "Bag" };

    return `${bag[device]} · Move ${label} to hotbar`;
  }

  const select = { keys: hotbarKey(index) || "Click", pad: "LB/RB", touch: "Tap" };

  return `${select[device]} · ${label}`;
};

const selectSeeds = (c: HintContext, guide: NonNullable<HintContext["guide"]>, use: string) => {
  const { inventory } = guide;
  const season = seasonOfDay(c.day);

  if (c.item?.kind === "seed" && CROPS[c.item.crop].seasons.includes(season)) {
    return `${use} · Plant ${CROPS[c.item.crop].name}`;
  }

  const seeds = [...inventory.slots, ...inventory.pack].find(
    (s) => s?.item.kind === "seed" && CROPS[s.item.crop].seasons.includes(season),
  )?.item;

  if (seeds?.kind === "seed") {
    return pick(
      guide,
      (item) => item.kind === "seed" && item.crop === seeds.crop,
      `${CROPS[seeds.crop].name} seeds`,
    );
  }

  return null;
};

const guideHint = (c: HintContext, idx: number, crop?: CropState) => {
  if (!c.guide) {
    return null;
  }

  const { device } = c.guide;
  const use = { keys: "E/Space", pad: "A", touch: "Tap tile" };

  if (crop) {
    if (Boolean(c.world.watered[idx]) || crop.daysGrown > 0) {
      const open = { keys: "Q", pad: "X", touch: "Tap Requests" };

      return `${open[device]} · Light the porch`;
    }

    if (c.energy <= 0 || c.canCharge <= 0) {
      return null;
    }

    return holdsTool(c.item, "can")
      ? `${use[device]} · Water ${CROPS[crop.crop].name}`
      : pick(c.guide, (item) => holdsTool(item, "can"), "Watering Can");
  }

  if (c.energy <= 0) {
    return null;
  }

  if ((c.world.tilled[idx] ?? 0) !== 0) {
    return selectSeeds(c, c.guide, use[device]);
  }

  if (!c.world.canTill(c.tx, c.ty)) {
    return null;
  }

  if (holdsTool(c.item, "hoe")) {
    return device === "touch"
      ? "Tap highlighted tile to till"
      : `${use[device]} · Till highlighted tile`;
  }

  return c.item?.kind === "seed" || holdsTool(c.item, "can")
    ? pick(c.guide, (item) => holdsTool(item, "hoe"), "Hoe")
    : null;
};

/** Read-only teaching beside the selected tool; action resolution stays in GameScene.tryAction. */
export const hintFor = (c: HintContext) => {
  const { world, tx, ty, item } = c;
  const object = world.objectAt(tx, ty);

  if (object) {
    return objectHint(c, object);
  }

  const idx = tileIdx(tx, ty);
  const crop = world.crops.get(idx);
  const guide = guideHint(c, idx, crop);

  if (guide !== null) {
    return guide;
  }

  if (crop) {
    return cropHint(c, crop, idx);
  }

  if (!item) {
    return "Select a tool or seeds from your hotbar";
  }

  if (item.kind === "seed") {
    return seedHint(c, item, idx);
  }

  if (item.kind !== "tool") {
    return "Gift to a villager or review goods at the bin";
  }

  return TOOL_HINTS[item.tool](c);
};
