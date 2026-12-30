import { ScoreClock } from "./score.ts";
import { abilityFoley, abilityNotes } from "./ability-sound.ts";
import type { FoleyKey, SynthTone, SynthNoise } from "./ability-sound.ts";
import { fellNotes, impactNotes, swingNotes, vary } from "./combat-sound.ts";
import type { ScoreNote, SoundscapeFrame } from "./score.ts";

const SOUND_KEY = "moba:sound";
const MASTER_GAIN = 0.32;
const VOICE_LIMIT = 32;
const ROUTINE_LIMIT = 24;
const MUSIC_LIMIT = 6;
const AMBIENCE_LIMIT = 2;

const FOLEY_FILES: readonly [FoleyKey, string][] = [
  ["buckler", "audio/foley/buckler.ogg"],
  ["blade", "audio/foley/blade.ogg"],
  ["bowstring", "audio/foley/bowstring.ogg"],
  ["fire", "audio/foley/fire.ogg"],
  ["mechanism", "audio/foley/mechanism.ogg"],
  ["potion", "audio/foley/potion.ogg"],
];

const storageGet = (key: string) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const storageSet = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);

    return true;
  } catch {
    return false;
  }
};

interface Bus {
  context: AudioContext;
  master: GainNode;
}

type BedKind = "music" | "ambience";

interface Phrase {
  kind: "sfx" | BedKind;
  essential: boolean;
  voices: Set<Voice>;
}

interface Voice {
  source: AudioScheduledSourceNode;
  nodes: AudioNode[];
  phrase: Phrase;
}

interface Sample {
  kind: "sample";
  buffer: AudioBuffer;
  gain: number;
  at: number;
  dur: number;
}

type Note = SynthTone | SynthNoise | ScoreNote | Sample;

interface Reaction {
  important?: boolean;
  /** Quietens the music for a moment. Defaults to `important`. */
  duck?: boolean;
  gain?: number;
}

interface Throttle {
  key: string;
  minMs: number;
}

let bus: Bus | null = null;
let contextTransition: Promise<void> | null = null;
let paused = false;
let muted = storageGet(SOUND_KEY) !== "1";
const voices = new Set<Voice>();
const phrases: Phrase[] = [];
const noiseBufs = new Map<number, AudioBuffer>();
const foleyBufs = new Map<FoleyKey, AudioBuffer>();
const lastAt = new Map<string, number>();
const scoreClock = new ScoreClock();
const bedBuses = new Map<BedKind, GainNode>();

const blocked = () => muted || paused;

const setMaster = () => {
  if (!bus) {
    return;
  }

  const t = bus.context.currentTime;
  bus.master.gain.cancelScheduledValues(t);
  bus.master.gain.setValueAtTime(blocked() ? 0 : MASTER_GAIN, t);
};

const reconcileContext = () => {
  if (!bus || contextTransition) {
    return;
  }

  const ctx = bus.context;
  const shouldRun = !blocked();

  if (ctx.state === (shouldRun ? "running" : "suspended")) {
    return;
  }

  const operation = shouldRun ? ctx.resume() : ctx.suspend();

  const settle = async () => {
    await operation.catch(() => null);
    contextTransition = null;

    if (shouldRun !== !blocked()) {
      reconcileContext();
    }
  };

  contextTransition = settle();
};

const fetchFoley = async (context: AudioContext, key: FoleyKey, file: string) => {
  try {
    const response = await fetch(file);

    if (!response.ok) {
      return;
    }

    const bytes = await response.arrayBuffer();
    const buffer = await context.decodeAudioData(bytes);
    foleyBufs.set(key, buffer);
  } catch {
    foleyBufs.delete(key);
  }
};

const loadFoley = (context: AudioContext) => {
  for (const [key, file] of FOLEY_FILES) {
    void fetchFoley(context, key, file);
  }
};

