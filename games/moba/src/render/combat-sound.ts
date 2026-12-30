import { air, tone } from "./ability-sound.ts";
import type { AbilityNote } from "./ability-sound.ts";

type Weapon = "blade" | "blunt" | "bow" | "fire" | "claw";

const WEAPONS = new Map<string, Weapon>([
  ["ironvow", "blade"],
  ["duskblade", "blade"],
  ["stormcaller", "bow"],
  ["emberhex", "fire"],
  ["boomtinker", "blunt"],
  ["brewkeeper", "blunt"],
]);

const SWINGS = {
  blade: [air(0.1, 0.075, 1500)],
  blunt: [air(0.13, 0.085, 620)],
  bow: [tone(420, 0.06, "triangle", 0.05, 170), air(0.05, 0.04, 2600)],
  claw: [air(0.08, 0.04, 1200)],
  fire: [air(0.14, 0.07, 900), tone(210, 0.1, "sine", 0.04, 330)],
} satisfies Record<Weapon, readonly AbilityNote[]>;

const IMPACTS = {
  blade: [
    air(0.045, 0.06, 2900, 0, "highpass"),
    tone(620, 0.05, "triangle", 0.05, 260),
    tone(190, 0.1, "sine", 0.15, 68),
  ],
  blunt: [
    air(0.07, 0.15, 900, 0, "lowpass"),
    tone(310, 0.06, "triangle", 0.09, 130),
    tone(140, 0.14, "sine", 0.18, 48),
  ],
  bow: [air(0.035, 0.1, 1900), tone(260, 0.07, "triangle", 0.09, 105)],
  claw: [air(0.05, 0.07, 1300, 0, "lowpass"), tone(150, 0.06, "sine", 0.06, 80)],
  fire: [air(0.13, 0.1, 1000, 0, "lowpass"), tone(165, 0.12, "sine", 0.11, 62)],
} satisfies Record<Weapon, readonly AbilityNote[]>;

const FELL = [
  air(0.07, 0.1, 1100, 0, "lowpass"),
  tone(420, 0.13, "triangle", 0.11, 120, 0.01),
  tone(96, 0.16, "sine", 0.13, 44),
];

const weaponOf = (hero: string | undefined) => WEAPONS.get(hero ?? "") ?? "claw";

/** The same phrase a little higher or lower, so a held attack never repeats exactly. */
export const vary: (notes: readonly AbilityNote[], roll: number) => AbilityNote[] = (
  notes,
  roll,
) => {
  const shift = 0.91 + 0.18 * roll;

  return notes.map((note) =>
    note.kind === "tone"
      ? {
          ...note,
          freq: note.freq * shift,
          slideTo: note.slideTo === undefined ? undefined : note.slideTo * shift,
        }
      : { ...note, frequency: note.frequency * shift },
  );
};

export const swingNotes = (hero: string | undefined) => SWINGS[weaponOf(hero)];

export const impactNotes = (hero: string | undefined) => IMPACTS[weaponOf(hero)];

export const fellNotes = () => FELL;
