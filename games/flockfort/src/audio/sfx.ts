import { createMuteSetting } from "@repo/embed";

import { ABILITIES } from "../shared/breeds.ts";
import type { Ability } from "../shared/breeds.ts";

const savedSound = createMuteSetting("flockfort");

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let music: GainNode | null = null;
let noise: AudioBuffer | null = null;
let paused = false;
let beatAt = 0;
let beat = 0;
let tense = 0;
const recent = new Map<string, number>();

let muted = savedSound.get();

export const isMuted = () => muted;

const applyLevel = () => {
  if (master && ctx) {
    master.gain.setTargetAtTime(muted || paused ? 0 : 0.8, ctx.currentTime, 0.03);
  }
};

export const setAudioPaused = (value: boolean) => {
  paused = value;
  applyLevel();
};

/** Starts the context on the first gesture (browsers need one). */
export const unlockAudio = () => {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(comp).connect(ctx.destination);
    music = ctx.createGain();
    music.gain.value = 0.32;
    music.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);

    for (let i = 0; i < data.length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    applyLevel();
  }

  if (ctx.state === "suspended") {
    void ctx.resume();
  }
};

export const setMuted = (value: boolean) => {
  muted = value;
  savedSound.set(value);

  if (!value) {
    unlockAudio();
  }

  applyLevel();
};

/** Where a sound sits for the listener: 0 to 1 loud, -1 to 1 across. */
export interface Place {
  near: number;
  pan: number;
}

const HERE: Place = { near: 1, pan: 0 };

const bus = (key: string, gap: number, place: Place, volume: number) => {
  if (!ctx || !master || place.near <= 0.02 || ctx.currentTime - (recent.get(key) ?? -1) < gap) {
    return null;
  }

  recent.set(key, ctx.currentTime);
  const gain = ctx.createGain();
  gain.gain.value = volume * place.near;
  const pan = ctx.createStereoPanner();
  pan.pan.value = Math.max(-1, Math.min(1, place.pan));
  gain.connect(pan).connect(master);

  return gain;
};

const tone = (
  dest: AudioNode | null,
  type: OscillatorType,
  freq: readonly [number, number],
  time: readonly [number, number],
  vol: number,
) => {
  if (!ctx || !dest) {
    return;
  }

  const start = ctx.currentTime + time[0];
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq[0], start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq[1]), start + time[1]);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(vol, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + time[1]);
  osc.connect(gain).connect(dest);
  osc.start(start);
  osc.stop(start + time[1] + 0.02);
};

const hiss = (
  dest: AudioNode | null,
  freq: number,
  time: readonly [number, number],
  vol: number,
) => {
  if (!ctx || !dest || !noise) {
    return;
  }

  const start = ctx.currentTime + time[0];
  const source = ctx.createBufferSource();
  source.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + time[1]);
  source.connect(filter).connect(gain).connect(dest);
  source.start(start, Math.random() * 0.5);
  source.stop(start + time[1]);
};

export const playClick = () => {
  const b = bus("click", 0.04, HERE, 0.4);
  tone(b, "triangle", [520, 760], [0, 0.07], 0.5);
};

export const playNo = () => {
  const b = bus("no", 0.2, HERE, 0.35);
  tone(b, "square", [190, 150], [0, 0.12], 0.3);
};

export const playBuild = (place: Place) => {
  const b = bus("build", 0.05, place, 0.7);
  const lift = 1 + Math.random() * 0.12;
  tone(b, "sine", [190 * lift, 90], [0, 0.11], 0.9);
  tone(b, "triangle", [620 * lift, 400], [0.02, 0.06], 0.3);
  hiss(b, 1400, [0, 0.06], 0.3);
};

export const playHit = (place: Place) => {
  const b = bus("hit", 0.06, place, 0.6);
  tone(b, "triangle", [230 + Math.random() * 40, 110], [0, 0.09], 0.7);
  hiss(b, 900, [0, 0.08], 0.5);
};

export const playSmash = (place: Place) => {
  const b = bus("smash", 0.06, place, 0.8);
  tone(b, "sine", [160, 45], [0, 0.25], 1);

  for (let i = 0; i < 4; i += 1) {
    hiss(b, 600 + Math.random() * 1600, [i * 0.045, 0.12], 0.45);
  }
};

