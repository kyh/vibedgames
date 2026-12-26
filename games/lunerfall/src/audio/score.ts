import { inKey, noise, tone } from "./notes.ts";
import type { Note } from "./notes.ts";

export type Mood = "title" | "calm" | "night" | "boss" | "dead";

export const BAR = 16;

/** Seconds a sixteenth lasts. */
export const PACE = {
  boss: 0.115,
  calm: 0.19,
  dead: 0.24,
  night: 0.135,
  title: 0.18,
} satisfies Record<Mood, number>;

interface Chord {
  root: number;
  third: number;
  fifth: number;
}

const CHORDS: readonly Chord[] = [
  { fifth: 82.4, root: 55, third: 65.4 },
  { fifth: 65.4, root: 43.65, third: 55 },
  { fifth: 55, root: 36.7, third: 43.65 },
  { fifth: 61.7, root: 41.2, third: 49 },
  { fifth: 49, root: 32.7, third: 41.2 },
  { fifth: 73.4, root: 49, third: 61.7 },
];

const FORM = [
  0, 1, 2, 3, 0, 1, 4, 5, 2, 3, 0, 5, 1, 4, 2, 3, 0, 5, 1, 3, 0, 5, 4, 1, 2, 0, 1, 5, 4, 5, 2, 3,
] as const;

const REST = -1;

const BELLS = [
  [0, REST, REST, 2, REST, REST, 4, REST, REST, REST, 3, REST, REST, REST, REST, REST],
  [REST, REST, 5, REST, REST, 4, REST, REST, 2, REST, REST, REST, REST, REST, REST, REST],
  [1, REST, REST, 3, REST, REST, REST, REST, 6, REST, REST, 4, REST, REST, REST, REST],
  [REST, REST, REST, REST, 7, REST, 5, REST, REST, REST, 2, REST, REST, REST, REST, REST],
  [4, REST, REST, 5, REST, REST, 7, REST, REST, REST, REST, REST, 5, REST, REST, REST],
  [REST, REST, REST, REST, 9, REST, REST, 7, REST, REST, 5, REST, REST, REST, 4, REST],
  [2, REST, REST, REST, REST, REST, 5, REST, REST, 4, REST, REST, REST, REST, REST, REST],
  [REST, REST, 3, REST, REST, REST, 1, REST, REST, REST, REST, REST, 0, REST, REST, REST],
] as const;

const BELL_ORDER = [0, 1, 2, 3, 0, 5, 6, 7, 4, 1, 5, 3, 4, 6, 2, 7] as const;

const RUNS = [
  [0, 2, 4, 5, 7, 5, 4, 2, 0, 3, 5, 7, 9, 7, 5, 3],
  [7, 5, 4, 5, 2, 4, 0, 2, 4, 5, 7, 9, 10, 9, 7, 5],
  [0, 4, 7, 4, 2, 5, 9, 5, 3, 7, 10, 7, 5, 4, 2, 0],
] as const;

const RUN_ORDER = [0, 0, 1, 0, 2, 2, 1, 2] as const;

const NIGHT_BASS: ReadonlySet<number> = new Set([0, 3, 6, 8, 11, 14]);
const CALM_BASS: ReadonlySet<number> = new Set([0, 10]);

const pad = (chord: Chord, mood: Mood, beat: number) => {
  const long = beat * BAR * 1.08;
  const bright = mood === "boss" ? 900 : 620;

  return [chord.root * 2, chord.third * 4, chord.fifth * 4].map((freq, i) =>
    tone(freq, long, i === 0 ? "triangle" : "sawtooth", i === 0 ? 0.16 : 0.05, {
      attack: long * 0.28,
      cut: bright,
    }),
  );
};

const bass = (chord: Chord, i: number, mood: Mood) => {
  if (mood === "boss") {
    return i % 2 === 0
      ? [tone(chord.root * (i % 4 === 2 ? 2 : 1), 0.19, "sawtooth", 0.36, { cut: 420 })]
      : [];
  }

  if (mood === "night") {
    return NIGHT_BASS.has(i) ? [tone(chord.root, 0.24, "sawtooth", 0.3, { cut: 340 })] : [];
  }

  return CALM_BASS.has(i) ? [tone(chord.root, 1.1, "triangle", 0.26)] : [];
};

const drums = (i: number, mood: Mood, heat: number) => {
  const out: Note[] = [];

  if (mood !== "night" && mood !== "boss") {
    return out;
  }

  const busy = mood === "boss" || heat > 0.3;

  if (i % 8 === 0 || (busy && i % 4 === 0) || (heat > 0.75 && i === 14)) {
    out.push(tone(132, 0.2, "sine", 0.62, { slideTo: 38 }));
  }

  if (heat > 0.5 && i % 8 === 4) {
    out.push(
      noise(0.16, 0.2, 1700, { pass: "bandpass", sweepTo: 900 }),
      tone(196, 0.09, "triangle", 0.14, { slideTo: 120 }),
    );
  }

  if (heat > 0.38 && (i % 4 === 2 || (heat > 0.7 && i % 2 === 1))) {
    out.push(noise(0.045, i % 4 === 2 ? 0.1 : 0.05, 7200, { pass: "highpass" }));
  }

  return out;
};

const lead = (chord: Chord, bar: number, i: number, mood: Mood, heat: number) => {
  if (mood === "calm" || mood === "title") {
    const step = BELLS[BELL_ORDER[bar % BELL_ORDER.length] ?? 0]?.[i] ?? REST;

    return step === REST
      ? []
      : [
          tone(inKey(440, step), 1.1, "sine", 0.13),
          tone(inKey(440, step) * 2.01, 0.5, "sine", 0.035),
        ];
  }

  if (mood === "night" || mood === "boss") {
    const on = mood === "boss" ? i % 2 === 0 : i % 2 === 0 && heat > 0.45;
    const run = RUNS[RUN_ORDER[Math.floor(bar / 4) % RUN_ORDER.length] ?? 0] ?? RUNS[0];
    const step = run[(i + bar * 3) % run.length] ?? 0;

    return on
      ? [tone(inKey(220, step), 0.13, "square", 0.045 + heat * 0.035, { cut: 1400 + heat * 1600 })]
      : [];
  }

  return i === 0 && bar % 2 === 0 ? [tone(chord.fifth * 8, 2.4, "sine", 0.1, { attack: 0.4 })] : [];
};

/** Every note that begins on one sixteenth: the same bars, thicker as the night heats up. */
export const scoreStep = (step: number, mood: Mood, heat: number) => {
  const i = step % BAR;
  const bar = Math.floor(step / BAR);
  const chord = CHORDS[FORM[bar % FORM.length] ?? 0];

  if (!chord) {
    return [] satisfies Note[];
  }

  return [
    ...(i === 0 ? pad(chord, mood, PACE[mood]) : []),
    ...bass(chord, i, mood),
    ...drums(i, mood, heat),
    ...lead(chord, bar, i, mood, heat),
  ] satisfies Note[];
};
