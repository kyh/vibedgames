export const markDuration = (kind: string) => {
  if (kind === "meteor") {
    return 1.2;
  }

  return kind === "vortex" ? 0.65 : 0.84;
};

const spell = <Kind extends string>(
  kind: Kind,
  name: string,
  radius: number,
  cooldown: number,
  color: number,
  description: string,
) => ({ kind, name, radius, cooldown, color, description });

const nova = spell("nova", "Nova", 5, 5, 0x60_cb_ff, "Repel foes and reflect bolts");
const storm = spell("storm", "Storm", 3.25, 6, 0xcb_93_ff, "Shock slows attack recharge for 2s");
const mend = spell("mend", "Mend", 0, 10, 0x64_ff_b2, "Restore 22 health");
const blast = spell("blast", "Blast", 4, 5, 0xff_72_49, "Repel and burn foes for 2.5s");
const meteor = spell("meteor", "Meteor", 4.3, 7.5, 0xff_b5_50, "Delayed strike burns for 2.5s");
const recoil = spell("recoil", "Recoil", 0, 4.5, 0xff_d9_83, "Leap away from your aim");
const vortex = spell("vortex", "Vortex", 4, 6, 0xa3_9b_ff, "Pull foes in and slow for 1.2s");
const frost = spell("frost", "Frost", 6, 5.5, 0x70_f2_ff, "Repel, slow for 2s and erase bolts");
const ward = spell("ward", "Ward", 0, 7, 0xb3_ec_ff, "Cleanse and shield for 0.8s");
const rush = spell("rush", "Rush", 0, 4.2, 0xff_c4_6b, "Surge across a long gap");
const blink = spell("blink", "Blink", 0, 4, 0x9d_bd_ff, "Teleport up to 5 m through cover");

export const isGroundSpell = (kind: string) =>
  kind === storm.kind || kind === meteor.kind || kind === vortex.kind;

/** Room snapshots encode a ground spell by its pull flag and strike delay. */
export const markedSpell = ({ pull, duration }: { pull: boolean; duration: number }) => {
  if (pull) {
    return vortex;
  }

  return duration > 1 ? meteor : storm;
};

export const heroes = [
  {
    name: "Cael",
    title: "Rift duelist",
    color: "#7df4ff",
    spells: [
      spell("flare", "Flare", 0.89, 0.62, 0x72_ea_ff, "Rapid arcane bolt"),
      spell("dash", "Dash", 0, 3.4, 0xff_dc_96, "Evade in any direction"),
      nova,
      storm,
      mend,
      frost,
      vortex,
      ward,
    ],
  },
  {
    name: "Varr",
    title: "Ember knight",
    color: "#ff9c68",
    spells: [
      spell("salvo", "Salvo", 0.89, 1.1, 0xff_86_45, "Three bolts burn foes for 1.5s"),
      rush,
      blast,
      meteor,
      recoil,
      nova,
      vortex,
      ward,
    ],
  },
  {
    name: "Iria",
    title: "Winter oracle",
    color: "#acc8ff",
    spells: [
      spell("shard", "Shard", 0.89, 0.9, 0x90_e7_ff, "Ice bolt slows 30% for 1.2s"),
      blink,
      vortex,
      frost,
      ward,
      blast,
      meteor,
      mend,
    ],
  },
  {
    name: "Sola",
    title: "Sun breaker",
    color: "#ffcb54",
    spells: [
      spell("spark", "Sunburst", 0.89, 0.45, 0xff_c8_34, "Rapid shots burn for 1.5s"),
      spell("glide", "Glide", 0, 2.6, 0x9d_bd_ff, "Short, frequent dodges"),
      blast,
      mend,
      meteor,
      nova,
      storm,
      recoil,
    ],
  },
  {
    name: "Ren",
    title: "Gale monk",
    color: "#75f5bf",
    spells: [
      spell("gale", "Gale", 0.89, 1.06, 0x70_ff_b6, "Heavy knockback wind palm"),
      rush,
      vortex,
      nova,
      recoil,
      frost,
      storm,
      mend,
    ],
  },
  {
    name: "Nyx",
    title: "Dusk reaper",
    color: "#e994ff",
    spells: [
      spell("lance", "Eclipse", 0.89, 1.18, 0xdf_72_ff, "Fast high-damage lance"),
      blink,
      storm,
      ward,
      frost,
      blast,
      meteor,
      recoil,
    ],
  },
] as const;

const choices = [0, 1, 2, 3, 4, 5] as const;

const orders = choices.flatMap((q) =>
  choices
    .filter((e) => e !== q)
    .flatMap((e) => choices.flatMap((r) => (r === q || r === e ? [] : [{ q, e, r }]))),
);

const pairs = heroes.length * 3;

const kits = heroes
  .flatMap(({ spells: [primary, dodge, ...pool] }, hero) =>
    orders.map(({ q, e, r }) => ({
      hero,
      q,
      e,
      r,
      spells: [primary, dodge, pool[q], pool[e], pool[r]] as const,
      legacyId: Math.max(q, e, r) < 3 ? hero * 3 + r + (q > e ? pairs : 0) : pairs * 2,
    })),
  )
  .toSorted((a, b) => a.legacyId - b.legacyId);

export const kitCount = kits.length;

export const heroIndex = (kit: number) => kits[kit]?.hero ?? 0;
export const heroFor = (kit: number) => heroes[heroIndex(kit)] ?? heroes[0];

export const spellSlots = (kit: number) => {
  const order = kits[kit];

  return order ? [order.q, order.e, order.r] : [0, 1, 2];
};

export const kitForSpells = (hero: number, q: number, e: number, r: number) => {
  const kit = kits.findIndex((k) => k.hero === hero && k.q === q && k.e === e && k.r === r);

  if (kit === -1) {
    throw new RangeError("Choose three distinct spells from the fighter's spellbook");
  }

  return kit;
};

const [primary, dodge, first, second, third] = heroes[0].spells;

export const spellsFor = (kit: number) =>
  kits[kit]?.spells ?? ([primary, dodge, first, second, third] as const);
