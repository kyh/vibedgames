export interface Tone {
  kind: "tone";
  freq: number;
  dur: number;
  type: OscillatorType;
  gain: number;
  slideTo?: number;
  /** Seconds after the phrase begins. */
  at?: number;
  attack?: number;
  /** Everything above this is rolled off, in Hz. */
  cut?: number;
}

export interface Noise {
  kind: "noise";
  dur: number;
  gain: number;
  filt: number;
  sweepTo?: number;
  at?: number;
  pass?: BiquadFilterType;
}

export type Note = Tone | Noise;

export const tone = (
  freq: number,
  dur: number,
  type: OscillatorType,
  gain: number,
  more: Partial<Pick<Tone, "slideTo" | "at" | "attack" | "cut">> = {},
) => ({ dur, freq, gain, kind: "tone", type, ...more }) satisfies Tone;

export const noise = (
  dur: number,
  gain: number,
  filt: number,
  more: Partial<Pick<Noise, "sweepTo" | "at" | "pass">> = {},
) => ({ dur, filt, gain, kind: "noise", ...more }) satisfies Noise;

const PENTATONIC = [0, 3, 5, 7, 10];

/** The `i`th step up A minor pentatonic from a root, so every reward stays in the music's key. */
export const inKey = (root: number, i: number) => {
  const octave = Math.floor(i / PENTATONIC.length);
  const semis = (PENTATONIC[i % PENTATONIC.length] ?? 0) + octave * 12;

  return root * 2 ** (semis / 12);
};