const audio = () => {
  if (blocked()) {
    return null;
  }

  if (!bus) {
    const scope: { AudioContext?: typeof AudioContext } = window;
    const Ctor = scope.AudioContext;

    if (Ctor === undefined) {
      return null;
    }

    const context = new Ctor();
    const master = context.createGain();
    master.gain.value = MASTER_GAIN;
    master.connect(context.destination);
    bus = { context, master };
    loadFoley(context);
  }

  reconcileContext();

  return bus.context.state === "running" && !contextTransition ? bus : null;
};

const release = (voice: Voice) => {
  if (!voices.delete(voice)) {
    return;
  }

  voice.phrase.voices.delete(voice);

  if (voice.phrase.voices.size === 0) {
    const i = phrases.indexOf(voice.phrase);

    if (i !== -1) {
      phrases.splice(i, 1);
    }
  }

  voice.source.disconnect();

  for (const node of voice.nodes) {
    node.disconnect();
  }
};

const stopPhrase = (phrase: Phrase) => {
  for (const voice of phrase.voices) {
    release(voice);
  }
};

const stopBackground = (kind?: BedKind) => {
  for (const voice of voices) {
    if (voice.phrase.kind !== "sfx" && (!kind || voice.phrase.kind === kind)) {
      release(voice);
    }
  }
};

const stopAll = () => {
  for (const voice of voices) {
    release(voice);
  }

  const now = bus?.context.currentTime ?? 0;

  for (const gain of bedBuses.values()) {
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(1, now);
  }
};

const applyIntent = () => {
  setMaster();

  if (blocked()) {
    stopAll();
  }

  reconcileContext();
};

export const resumeAudio = () => {
  audio();
};

export const isMuted = () => muted;

export const setMuted = (next: boolean) => {
  muted = next;
  storageSet(SOUND_KEY, muted ? "0" : "1");
  applyIntent();
};

export const toggleMute = () => {
  setMuted(!muted);

  return muted;
};

/** Session-only mute override: never persists, so the player's saved opt-in
 *  survives. Trailer mode uses this to unmute for its run. */
export const setMutedTransient = (next: boolean) => {
  muted = next;
  applyIntent();
};

export const setSoundPaused = (next: boolean) => {
  paused = next;
  applyIntent();
};

/** Match/shot boundary: drop pending notes and gates; keep the user's intent. */
export const resetSound = () => {
  stopAll();
  lastAt.clear();
  scoreClock.reset();
};

const tone: (
  freq: number,
  dur: number,
  type: OscillatorType,
  gain: number,
  slideTo?: number,
  at?: number,
) => SynthTone = (freq, dur, type, gain, slideTo?, at = 0) => ({
  at,
  dur,
  freq,
  gain,
  kind: "tone",
  slideTo,
  type,
});

const noise: (
  dur: number,
  gain: number,
  frequency: number,
  at?: number,
  filter?: BiquadFilterType,
) => SynthNoise = (dur, gain, frequency, at = 0, filter = "lowpass") => ({
  at,
  dur,
  filter,
  frequency,
  gain,
  kind: "noise",
});

const noiseBuffer = (ctx: AudioContext, dur: number) => {
  const cached = noiseBufs.get(dur);

  if (cached) {
    return cached;
  }

  const n = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < n; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  }

  noiseBufs.set(dur, buffer);

  return buffer;
};

const bedDestination = (target: Bus, kind: BedKind) => {
  const existing = bedBuses.get(kind);

  if (existing) {
    return existing;
  }

  const gain = target.context.createGain();
  gain.connect(target.master);
  bedBuses.set(kind, gain);

  return gain;
};

