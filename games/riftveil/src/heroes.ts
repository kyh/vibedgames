/**
 * A `point` spell strikes a circle where the player points, up to `range` metres away. A `lane` is a
 * strip from the caster, `range` long and twice `radius` wide. A `cone` is a wedge, `range` long and
 * `arc` radians to each side. `self` is a circle around the caster, or only the caster when `radius`
 * is 0.
 */
export type Area = "cone" | "lane" | "point" | "self";

export interface Spell {
  /** Names the ability everywhere: simulation, icon, pose and effect. No two abilities share one. */
  kind: string;
  name: string;
  color: number;
  cooldown: number;
  description: string;
  area: Area;
  /** Metres from the caster it can reach. */
  range: number;
  radius: number;
  arc: number;
  /** Seconds from the cast to the release, when the spell takes hold. */
  windup: number;
}

const spell = (
  kind: string,
  name: string,
  color: number,
  cooldown: number,
  description: string,
  form: Partial<Pick<Spell, "arc" | "radius" | "range" | "area" | "windup">> = {},
) => {
  const ability: Spell = {
    arc: 0,
    color,
    cooldown,
    description,
    kind,
    name,
    radius: 0,
    range: 0,
    area: "self",
    windup: 0,
    ...form,
  };

  return ability;
};

/** Every bolt flies this wide a path. */
export const boltRadius = 0.89;

interface Hero {
  name: string;
  title: string;
  color: string;
  spells: readonly Spell[];
}

