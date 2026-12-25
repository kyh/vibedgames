import { rand } from "../sys/rng.ts";

export type RunMods = {
  dmg: number;
  maxHearts: number;
  lifesteal: number;
  goldMult: number;
  armor: number;
  crit: number;
  critMult: number;
  regen: number;
  rage: number;
  /** Extra reach of the pull on loose loot, in px. */
  magnet: number;
  /** Damage a kill arcs into the nearest foe. */
  chain: number;
  /** Extra reach and bite of a dive's shockwave, as a fraction. */
  dive: number;
};

export const baseMods = () => ({
  armor: 0,
  chain: 0,
  crit: 0,
  critMult: 1.5,
  dive: 0,
  dmg: 1,
  goldMult: 1,
  lifesteal: 0,
  magnet: 0,
  maxHearts: 4,
  rage: 0,
  regen: 0,
});

export type Rarity = "common" | "rare" | "legendary";

export interface Relic {
  id: string;
  name: string;
  desc: string;
  /** The mark it wears at the shrine, by what it does. */
  sign: RelicSign;
  price: number;
  rarity: Rarity;
  apply: (m: RunMods) => void;
}

const RARITY_WEIGHT = { common: 60, legendary: 10, rare: 28 } satisfies Record<Rarity, number>;

export type RelicSign = "blade" | "bolt" | "fang" | "heart" | "shard" | "star" | "ward" | "wave";

export const RARITY_COLOR = {
  common: 0x9f_b0_c4,
  legendary: 0xff_b4_3c,
  rare: 0x5c_a8_ff,
} satisfies Record<Rarity, number>;