const schedule = (target: Bus, phrase: Phrase, note: Note, now: number, level: number) => {
  const { context: ctx, master } = target;
  const t = now + note.at;
  const gain = ctx.createGain();
  const nodes: AudioNode[] = [gain];
  let source: AudioScheduledSourceNode;

  if (note.kind === "tone") {
    const osc = ctx.createOscillator();
    osc.type = note.type;
    osc.frequency.setValueAtTime(note.freq, t);

    if (note.slideTo !== undefined && note.slideTo !== 0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, note.slideTo), t + note.dur);
    }

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(note.gain * level, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);
    osc.connect(gain);
    source = osc;
  } else if (note.kind === "noise") {
    const bufferSource = ctx.createBufferSource();
    bufferSource.buffer = noiseBuffer(ctx, note.dur);
    const filter = ctx.createBiquadFilter();
    filter.type = note.filter;
    filter.frequency.value = note.frequency;

    if (note.attack === undefined) {
      gain.gain.value = note.gain * level;
    } else {
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(note.gain * level, t + note.attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);
    }

    bufferSource.connect(filter).connect(gain);
    nodes.push(filter);
    source = bufferSource;
  } else if (note.kind === "sample") {
    const bufferSource = ctx.createBufferSource();
    bufferSource.buffer = note.buffer;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(note.gain * level, t + 0.002);
    gain.gain.setValueAtTime(note.gain * level, t + Math.max(0.002, note.dur - 0.02));
    gain.gain.linearRampToValueAtTime(0, t + note.dur);
    bufferSource.connect(gain);
    source = bufferSource;
  } else {
    const filter = ctx.createBiquadFilter();
    filter.type = note.kind === "score-tone" ? "lowpass" : note.filter;
    filter.frequency.value = note.kind === "score-tone" ? note.cutoff : note.frequency;
    filter.Q.value = 0.7;
    nodes.push(filter);

    if (note.kind === "score-tone") {
      const osc = ctx.createOscillator();
      osc.type = note.wave;
      osc.frequency.setValueAtTime(note.freq, t);

      if (note.endFreq !== undefined && note.endFreq !== 0) {
        osc.frequency.exponentialRampToValueAtTime(note.endFreq, t + note.dur);
      }

      osc.connect(filter);
      source = osc;
    } else {
      const bufferSource = ctx.createBufferSource();
      bufferSource.buffer = noiseBuffer(ctx, note.dur);
      bufferSource.connect(filter);
      source = bufferSource;
    }

    filter.connect(gain);
    const attack = Math.min(note.attack, note.dur * 0.4);
    const releaseAt = Math.max(attack, note.dur - note.release);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(note.gain * level, t + attack);
    gain.gain.setValueAtTime(note.gain * level, t + releaseAt);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + note.dur);
  }

  gain.connect(phrase.kind === "sfx" ? master : bedDestination(target, phrase.kind));
  const voice: Voice = { nodes, phrase, source };
  voices.add(voice);
  phrase.voices.add(voice);
  source.addEventListener(
    "ended",
    () => {
      release(voice);
    },
    { once: true },
  );
  source.start(t);

  if (note.kind === "tone" || note.kind === "score-tone") {
    source.stop(t + note.dur + 0.02);
  }
};

const makeRoom = (count: number, important: boolean) => {
  const limit = important ? VOICE_LIMIT : ROUTINE_LIMIT;

  while (voices.size + count > limit) {
    const victim =
      phrases.find((p) => p.kind === "ambience") ??
      phrases.find((p) => p.kind === "music") ??
      (important ? phrases.find((p) => !p.essential) : undefined);

    if (!victim) {
      return false;
    }

    stopPhrase(victim);
  }

  return true;
};

const duckBeds = (t: number) => {
  for (const [kind, bed] of bedBuses) {
    bed.gain.cancelScheduledValues(t);
    bed.gain.setValueAtTime(bed.gain.value, t);
    bed.gain.linearRampToValueAtTime(kind === "music" ? 0.4 : 0.15, t + 0.015);
    bed.gain.linearRampToValueAtTime(1, t + 0.28);
  }
};

