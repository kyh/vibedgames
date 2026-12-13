import type { Item } from "./items";

export type NpcId = "willow" | "finn" | "hazel";

export type GiftReaction = "love" | "like" | "neutral" | "dislike";

export interface NpcDef {
  id: NpcId;
  name: string;
  role: string;
  homeTile: { tx: number; ty: number };
  greeting: string;
  lines: string[];
  react: (item: Item) => GiftReaction;
}

export type NpcTable = { [K in NpcId]: NpcDef };

// Gifts of an unlisted kind get a polite shrug.
const taste =
  (by: Partial<Record<Item["kind"], GiftReaction>>) =>
  (it: Item): GiftReaction =>
    by[it.kind] ?? "neutral";

const HAZEL_ORES: ReadonlySet<string> = new Set(["crystal", "copper", "coal"]);
const hazelTaste = taste({ fish: "like", forage: "dislike" });

export const NPCS: NpcTable = {
  finn: {
    greeting: "Ahoy! Fish biting today?",
    homeTile: { tx: 70, ty: 33 },
    id: "finn",
    lines: [
      "The big ones come out in the rain.",
      "Pufferfish in summer — tricky little things.",
      "Level up fishing and the reel gets way easier.",
      "Caught a Legend once. Nobody believes me.",
    ],
    name: "Finn",
    react: taste({ animal_product: "like", fish: "love", produce: "dislike" }),
    role: "the angler",
  },
  hazel: {
    greeting: "Mind the skeletons down there.",
    homeTile: { tx: 47, ty: 42 },
    id: "hazel",
    lines: [
      "Deeper floors, better ore. And worse company.",
      "Crystals fetch a fine price at the store.",
      "Upgrade that combat skill before you go too deep.",
      "Coal keeps the forge going. Bring me some?",
    ],
    name: "Hazel",
    react: (it) => (it.kind === "resource" && HAZEL_ORES.has(it.res) ? "love" : hazelTaste(it)),
    role: "the miner",
  },
  willow: {
    greeting: "Oh, hello neighbour!",
    homeTile: { tx: 13, ty: 14 },
    id: "willow",
    lines: [
      "Your crops are looking wonderful.",
      "A rainy morning saves a whole can of water.",
      "Sunflowers always cheer me up.",
      "Be sure to sleep — overworking ruins the harvest.",
    ],
    name: "Willow",
    react: taste({ fish: "dislike", forage: "love", produce: "like" }),
    role: "the gardener",
  },
};

export const NPC_IDS = ["willow", "finn", "hazel"] as const satisfies readonly NpcId[];

export const REACTION_DELTA = {
  dislike: -8,
  like: 12,
  love: 25,
  neutral: 5,
} satisfies Record<GiftReaction, number>;
export const REACTION_LINE = {
  dislike: "Hmph. Not really my thing.",
  like: "How thoughtful, thank you!",
  love: "Oh, I LOVE this! Thank you!",
  neutral: "Oh… thanks, I suppose.",
} satisfies Record<GiftReaction, string>;

export const giftable = (item: Item): boolean =>
  (item.kind === "resource" && HAZEL_ORES.has(item.res)) ||
  item.kind === "produce" ||
  item.kind === "fish" ||
  item.kind === "forage" ||
  item.kind === "animal_product";

export const hearts = (friendship: number): number =>
  // 0..10 hearts, 50 pts each
  Math.max(0, Math.min(10, Math.floor(friendship / 50)));

// Trail repairs change how the villagers greet the farmer. Each has a memory
// of the storm and a reason to keep visiting after the lanterns are lit.
const MEMORIES = {
  finn: [
    "Fog like milk that night. The bell on my net was all I could hear.",
    "There’s a light on the water again. I keep mistaking it for a star.",
    "The crew made it home. My little brother was on that boat.",
    "I saved you the bow seat. Next calm morning, we’ll go out together.",
  ],
  hazel: [
    "I’ve been picking pieces of the old lantern out of the gravel all week.",
    "One more light. It’s getting easier to walk that road after dark.",
    "My sister drew tiny faces on every mushroom. She’d have liked you.",
    "I left a copy of her sketch at the forge. Come by whenever you miss her.",
  ],
  willow: [
    "You can plant right outside your farmhouse. Just give it a little water.",
    "I saw that warm glow all the way from the field last night.",
    "The miller sent rolls for everyone. You should’ve seen Finn with the butter.",
    "I’ve saved a place for you at our table. You’re one of us now.",
  ],
} as const satisfies Record<NpcId, readonly string[]>;

export const greetingFor = (id: NpcId, day: number, lit: number, friendship: number) => {
  const lines = MEMORIES[id];
  if (lit === 2 && friendship >= 150 && day % 2 === 0) {
    return lines[3];
  }
  if (day % 3 === 1) {
    return lines[Math.min(2, lit)] ?? lines[0];
  }
  const npc = NPCS[id];
  if (day % 3 === 2) {
    return npc.greeting;
  }
  return npc.lines[(Math.floor(day / 3) - 1) % npc.lines.length] ?? npc.greeting;
};
