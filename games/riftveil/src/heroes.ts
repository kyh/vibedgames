const spell = (
  kind: string,
  name: string,
  radius: number,
  cooldown: number,
  color: number,
  description: string,
) => ({ kind, name, radius, cooldown, color, description });

export const heroes = [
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
      spell("glide", "Glide", 0, 2.6, 0x9d_bd_ff, "Short, frequent dodges"),
      spell("vortex", "Vortex", 4, 6, 0xa3_9b_ff, "Pull foes into a frozen circle"),
      spell("frost", "Frost", 6, 5.5, 0x70_f2_ff, "Repel foes and erase bolts"),
      spell("ward", "Ward", 0, 7, 0xb3_ec_ff, "Block damage for 0.8 seconds"),
    ],
  },
] as const;

export const heroFor = (kit: number) => heroes[Math.floor(kit / 3)] ?? heroes[0];

const kits = Array.from({ length: 9 }, (_, kit) => {
  const [a, b, c, d, e] = heroFor(kit).spells;
  const omitted = kit % 3;

  return [a, b, omitted === 0 ? d : c, omitted === 2 ? d : e] as const;
});

export const spellsFor = (kit: number) =>
  kits[kit] ??
  ([heroes[0].spells[0], heroes[0].spells[1], heroes[0].spells[2], heroes[0].spells[3]] as const);