const play = (
  notes: readonly Note[],
  { important = false, gain = 1, duck = important }: Reaction = {},
  throttle?: Throttle,
) => {
  const level = Math.max(0, Math.min(1, gain));

  if (level === 0 || notes.length === 0) {
    return;
  }

  const target = audio();

  if (!target) {
    return;
  }

  const gate = throttle && (important ? `${throttle.key}:local` : throttle.key);
  const now = performance.now();

  if (
    throttle &&
    gate !== undefined &&
    gate !== "" &&
    (lastAt.get(gate) ?? -Infinity) + throttle.minMs > now
  ) {
    return;
  }

  if (!makeRoom(notes.length, important)) {
    return;
  }

  if (gate !== undefined && gate !== "") {
    lastAt.set(gate, now);
  }

  const phrase: Phrase = { essential: important, kind: "sfx", voices: new Set() };
  phrases.push(phrase);
  const t = target.context.currentTime;

  if (duck) {
    duckBeds(t);
  }

  for (const note of notes) {
    schedule(target, phrase, note, t, level);
  }
};

const playBed = (target: Bus, kind: BedKind, notes: readonly ScoreNote[]) => {
  if (notes.length === 0) {
    return;
  }

  let category = 0;

  for (const voice of voices) {
    if (voice.phrase.kind === kind) {
      category += 1;
    }
  }

  const limit = kind === "music" ? MUSIC_LIMIT : AMBIENCE_LIMIT;

  if (category + notes.length > limit || voices.size + notes.length > ROUTINE_LIMIT) {
    return;
  }

  const phrase: Phrase = { essential: false, kind, voices: new Set() };
  phrases.push(phrase);
  const now = target.context.currentTime + 0.015;

  for (const note of notes) {
    schedule(target, phrase, note, now, 1);
  }
};

/** Call once per frame after the frame's SFX, with accepted simulation time.
 *  Muted or paused frames only advance the cursor — no old music waits for unlock. */
export const updateSoundscape = (frame: SoundscapeFrame) => {
  const previous = scoreClock.mode;
  const previousStep = scoreClock.step;
  const rewound = scoreClock.isRewind(frame.time);

  if (frame.kind === "silent" || frame.kind === "ended") {
    scoreClock.observe(frame, false);
    stopBackground();

    return;
  }

  const target = audio();
  const step = scoreClock.observe(frame, target !== null);

  if (
    scoreClock.mode === "silent" ||
    rewound ||
    (step && (step.step < previousStep || step.step > previousStep + 2))
  ) {
    stopBackground();
  }

  if (scoreClock.mode !== "quiet") {
    stopBackground("ambience");
  }

  if (scoreClock.mode === "fallen" && previous !== "fallen") {
    stopBackground("music");
  }

  if (!step || !target) {
    return;
  }

  playBed(target, "music", step.music);
  playBed(target, "ambience", step.ambience);
};