export const playSwing = (place: Place) => {
  const b = bus("swing", 0.08, place, 0.45);
  hiss(b, 2200, [0, 0.12], 0.4);
  tone(b, "sawtooth", [170, 90], [0.02, 0.12], 0.25);
};

export const playMiss = (place: Place) => {
  const b = bus("miss", 0.1, place, 0.5);
  tone(b, "sine", [420, 900], [0, 0.16], 0.4);
};

export const playLeap = (place: Place) => {
  const b = bus("leap", 0.1, place, 0.55);
  tone(b, "sine", [260, 820], [0, 0.22], 0.6);
};

export const playCatch = (place: Place) => {
  const b = bus("catch", 0.1, place, 0.9);
  tone(b, "sawtooth", [520, 330], [0, 0.18], 0.28);
  tone(b, "sawtooth", [430, 240], [0.18, 0.32], 0.28);
  tone(b, "sine", [150, 50], [0, 0.3], 0.9);
};

export const playRescue = (place: Place) => {
  const b = bus("rescue", 0.1, place, 0.8);

  for (const [i, f] of [523, 659, 784, 1047].entries()) {
    tone(b, "triangle", [f, f], [i * 0.075, 0.28], 0.45);
  }
};

export const playBrace = (place: Place) => {
  const b = bus("brace", 0.2, place, 0.7);
  tone(b, "triangle", [330, 495], [0, 0.4], 0.5);
  tone(b, "sine", [165, 247], [0, 0.5], 0.6);
};

export const playHowl = (place: Place) => {
  const b = bus("howl", 0.5, { ...place, near: Math.max(0.45, place.near) }, 0.7);
  tone(b, "triangle", [220, 520], [0, 0.45], 0.55);
  tone(b, "triangle", [520, 380], [0.42, 0.9], 0.5);
};

export const playBoulder = (place: Place) => {
  const b = bus("boulder", 0.2, place, 1);
  tone(b, "sine", [110, 28], [0, 0.6], 1);
  hiss(b, 300, [0, 0.5], 0.9);
};

const strike = (place: Place) => {
  const b = bus("strike", 0.15, place, 1);
  tone(b, "sine", [150, 32], [0.24, 0.42], 1);
  hiss(b, 420, [0.24, 0.34], 0.8);
  hiss(b, 1800, [0.26, 0.12], 0.35);
  tone(b, "triangle", [160, 330], [0, 0.22], 0.25);
};

const POWERS: Record<Ability, (place: Place) => void> = {
  bola: (place) => {
    const b = bus("bola", 0.1, place, 0.6);

    for (const i of [0, 1, 2]) {
      hiss(b, 1500 + i * 500, [i * 0.09, 0.1], 0.45);
    }

    tone(b, "triangle", [300, 160], [0.3, 0.16], 0.6);
  },
  charge: (place) => {
    const b = bus("charge", 0.1, place, 0.85);
    tone(b, "sawtooth", [90, 210], [0, 0.4], 0.35);

    for (const i of [0, 1, 2, 3, 4]) {
      tone(b, "sine", [140, 60], [i * 0.075, 0.08], 0.7);
    }
  },
  cloak: (place) => {
    const b = bus("cloak", 0.1, place, 0.55);
    hiss(b, 3200, [0, 0.45], 0.35);
    tone(b, "sine", [760, 190], [0, 0.45], 0.4);
  },
  fetch: (place) => {
    const b = bus("fetch", 0.1, place, 0.6);
    tone(b, "sine", [900, 1500], [0, 0.12], 0.5);
    tone(b, "sine", [1500, 1100], [0.13, 0.16], 0.5);
  },
  howl: (place) => {
    playHowl(place);
  },
  hunt: (place) => {
    playHowl(place);
    const b = bus("hunt", 0.5, { ...place, near: Math.max(0.5, place.near) }, 0.7);
    tone(b, "triangle", [330, 700], [0.3, 0.5], 0.4);
    tone(b, "triangle", [440, 880], [0.6, 0.6], 0.35);
  },
  nightfall: (place) => {
    const b = bus("nightfall", 0.5, { ...place, near: 1 }, 0.8);

    for (const [i, f] of [440, 349, 294, 220].entries()) {
      tone(b, "sine", [f, f * 0.98], [i * 0.16, 1.1], 0.35);
    }
  },
  pup: (place) => {
    const b = bus("pup", 0.1, place, 0.6);
    tone(b, "square", [520, 760], [0, 0.07], 0.22);
    tone(b, "square", [560, 820], [0.12, 0.08], 0.22);
  },
  quake: (place) => {
    strike(place);
    const b = bus("quake", 0.5, { ...place, near: Math.max(0.5, place.near) }, 0.9);
    tone(b, "sine", [58, 34], [0.2, 1.5], 0.9);
    hiss(b, 180, [0.2, 1.4], 0.7);
  },
  rally: (place) => {
    const b = bus("rally", 0.1, place, 0.8);

    for (const [i, f] of [150, 150, 200].entries()) {
      tone(b, "sine", [f, f * 0.6], [i * 0.13, 0.16], 0.9);
    }

    tone(b, "sawtooth", [220, 330], [0.1, 0.4], 0.2);
  },
  scent: (place) => {
    const b = bus("scent", 0.1, place, 0.55);
    hiss(b, 900, [0, 0.13], 0.6);
    hiss(b, 1100, [0.18, 0.13], 0.6);
    tone(b, "sine", [380, 620], [0.32, 0.3], 0.35);
  },
  slam: strike,
};