export const RELICS: Relic[] = [
  {
    apply: (m) => {
      m.dmg += 0.3;
    },
    desc: "+30% damage",
    id: "fury",
    name: "Fury Brand",
    price: 22,
    rarity: "common",
    sign: "blade",
  },
  {
    apply: (m) => {
      m.crit += 0.12;
    },
    desc: "+12% crit chance",
    id: "keen",
    name: "Keen Fang",
    price: 24,
    rarity: "common",
    sign: "star",
  },
  {
    apply: (m) => {
      m.maxHearts += 1;
    },
    desc: "+1 max heart",
    id: "vigor",
    name: "Vigor Charm",
    price: 24,
    rarity: "common",
    sign: "heart",
  },
  {
    apply: (m) => {
      m.armor += 0.22;
    },
    desc: "22% block",
    id: "ward",
    name: "Ward Stone",
    price: 26,
    rarity: "common",
    sign: "ward",
  },
  {
    apply: (m) => {
      m.lifesteal += 0.2;
    },
    desc: "20% lifesteal",
    id: "leech",
    name: "Leech Sigil",
    price: 30,
    rarity: "common",
    sign: "fang",
  },
  {
    apply: (m) => {
      m.goldMult += 0.25;
    },
    desc: "+25% shards",
    id: "greed",
    name: "Greed Idol",
    price: 16,
    rarity: "common",
    sign: "shard",
  },
  {
    apply: (m) => {
      m.regen += 1;
    },
    desc: "heal 1 every dawn",
    id: "mend",
    name: "Mending Moss",
    price: 28,
    rarity: "common",
    sign: "heart",
  },
  {
    apply: (m) => {
      m.magnet += 90;
      m.goldMult += 0.1;
    },
    desc: "loot flies to you, +10% shards",
    id: "lodestone",
    name: "Lodestone",
    price: 18,
    rarity: "common",
    sign: "shard",
  },
  {
    apply: (m) => {
      m.dive += 0.6;
    },
    desc: "+60% dive shockwave",
    id: "comet",
    name: "Comet Heel",
    price: 28,
    rarity: "common",
    sign: "wave",
  },
  {
    apply: (m) => {
      m.chain += 1;
    },
    desc: "kills arc lightning to a foe",
    id: "spark",
    name: "Chain Spark",
    price: 44,
    rarity: "rare",
    sign: "bolt",
  },
  {
    apply: (m) => {
      m.dmg += 0.6;
    },
    desc: "+60% damage",
    id: "edge",
    name: "Moon Edge",
    price: 40,
    rarity: "rare",
    sign: "blade",
  },
  {
    apply: (m) => {
      m.crit += 0.2;
      m.critMult += 0.5;
    },
    desc: "+20% crit, +50% crit damage",
    id: "assassin",
    name: "Assassin's Mark",
    price: 46,
    rarity: "rare",
    sign: "star",
  },
  {
    apply: (m) => {
      m.maxHearts += 2;
    },
    desc: "+2 max hearts",
    id: "heartroot",
    name: "Heartroot",
    price: 44,
    rarity: "rare",
    sign: "heart",
  },
  {
    apply: (m) => {
      m.armor += 0.4;
    },
    desc: "40% block",
    id: "aegis",
    name: "Aegis Sigil",
    price: 44,
    rarity: "rare",
    sign: "ward",
  },
  {
    apply: (m) => {
      m.lifesteal += 0.35;
    },
    desc: "35% lifesteal",
    id: "sanguine",
    name: "Sanguine Crown",
    price: 46,
    rarity: "rare",
    sign: "fang",
  },
  {
    apply: (m) => {
      m.goldMult += 0.5;
    },
    desc: "+50% shards",
    id: "fortune",
    name: "Fortune Coin",
    price: 34,
    rarity: "rare",
    sign: "shard",
  },
  {
    apply: (m) => {
      m.rage += 0.12;
    },
    desc: "+12% damage per missing heart",
    id: "bloodpact",
    name: "Blood Pact",
    price: 42,
    rarity: "rare",
    sign: "blade",
  },
  {
    apply: (m) => {
      m.maxHearts += 1;
      m.armor += 0.25;
    },
    desc: "+1 heart, 25% block",
    id: "warden",
    name: "Warden's Oath",
    price: 42,
    rarity: "rare",
    sign: "ward",
  },
  {
    apply: (m) => {
      m.maxHearts += 1;
      m.regen += 1;
    },
    desc: "+1 heart, heal 1 every dawn",
    id: "moonwell",
    name: "Moonwell",
    price: 44,
    rarity: "rare",
    sign: "heart",
  },
  {
    apply: (m) => {
      m.dmg += 1.2;
      m.maxHearts -= 1;
    },
    desc: "+120% damage, −1 max heart",
    id: "glassmoon",
    name: "Glass Moon",
    price: 58,
    rarity: "legendary",
    sign: "blade",
  },
  {
    apply: (m) => {
      m.crit += 0.25;
      m.critMult += 1;
    },
    desc: "+25% crit, +100% crit damage",
    id: "executioner",
    name: "Executioner",
    price: 62,
    rarity: "legendary",
    sign: "star",
  },
  {
    apply: (m) => {
      m.dmg += 0.8;
      m.lifesteal += 0.25;
      m.maxHearts -= 1;
    },
    desc: "+80% damage, 25% lifesteal, −1 heart",
    id: "berserker",
    name: "Berserker's Heart",
    price: 66,
    rarity: "legendary",
    sign: "blade",
  },
  {
    apply: (m) => {
      m.maxHearts += 1;
      m.regen += 2;
    },
    desc: "+1 heart, heal 2 every dawn",
    id: "phoenix",
    name: "Phoenix Ember",
    price: 60,
    rarity: "legendary",
    sign: "heart",
  },
  {
    apply: (m) => {
      m.chain += 2;
      m.dive += 1;
    },
    desc: "double arcs, +100% dive shockwave",
    id: "tempest",
    name: "Tempest Crown",
    price: 64,
    rarity: "legendary",
    sign: "bolt",
  },
  {
    apply: (m) => {
      m.rage += 0.22;
    },
    desc: "+22% damage per missing heart",
    id: "wrath",
    name: "Wrathblood",
    price: 64,
    rarity: "legendary",
    sign: "blade",
  },
  {
    apply: (m) => {
      m.goldMult += 1.5;
      m.crit += 0.12;
    },
    desc: "+150% shards, +12% crit",
    id: "midas",
    name: "Midas Relic",
    price: 52,
    rarity: "legendary",
    sign: "shard",
  },
  {
    apply: (m) => {
      m.crit += 0.22;
      m.lifesteal += 0.25;
    },
    desc: "+22% crit, 25% lifesteal",
    id: "deathbloom",
    name: "Deathbloom",
    price: 60,
    rarity: "legendary",
    sign: "star",
  },
];

export const pickRelics = (n: number, exclude: Set<string>) => {
  const pool = RELICS.filter((r) => !exclude.has(r.id));
  const out: Relic[] = [];

  while (out.length < n && pool.length > 0) {
    let total = 0;

    for (const r of pool) {
      total += RARITY_WEIGHT[r.rarity];
    }

    let roll = rand() * total;
    let idx = 0;

    for (let i = 0; i < pool.length; i += 1) {
      const r = pool[i];

      if (!r) {
        continue;
      }

      roll -= RARITY_WEIGHT[r.rarity];

      if (roll <= 0) {
        idx = i;
        break;
      }
    }

    const [r] = pool.splice(idx, 1);

    if (r) {
      out.push(r);
    }
  }

  return out;
};