export const sfx = {
  ability(effect = "", gain = 1, local = false) {
    const notes: Note[] = [...abilityNotes(effect)];
    const accent = abilityFoley(effect);
    const buffer = accent ? foleyBufs.get(accent.key) : undefined;
    const [first] = notes;

    if (buffer && accent && first) {
      notes[0] = { at: first.at, buffer, dur: buffer.duration, gain: accent.gain, kind: "sample" };
    }

    play(notes, { gain, important: local }, { key: `ability:${effect}`, minMs: 90 });
  },
  death(reaction: Reaction = {}) {
    play(
      [tone(330, 0.24, "square", 0.1, 90), tone(92, 0.36, "sine", 0.22, 36), noise(0.2, 0.12, 900)],
      reaction,
      { key: "death", minMs: 90 },
    );
  },
  explosion(reaction: Reaction = {}) {
    play([noise(0.28, 0.16, 700), tone(120, 0.3, "sine", 0.1, 50)], reaction, {
      key: "explosion",
      minMs: 110,
    });
  },
  gold() {
    play([tone(1200, 0.06, "square", 0.04)], {}, { key: "gold", minMs: 120 });
  },
  /** A blow landing, in the voice of the weapon that dealt it. */
  hit(hero: string | undefined, gain = 1, mine = false) {
    play(
      vary(impactNotes(hero), Math.random()),
      { duck: false, gain, important: mine },
      { key: "hit", minMs: mine ? 45 : 75 },
    );
  },
  /** The player taking a blow: a low thud under everything else. */
  hurt(gain = 1) {
    play(
      vary(
        [
          noise(0.1, 0.2, 700),
          tone(250, 0.12, "triangle", 0.15, 85),
          tone(118, 0.17, "sine", 0.24, 42),
        ],
        Math.random(),
      ),
      { duck: false, gain, important: true },
      { key: "hurt", minMs: 130 },
    );
  },
  /** A creep going down. */
  fell(gain = 1, mine = false) {
    play(
      vary(fellNotes(), Math.random()),
      { duck: false, gain, important: mine },
      { key: "fell", minMs: mine ? 50 : 120 },
    );
  },
  dash(gain = 1, mine = false) {
    play(
      vary(
        [noise(0.2, 0.08, 1500, 0, "bandpass"), tone(240, 0.16, "sine", 0.06, 90)],
        Math.random(),
      ),
      { duck: false, gain, important: mine },
      { key: "dash", minMs: 120 },
    );
  },
  step() {
    play(vary([noise(0.045, 0.055, 520)], Math.random()), {}, { key: "step", minMs: 90 });
  },
  /** A press that cannot act yet. */
  refuse() {
    play(
      [tone(196, 0.05, "square", 0.03), tone(165, 0.07, "square", 0.03, undefined, 0.06)],
      {},
      {
        key: "refuse",
        minMs: 260,
      },
    );
  },
  level() {
    play([tone(660, 0.12, "triangle", 0.12), tone(990, 0.16, "triangle", 0.12, undefined, 0.09)], {
      important: true,
    });
  },
  /** A basic attack leaving, in its weapon's voice. */
  swing(hero: string, gain = 1, mine = false) {
    play(
      vary(swingNotes(hero), Math.random()),
      { duck: false, gain, important: mine },
      { key: "swing", minMs: 70 },
    );
  },
  fizzle(gain = 1) {
    play([noise(0.05, 0.04, 1200)], { gain }, { key: "fizzle", minMs: 70 });
  },
  /** A boss telegraph appearing near the player. */
  warn(reaction: Reaction = {}) {
    play([tone(220, 0.22, "sawtooth", 0.035, 380)], reaction, { key: "warn", minMs: 260 });
  },
  /** A boss telegraph landing. */
  slam(reaction: Reaction = {}) {
    play([noise(0.32, 0.18, 420), tone(72, 0.36, "sine", 0.15, 36)], reaction, {
      key: "slam",
      minMs: 120,
    });
  },
  /** Crystal shattered / team payout. */
  chime(reaction: Reaction = {}) {
    play(
      [tone(1320, 0.18, "triangle", 0.07), tone(1760, 0.24, "triangle", 0.06, undefined, 0.07)],
      reaction,
      { key: "chime", minMs: 140 },
    );
  },
  structureDown() {
    play([noise(0.5, 0.22, 500), tone(90, 0.5, "sine", 0.14, 40)], { important: true });
  },
  victory(win: boolean) {
    play(
      (win ? [523, 659, 784, 1047] : [392, 330, 262]).map((freq, i) =>
        tone(freq, 0.3, "triangle", 0.16, undefined, i * 0.16),
      ),
      { important: true },
    );
  },
};

export const soundDiagnostics = () => ({
  context: bus?.context.state ?? "uncreated",
  muted,
  paused,
  score: { mode: scoreClock.mode, step: scoreClock.step },
  voices: voices.size,
});