/** Each fighter: the attack on left click, the dodge on Shift, then the spells on 1 to 4. */
export const heroes = [
  {
    name: "Cael",
    title: "Rift duelist",
    color: "#7df4ff",
    spells: [
      spell("flare", "Flare", 0x72_ea_ff, 0.62, "Rapid rift bolt"),
      spell("dash", "Riftstep", 0x8f_f3_ff, 3.4, "Evade in any direction"),
      spell("crescent", "Crescent", 0x5f_dc_ff, 4.5, "Sweep a great spectral blade", {
        arc: 1.05,
        range: 6.5,
        area: "cone",
        windup: 0.35,
      }),
      spell("bladefall", "Bladefall", 0x8a_d2_ff, 7.5, "Six swords rain on the mark", {
        radius: 3.3,
        range: 15,
        area: "point",
        windup: 0.3,
      }),
      spell("mirror", "Mirror Guard", 0xc9_f6_ff, 8, "Turn every bolt back for 1.1s", {
        windup: 0.1,
      }),
      spell("riftbreak", "Riftbreak", 0x45_b8_ff, 10, "Tear the floor open in a line", {
        radius: 1.25,
        range: 14,
        area: "lane",
        windup: 0.42,
      }),
    ],
  },
  {
    name: "Varr",
    title: "Ember knight",
    color: "#ff9c68",
    spells: [
      spell("salvo", "Salvo", 0xff_86_45, 1, "Three bolts burn foes for 1.5s"),
      spell("charge", "Cinder Rush", 0xff_9a_4a, 3.2, "Surge across a long gap"),
      spell("cinderwave", "Cinderwave", 0xff_6a_2a, 5.5, "Molten slabs burst up in a line", {
        radius: 1.35,
        range: 12,
        area: "lane",
        windup: 0.34,
      }),
      spell("meteor", "Meteor", 0xff_9a_38, 8.5, "Call down a burning rock", {
        radius: 4.3,
        range: 17,
        area: "point",
        windup: 0.34,
      }),
      spell("shell", "Magma Shell", 0xff_7a_32, 5.5, "Armor for 1.6s, then it bursts", {
        radius: 3.8,
        windup: 0.16,
      }),
      spell("quake", "Skybreaker", 0xff_54_22, 10, "Leap to the mark and break the ground", {
        radius: 4.6,
        range: 11,
        area: "point",
        windup: 0.2,
      }),
    ],
  },
  {
    name: "Iria",
    title: "Winter oracle",
    color: "#acc8ff",
    spells: [
      spell("shard", "Shard", 0x90_e7_ff, 0.9, "Ice bolt slows 30% for 1.2s"),
      spell("mist", "Snowdrift", 0xbf_e6_ff, 4, "Teleport up to 5 m through cover"),
      spell("glacier", "Glacier", 0x7a_d8_ff, 5.5, "Ice spikes race along the floor", {
        radius: 1.2,
        range: 13,
        area: "lane",
        windup: 0.28,
      }),
      spell("blizzard", "Blizzard", 0xa8_dc_ff, 10, "A storm that bites and slows for 3s", {
        radius: 4,
        range: 14,
        area: "point",
        windup: 0.34,
      }),
      spell("bloom", "Frost Bloom", 0x8c_f0_ff, 7, "Push foes back and erase their bolts", {
        radius: 5.2,
        windup: 0.35,
      }),
      spell("zero", "Absolute Zero", 0x5f_c4_ff, 12, "Freeze foes solid for 1s", {
        radius: 3.75,
        range: 13,
        area: "point",
        windup: 0.4,
      }),
    ],
  },
  {
    name: "Sola",
    title: "Sun breaker",
    color: "#ffcb54",
    spells: [
      spell("spark", "Sunburst", 0xff_c8_34, 0.45, "Rapid shots burn for 1.5s"),
      spell("glide", "Glide", 0xff_dc_7a, 2.6, "Short, frequent dodges"),
      spell("sunlance", "Sunlance", 0xff_d0_4a, 6, "A beam pierces everyone in its path", {
        radius: 0.9,
        range: 17,
        area: "lane",
        windup: 0.46,
      }),
      spell("corona", "Corona", 0xff_b0_30, 7, "Flare up, push foes back and burn them", {
        radius: 5.4,
        windup: 0.4,
      }),
      spell("daybreak", "Daybreak", 0xff_e9_9a, 12, "Warm ground heals you and burns foes", {
        radius: 3.2,
        range: 9,
        area: "point",
        windup: 0.3,
      }),
      spell("zenith", "Zenith", 0xff_dc_60, 11, "A pillar of sunlight strikes the mark", {
        radius: 4.1,
        range: 16,
        area: "point",
        windup: 0.4,
      }),
    ],
  },
  {
    name: "Ren",
    title: "Gale monk",
    color: "#75f5bf",
    spells: [
      spell("gale", "Gale", 0x70_ff_b6, 1.06, "Heavy knockback wind palm"),
      spell("gust", "Gust Step", 0x9c_ff_d2, 5.4, "Ride the wind in any direction"),
      spell("thunderclap", "Thunderclap", 0x8a_ff_e0, 5, "Blast foes back and shock them", {
        arc: 0.78,
        range: 6.5,
        area: "cone",
        windup: 0.4,
      }),
      spell("cyclone", "Cyclone", 0x6c_f0_b4, 9, "Send out a tornado that drags foes along", {
        radius: 2.2,
        range: 14,
        area: "lane",
        windup: 0.34,
      }),
      spell("jade", "Jade Wind", 0x58_ff_a8, 17, "Heal 11, shed effects and run faster", {
        windup: 0.16,
      }),
      spell("dragon", "Storm Dragon", 0x66_ff_d8, 12, "Become lightning and strike through foes", {
        radius: 1.5,
        range: 11,
        area: "lane",
        windup: 0.34,
      }),
    ],
  },
  {
    name: "Nyx",
    title: "Dusk reaper",
    color: "#e994ff",
    spells: [
      spell("lance", "Eclipse", 0xdf_72_ff, 1.1, "The swiftest and heaviest single bolt"),
      spell("shade", "Shadewalk", 0xb0_6a_ff, 6.4, "Teleport up to 5 m through cover"),
      spell("reap", "Reap", 0xd0_5a_ff, 7, "Scythe all around and drain life", {
        radius: 4.8,
        windup: 0.35,
      }),
      spell("ravens", "Dusk Ravens", 0xa8_6c_ff, 11, "Five ravens hunt foes at the mark", {
        radius: 4.2,
        range: 16,
        area: "point",
        windup: 0.3,
      }),
      spell("shroud", "Shroud", 0x8a_5c_ff, 12, "Untouchable for 1.3s. Attack or cast ends it", {
        windup: 0.1,
      }),
      spell(
        "singularity",
        "Singularity",
        0xb8_4c_ff,
        12,
        "A black hole drags foes in, then bursts",
        {
          radius: 4.6,
          range: 14,
          area: "point",
          windup: 0.4,
        },
      ),
    ],
  },
] as const satisfies readonly Hero[];

export const heroFor = (index: number) => heroes[index] ?? heroes[0];

export const spellsFor = (index: number) => heroFor(index).spells;

/** Slots 2 to 5 are the spells on keys 1 to 4. They wait for a click before they are cast. */
export const isSpellSlot = (slot: number) => slot >= 2;
