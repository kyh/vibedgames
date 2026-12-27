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
  /** Damage a dash cuts into whatever it passes through. */
  phantom: number;
  /** Damage of the wave a finishing swing throws. */
  crescent: number;
  /** Blades of moonlight circling the hero. */
  moons: number;
  /** Bolts a dive calls down on the nearest foes. */
  thunder: number;
  /** Damage of the burst every tenth kill of a combo sets off. */
  nova: number;
  /** Extra jumps in the air. */
  feather: number;
  /** Damage of an arrow struck back at the dark. */
  mirror: number;
  /** Damage a stomp sends out along the ground. */
  quake: number;
  /** Killing blows survived each night. */
  ember: number;
};

export const baseMods = () => ({
  armor: 0,
  chain: 0,
  crit: 0,
  crescent: 0,
  critMult: 1.5,
  dive: 0,
  dmg: 1,
  ember: 0,
  feather: 0,
  goldMult: 1,
  lifesteal: 0,
  magnet: 0,
  maxHearts: 4,
  mirror: 0,
  moons: 0,
  nova: 0,
  phantom: 0,
  quake: 0,
  rage: 0,
  regen: 0,
  thunder: 0,
});

const BOSS_KEEPS = 0.62;

/** What a boss's life is multiplied by: most, never all, of how much harder this build hits than `bare` hands do. */
export const buildMight = (m: RunMods, bare: number) => {
  const hits =
    (m.dmg - bare + 1) * (1 + Math.min(1, m.crit) * (m.critMult - 1)) +
    0.08 * (m.moons + m.phantom + m.crescent + m.thunder + m.chain);

  return 1 + (hits - 1) * BOSS_KEEPS;
};

export type Rarity = "common" | "rare" | "legendary";

export interface Relic {
  id: string;
  name: string;
  desc: string;
  /** The mark it wears at the shrine, by what it does. */
  sign: RelicSign;
  price: number;
  rarity: Rarity;
  /** It gives a move something new to do, instead of a bigger number. */
  verb?: true;
  /** It takes something too, so it is only ever chosen, never handed over. */
  toll?: true;
  apply: (m: RunMods) => void;
}

const RARITY_WEIGHT = { common: 60, legendary: 10, rare: 28 } satisfies Record<Rarity, number>;

export type RelicSign =
  | "axe"
  | "blade"
  | "bolt"
  | "brand"
  | "coin"
  | "comet"
  | "crescent"
  | "crown"
  | "dash"
  | "drop"
  | "ember"
  | "fang"
  | "feather"
  | "heart"
  | "horns"
  | "leaf"
  | "magnet"
  | "mirror"
  | "moons"
  | "rain"
  | "reticle"
  | "ring"
  | "shatter"
  | "star"
  | "ward"
  | "wave"
  | "well"
  | "wing";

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
    sign: "brand",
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
    desc: "22% chance to shrug off a hit",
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
      m.regen += 1;
    },
    desc: "heal 1 every dawn",
    id: "mend",
    name: "Mending Moss",
    price: 28,
    rarity: "common",
    sign: "leaf",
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
    sign: "magnet",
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
    sign: "comet",
    verb: true,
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
    verb: true,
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
    sign: "reticle",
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
    sign: "coin",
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
    sign: "drop",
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
    sign: "well",
  },
  {
    apply: (m) => {
      m.dmg += 1.2;
      m.maxHearts -= 1;
    },
    desc: "+120% damage, -1 max heart",
    id: "glassmoon",
    name: "Glass Moon",
    price: 58,
    rarity: "legendary",
    sign: "shatter",
    toll: true,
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
    sign: "axe",
  },
  {
    apply: (m) => {
      m.dmg += 0.8;
      m.lifesteal += 0.25;
      m.maxHearts -= 1;
    },
    desc: "+80% damage, 25% lifesteal, -1 heart",
    id: "berserker",
    name: "Berserker's Heart",
    price: 66,
    rarity: "legendary",
    sign: "horns",
    toll: true,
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
    sign: "wing",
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
    sign: "crown",
    verb: true,
  },
  {
    apply: (m) => {
      m.quake += 2;
    },
    desc: "stomps shake the ground around you",
    id: "quake",
    name: "Quake Heel",
    price: 26,
    rarity: "common",
    sign: "wave",
    verb: true,
  },
  {
    apply: (m) => {
      m.mirror += 3;
    },
    desc: "your swings send arrows back",
    id: "mirror",
    name: "Mirror Moon",
    price: 24,
    rarity: "common",
    sign: "mirror",
    verb: true,
  },
  {
    apply: (m) => {
      m.phantom += 2;
    },
    desc: "your dash cuts everything it passes",
    id: "phantom",
    name: "Phantom Step",
    price: 44,
    rarity: "rare",
    sign: "dash",
    verb: true,
  },
  {
    apply: (m) => {
      m.crescent += 2;
    },
    desc: "your last swing throws a wave of light",
    id: "crescent",
    name: "Crescent Edge",
    price: 46,
    rarity: "rare",
    sign: "crescent",
    verb: true,
  },
  {
    apply: (m) => {
      m.feather += 1;
    },
    desc: "jump a third time in the air",
    id: "feather",
    name: "Crow Feather",
    price: 38,
    rarity: "rare",
    sign: "feather",
    verb: true,
  },
  {
    apply: (m) => {
      m.moons += 2;
    },
    desc: "two blades of moonlight circle you",
    id: "moons",
    name: "Twin Moons",
    price: 48,
    rarity: "rare",
    sign: "moons",
    verb: true,
  },
  {
    apply: (m) => {
      m.moons += 3;
    },
    desc: "three more moons circle you",
    id: "orbit",
    name: "Full Orbit",
    price: 66,
    rarity: "legendary",
    sign: "ring",
    verb: true,
  },
  {
    apply: (m) => {
      m.thunder += 4;
    },
    desc: "your dive calls down four bolts",
    id: "thunderfall",
    name: "Thunderfall",
    price: 62,
    rarity: "legendary",
    sign: "rain",
    verb: true,
  },
  {
    apply: (m) => {
      m.nova += 4;
    },
    desc: "every 10th kill of a combo bursts",
    id: "tenfold",
    name: "Tenfold Star",
    price: 60,
    rarity: "legendary",
    sign: "star",
    verb: true,
  },
  {
    apply: (m) => {
      m.ember += 1;
    },
    desc: "once a night, a killing blow leaves you 1 heart and burns the dark",
    id: "ember",
    name: "Last Ember",
    price: 64,
    rarity: "legendary",
    sign: "ember",
    verb: true,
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

/** A calm's stock: always one relic that changes how you fight, while any is left. */
export const pickOffers = (n: number, exclude: Set<string>) => {
  const out = pickRelics(n, exclude);

  if (out.length === 0 || out.some((r) => r.verb)) {
    return out;
  }

  const plain = RELICS.flatMap((r) => (r.verb ? [] : [r.id]));
  const [verb] = pickRelics(1, new Set([...exclude, ...plain]));

  return verb ? [...out.slice(0, -1), verb] : out;
};