/** A wolf's ability going off. */
export const playPower = (kind: string, place: Place) => {
  const ability = ABILITIES.find((a) => a === kind);

  if (ability) {
    POWERS[ability](place);
  }
};

const WORKS = new Map<string, (place: Place) => void>([
  [
    "bell",
    (place) => {
      const b = bus("tower", 0.3, place, 0.75);

      for (const f of [330, 662, 990]) {
        tone(b, "sine", [f, f], [0, 1.1], 0.35);
      }
    },
  ],
  [
    "bellows",
    (place) => {
      const b = bus("bellows", 0.1, place, 0.7);
      hiss(b, 700, [0, 0.4], 0.8);
      tone(b, "sine", [240, 90], [0, 0.35], 0.4);
    },
  ],
  [
    "coil",
    (place) => {
      const b = bus("coil", 0.1, place, 0.7);
      tone(b, "sawtooth", [1600, 160], [0, 0.18], 0.35);
      hiss(b, 4200, [0, 0.16], 0.7);
    },
  ],
  [
    "decoy",
    (place) => {
      const b = bus("decoy", 0.1, place, 0.75);
      tone(b, "square", [620, 240], [0, 0.16], 0.25);
      hiss(b, 2400, [0.02, 0.3], 0.6);
    },
  ],
  [
    "hive",
    (place) => {
      const b = bus("honey", 0.1, place, 0.5);
      tone(b, "sine", [500, 180], [0, 0.18], 0.5);
    },
  ],
  [
    "spikes",
    (place) => {
      const b = bus("spikes", 0.1, place, 0.65);
      tone(b, "triangle", [900, 420], [0, 0.09], 0.5);
      tone(b, "sawtooth", [420, 620], [0.05, 0.14], 0.2);
    },
  ],
]);

/** A building doing its job. */
export const playWork = (kind: string, place: Place) => {
  WORKS.get(kind)?.(place);
};

/** A wolf's ability gaining a rank. */
export const playLevel = () => {
  const b = bus("level", 0.1, HERE, 0.55);

  for (const [i, f] of [587, 784, 988].entries()) {
    tone(b, "triangle", [f, f], [i * 0.06, 0.22], 0.4);
  }
};

/** Another layer, or something set on a wall. */
export const playStack = (place: Place) => {
  const b = bus("stack", 0.05, place, 0.7);
  tone(b, "sine", [230, 110], [0.05, 0.1], 0.9);
  tone(b, "triangle", [660, 990], [0.09, 0.14], 0.35);
  hiss(b, 1400, [0.05, 0.06], 0.3);
};

