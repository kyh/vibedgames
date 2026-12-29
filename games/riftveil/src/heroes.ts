const spell = (
  kind: string,
  name: string,
  radius: number,
  cooldown: number,
  color: number,
  description: string,
) => ({ kind, name, radius, cooldown, color, description });

const founders = [
  {
    name: "Cael",
    title: "Rift duelist",
    color: "#7df4ff",
    spells: [
      spell("flare", "Flare", 0.89, 0.62, 0x72_ea_ff, "Rapid arcane bolt"),
      spell("dash", "Dash", 0, 3.4, 0xff_dc_96, "Evade in any direction"),
      spell("nova", "Nova", 5, 5, 0x60_cb_ff, "Repel foes and reflect bolts"),
      spell("storm", "Storm", 3.25, 6, 0xcb_93_ff, "Strike the marked ground"),
      spell("mend", "Mend", 0, 10, 0x64_ff_b2, "Restore 22 health"),
    ],
  },
  {
    name: "Varr",
    title: "Ember knight",
    color: "#ff9c68",
    spells: [
      spell("salvo", "Salvo", 0.89, 1.1, 0xff_86_45, "Fire three bolts in a fan"),
      spell("rush", "Rush", 0, 4.2, 0xff_c4_6b, "Surge across a long gap"),
      spell("blast", "Blast", 4, 5, 0xff_72_49, "Blast nearby foes away"),
      spell("meteor", "Meteor", 4.3, 7.5, 0xff_b5_50, "Drop a heavy, delayed meteor"),
      spell("recoil", "Recoil", 0, 4.5, 0xff_d9_83, "Leap away from your aim"),
    ],
  },
  {
    name: "Iria",
    title: "Winter oracle",
    color: "#acc8ff",
    spells: [
      spell("shard", "Shard", 0.89, 0.9, 0x90_e7_ff, "Fast, high-impact ice bolt"),
      spell("blink", "Blink", 0, 4, 0x9d_bd_ff, "Teleport up to 5 m through cover"),
      spell("vortex", "Vortex", 4, 6, 0xa3_9b_ff, "Pull foes into a frozen circle"),
      spell("frost", "Frost", 6, 5.5, 0x70_f2_ff, "Repel foes and erase bolts"),
      spell("ward", "Ward", 0, 7, 0xb3_ec_ff, "Block damage for 0.8 seconds"),
    ],
  },
] as const;

const [cael, varr, iria] = founders;

export const heroes = [
  ...founders,
  {
    name: "Sola",
    title: "Sun breaker",
    color: "#ffcb54",
    spells: [
      spell("spark", "Sunburst", 0.89, 0.45, 0xff_c8_34, "Rapid, light solar shots"),
      spell("glide", "Glide", 0, 2.6, 0x9d_bd_ff, "Short, frequent dodges"),
      varr.spells[2],
      cael.spells[4],
      varr.spells[3],
    ],
  },
  {
    name: "Ren",
    title: "Gale monk",
    color: "#75f5bf",
    spells: [
      spell("gale", "Gale", 0.89, 1.06, 0x70_ff_b6, "Heavy knockback wind palm"),
      varr.spells[1],
      iria.spells[2],
      cael.spells[2],
      varr.spells[4],
    ],
  },
  {
    name: "Nyx",
    title: "Dusk reaper",
    color: "#e994ff",
    spells: [
      spell("lance", "Eclipse", 0.89, 1.18, 0xdf_72_ff, "Fast high-damage lance"),
      iria.spells[1],
      cael.spells[3],
      iria.spells[4],
      iria.spells[3],
    ],
  },
] as const;

const pairs = heroes.length * 3;
export const kitCount = pairs * 2;

export const heroIndex = (kit: number) => Math.floor((kit % pairs) / 3);

export const heroFor = (kit: number) => heroes[heroIndex(kit)] ?? heroes[0];

export const kitForSpells = (hero: number, q: number, e: number) => {
  const omitted = 3 - q - e;

  return hero * 3 + omitted + (q > e ? pairs : 0);
};

const kits = Array.from({ length: kitCount }, (_, kit) => {
  const [a, b, c, d, e] = heroFor(kit).spells;
  const omitted = kit % 3;

  const first = omitted === 0 ? d : c;
  const second = omitted === 2 ? d : e;

  return kit < pairs ? ([a, b, first, second] as const) : ([a, b, second, first] as const);
});

export const spellsFor = (kit: number) =>
  kits[kit] ??
  ([heroes[0].spells[0], heroes[0].spells[1], heroes[0].spells[2], heroes[0].spells[3]] as const);