export const playBuy = () => {
  const b = bus("buy", 0.05, HERE, 0.5);
  tone(b, "triangle", [880, 880], [0, 0.09], 0.4);
  tone(b, "triangle", [1320, 1320], [0.07, 0.16], 0.4);
};

export const playBell = () => {
  const b = bus("bell", 0.5, HERE, 0.7);

  for (const f of [392, 784, 1176]) {
    tone(b, "sine", [f, f], [0, 1.4], 0.35);
  }
};

/** The hedge of light springs up round the pen. */
export const playShut = () => {
  const b = bus("shut", 0.5, HERE, 0.6);

  for (const [i, f] of [294, 440, 587, 880].entries()) {
    tone(b, "triangle", [f, f * 1.01], [i * 0.06, 0.5], 0.35);
  }

  hiss(b, 2400, [0, 0.35], 0.25);
};

/** The whole pack howls for the last half minute. */
export const playFeat = (place: Place) => {
  const b = bus("feat", 0.3, place, 0.75);

  for (const [i, f] of [784, 1175, 1568].entries()) {
    tone(b, "triangle", [f, f * 1.01], [0.04 + i * 0.055, 0.32], 0.4);
    tone(b, "sine", [f * 2, f * 2], [0.04 + i * 0.055, 0.2], 0.12);
  }
};

export const playRewind = () => {
  const b = bus("rewind", 1, HERE, 0.7);
  tone(b, "triangle", [880, 196], [0, 0.34], 0.35);
  tone(b, "sine", [196, 392], [0.3, 0.3], 0.45);
  tone(b, "triangle", [392, 587], [0.42, 0.5], 0.4);
};

export const playRage = () => {
  const b = bus("rage", 1, HERE, 0.8);

  for (const [i, f] of [180, 220, 262].entries()) {
    tone(b, "triangle", [f, f * 2.3], [i * 0.16, 0.5], 0.4);
    tone(b, "triangle", [f * 2.3, f * 1.7], [i * 0.16 + 0.46, 0.9], 0.36);
  }
};

export const playEnd = (won: boolean) => {
  const b = bus("end", 1, HERE, 0.8);
  const notes = won ? [523, 659, 784, 1047, 1319] : [440, 392, 330, 262];

  for (const [i, f] of notes.entries()) {
    tone(b, "triangle", [f, f], [i * 0.14, 0.45], 0.5);
    tone(b, "sine", [f / 2, f / 2], [i * 0.14, 0.45], 0.4);
  }
};

const CHORDS = [
  [0, 4, 7, 11],
  [9, 12, 16, 19],
  [5, 9, 12, 16],
  [7, 11, 14, 17],
] as const;

const LINE = [0, 2, 1, 3, 2, 1, 3, 2, 0, 1, 2, 3, 1, 2, 0, 2] as const;

const pitch = (step: number) => 196 * 2 ** (step / 12);

/** The pasture tune, one eighth-note at a time; it thickens and quickens with danger (0 to 1). */
export const tickMusic = (danger: number) => {
  if (!ctx || !music || muted || paused || document.hidden) {
    beatAt = 0;

    return;
  }

  tense += (danger - tense) * 0.02;
  const now = ctx.currentTime;

  if (beatAt < now - 0.5) {
    beatAt = now + 0.05;
  }

  while (beatAt < now + 0.15) {
    const wait = beatAt - now;
    const chord = CHORDS[Math.floor(beat / 16) % CHORDS.length] ?? CHORDS[0];
    const note = chord[LINE[beat % 16] ?? 0] ?? 0;

    if (beat % 2 === 0 || tense > 0.4) {
      const f = pitch(note + 12);
      tone(music, "triangle", [f, f], [wait, 0.24], 0.24);
    }

    if (beat % 8 === 0 || (tense > 0.5 && beat % 4 === 0)) {
      const f = pitch(chord[0] - 12);
      tone(music, "sine", [f, f], [wait, 0.5], 0.6);
    }

    if (beat % 4 === 2) {
      hiss(music, 5200, [wait, 0.04], 0.12 + tense * 0.14);
    }

    beat += 1;
    beatAt += 0.235 - tense * 0.06;
  }
};
