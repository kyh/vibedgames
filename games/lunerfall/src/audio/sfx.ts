import { inKey, noise, tone } from "./notes.ts";
import type { Note } from "./notes.ts";
import { BAR, PACE, scoreStep } from "./score.ts";
import type { Mood } from "./score.ts";

export type SfxPriority = "routine" | "local" | "essential";

type Kind = SfxPriority | "music";

interface Score {
  mood: Mood;
  heat: number;
}

type PileKey = "bolt" | "kill" | "rift";

interface Phrase {
  kind: Kind;
  voices: Set<Voice>;
  out: GainNode;
  pan: StereoPannerNode | null;
}

interface Voice {
  source: AudioScheduledSourceNode;
  nodes: AudioNode[];
  startsAt: number;
  phrase: Phrase;
  onEnded: () => void;
}

const SFX_LIMIT = 40;
const ROUTINE_LIMIT = 26;
const LOCAL_LIMIT = 34;
const MUSIC_LIMIT = 28;
const MASTER = 0.62;

const LIMIT_BY_KIND = {
  essential: SFX_LIMIT,
  local: LOCAL_LIMIT,
  music: MUSIC_LIMIT,
  routine: SFX_LIMIT,
} satisfies Record<Kind, number>;

export type Blow = "swing" | "rush" | "swoop" | "heave";

/** A boss's three tempers: a blow at your height, one along the ground, one from above. */
export type BossWarning = "boss" | "boss-deep" | "boss-high";

export type Warning =
  | BossWarning
  | "blade"
  | "iron"
  | "spear"
  | "bow"
  | "flame"
  | "fuse"
  | "storm"
  | "shade";

/** Every enemy has its own voice, so a fight can be read without looking at all of it. */
export const WARNINGS = {
  boss: () => [
    tone(98 * jitter(0.05), 0.5, "sawtooth", 0.36, { cut: 900, slideTo: 196 }),
    tone(392, 0.4, "triangle", 0.2, { slideTo: 784 }),
    noise(0.4, 0.2, 500, { sweepTo: 2200 }),
  ],
  blade: () => [tone(520 * jitter(0.08), 0.13, "triangle", 0.32, { slideTo: 880 })],
  "boss-deep": () => [
    tone(65 * jitter(0.05), 0.6, "sawtooth", 0.42, { cut: 620, slideTo: 41 }),
    noise(0.55, 0.32, 260, { sweepTo: 760 }),
    tone(131, 0.12, "square", 0.16, { cut: 700 }),
    tone(131, 0.12, "square", 0.16, { at: 0.17, cut: 700 }),
  ],
  "boss-high": () => [
    tone(587 * jitter(0.03), 0.5, "triangle", 0.24, { slideTo: 1175 }),
    tone(880, 0.42, "sine", 0.14, { at: 0.1, slideTo: 1760 }),
    noise(0.45, 0.18, 1800, { sweepTo: 5200 }),
  ],
  bow: () => [
    tone(300 * jitter(0.1), 0.26, "sawtooth", 0.26, { cut: 1100, slideTo: 470 }),
    noise(0.22, 0.26, 900 * jitter(0.24), { sweepTo: 1700 }),
  ],
  flame: () => [
    noise(0.4, 0.228, 700 * jitter(0.24), { sweepTo: 2600 }),
    tone(392 * jitter(0.08), 0.34, "sine", 0.171, { slideTo: 587 }),
  ],
  fuse: () => [
    noise(0.05, 0.3, 4600, { pass: "highpass" }),
    noise(0.42, 0.24, 3200 * jitter(0.2), { sweepTo: 6400 }),
    tone(262 * jitter(0.1), 0.4, "square", 0.12, { cut: 1300, slideTo: 523 }),
  ],
  iron: () => [
    tone(147 * jitter(0.06), 0.4, "sawtooth", 0.28, { cut: 800, slideTo: 98 }),
    tone(932 * jitter(0.05), 0.3, "triangle", 0.13),
    noise(0.03, 0.26, 4200, { pass: "highpass" }),
  ],
  shade: () => [
    tone(82 * jitter(0.1), 0.42, "sawtooth", 0.3, { cut: 700, slideTo: 164 }),
    noise(0.32, 0.18, 500 * jitter(0.24), { sweepTo: 2400 }),
  ],
  spear: () => [
    noise(0.28, 0.264, 1300 * jitter(0.24), { sweepTo: 3400 }),
    tone(196 * jitter(0.1), 0.22, "square", 0.144, { cut: 900, slideTo: 262 }),
  ],
  storm: () => [
    tone(1320 * jitter(0.08), 0.5, "sine", 0.1, { slideTo: 660 }),
    noise(0.05, 0.2, 5200, { pass: "highpass" }),
    noise(0.05, 0.2, 5600, { at: 0.12, pass: "highpass" }),
    noise(0.05, 0.24, 6000, { at: 0.2, pass: "highpass" }),
  ],
} satisfies Record<Warning, () => Note[]>;

/** Every effect as the notes it is made of: a crack, a body, and a tail when it earned one. */
export const SOUNDS = {
  arrow: () => [
    noise(0.09, 0.3, 2600 * jitter(0.2), { sweepTo: 900 }),
    tone(880 * jitter(0.1), 0.08, "triangle", 0.16, { slideTo: 330 }),
  ],
  blink: () => [
    noise(0.16, 0.34, 3600, { sweepTo: 700 }),
    tone(1175 * jitter(0.05), 0.16, "sine", 0.2, { slideTo: 294 }),
    tone(587, 0.24, "triangle", 0.12, { at: 0.07, slideTo: 1175 }),
  ],
  bolt: () => [
    noise(0.05, 0.27, 3800 * jitter(0.2), { pass: "highpass" }),
    noise(0.5, 0.22, 1800 * jitter(0.3), { pass: "lowpass", sweepTo: 140 }),
    tone(96 * jitter(0.14), 0.42, "sine", 0.21, { slideTo: 34 }),
  ],
  boom: () => [
    noise(0.03, 0.4, 2600, { pass: "highpass" }),
    tone(104 * jitter(0.14), 0.55, "sine", 0.6, { slideTo: 30 }),
    noise(0.55, 0.42, 1100 * jitter(0.24), { pass: "lowpass", sweepTo: 90 }),
    noise(0.7, 0.07, 2400, { at: 0.06, sweepTo: 500 }),
  ],
  bossRoar: () => [
    tone(70 * jitter(0.08), 1, "sawtooth", 0.42, { cut: 900, slideTo: 41 }),
    tone(74, 1, "sawtooth", 0.34, { cut: 700, slideTo: 44 }),
    noise(0.9, 0.3, 420, { sweepTo: 90 }),
    tone(36, 1.2, "sine", 0.4),
  ],
  channel: () => [
    noise(0.3, 0.26, 420, { sweepTo: 3600 }),
    tone(196 * jitter(0.05), 0.3, "triangle", 0.2, { slideTo: 784 }),
    tone(98, 0.24, "sine", 0.2, { slideTo: 196 }),
  ],
  clang: () => [
    noise(0.02, 0.392, 5200, { pass: "highpass" }),
    tone(1244 * jitter(0.04), 0.3, "triangle", 0.21),
    tone(1865, 0.18, "sine", 0.126),
    tone(180, 0.07, "square", 0.168, { slideTo: 90 }),
  ],
  crack: () => [
    noise(0.04, 0.4, 3400, { pass: "highpass" }),
    noise(0.3, 0.34, 1500 * jitter(0.24), { sweepTo: 260 }),
    tone(220 * jitter(0.1), 0.24, "square", 0.2, { cut: 1200, slideTo: 55 }),
    tone(659, 0.4, "triangle", 0.1, { at: 0.04 }),
  ],
  cut: () => [
    noise(0.03, 0.396, 4200, { pass: "highpass" }),
    tone(1568 * jitter(0.05), 0.12, "triangle", 0.216, { slideTo: 2093 }),
  ],
  dash: () => [
    noise(0.2, 0.374, 600 * jitter(0.2), { sweepTo: 2600 }),
    tone(150, 0.12, "sine", 0.204, { slideTo: 80 }),
  ],
  dawn: () => [
    tone(220, 1.6, "triangle", 0.14, { attack: 0.08 }),
    tone(440, 0.9, "triangle", 0.13),
    tone(523, 0.9, "sine", 0.13, { at: 0.14 }),
    tone(659, 1, "sine", 0.13, { at: 0.28 }),
    tone(880, 1.5, "sine", 0.12, { at: 0.42 }),
  ],
  die: () => [
    tone(220, 1.2, "sawtooth", 0.3, { cut: 1100, slideTo: 41 }),
    tone(55, 1.4, "sine", 0.5, { slideTo: 28 }),
    noise(0.7, 0.24, 700, { pass: "lowpass", sweepTo: 90 }),
  ],
  dive: () => [
    noise(0.24, 0.26, 3000 * jitter(0.24), { sweepTo: 420 }),
    tone(620 * jitter(0.16), 0.22, "sine", 0.182, { slideTo: 120 }),
  ],
  door: () => [
    tone(440 * jitter(0.03), 0.3, "triangle", 0.14),
    tone(659 * jitter(0.03), 0.34, "triangle", 0.12, { at: 0.07 }),
  ],
  downed: () => [
    tone(220, 0.7, "sawtooth", 0.28, { cut: 1200, slideTo: 49 }),
    noise(0.4, 0.2, 500, { pass: "lowpass", sweepTo: 120 }),
    tone(49, 0.9, "sine", 0.4),
  ],
  flame: () => [
    noise(0.05, 0.32, 1800, { pass: "highpass" }),
    noise(0.55, 0.46, 900 * jitter(0.15), { sweepTo: 220 }),
    tone(147 * jitter(0.08), 0.4, "sawtooth", 0.2, { cut: 700, slideTo: 73 }),
  ],
  footstep: () => [
    noise(0.035, 0.13, 1100 * jitter(0.5), { pass: "lowpass" }),
    tone(170 * jitter(0.3), 0.03, "sine", 0.07),
  ],
  heal: () => {
    const lift = jitter(0.03);

    return [
      tone(523 * lift, 0.26, "sine", 0.15),
      tone(659 * lift, 0.3, "sine", 0.13, { at: 0.06 }),
      tone(784 * lift, 0.42, "sine", 0.12, { at: 0.12 }),
    ];
  },
  hit: () => [
    noise(0.018, 0.51, 3000, { pass: "highpass" }),
    tone(190 * jitter(0.16), 0.12, "square", 0.36, { cut: 1500, slideTo: 58 }),
    noise(0.09, 0.39, 1300 * jitter(0.2), { sweepTo: 420 }),
  ],
  heave: () => [
    noise(0.34, 0.42, 520, { sweepTo: 2100 }),
    tone(74 * jitter(0.08), 0.36, "sawtooth", 0.24, { cut: 620, slideTo: 38 }),
    noise(0.16, 0.24, 900, { at: 0.12, pass: "lowpass", sweepTo: 160 }),
  ],
  hurt: () => [
    noise(0.03, 0.4, 2200, { pass: "highpass" }),
    tone(330 * jitter(0.16), 0.26, "sawtooth", 0.32, { cut: 1900, slideTo: 74 }),
    tone(84 * jitter(0.12), 0.3, "sine", 0.46, { slideTo: 40 }),
  ],
  jump: () => [tone(300 * jitter(0.14), 0.13, "sine", 0.225, { slideTo: 590 * jitter(0.1) })],
  kill: (step: number) => [
    noise(0.02, 0.34, 2600, { pass: "highpass" }),
    tone(150, 0.22, "square", 0.28, { cut: 1300, slideTo: 42 }),
    noise(0.18, 0.28, 1100, { pass: "lowpass", sweepTo: 220 }),
    tone(inKey(440, step), 0.26, "triangle", 0.13, { at: 0.03 }),
  ],
  land: () => [
    noise(0.012, 0.22, 2600, { pass: "highpass" }),
    noise(0.08, 0.46, 760 * jitter(0.3), { pass: "lowpass", sweepTo: 180 }),
    tone(128 * jitter(0.15), 0.09, "sine", 0.44, { slideTo: 58 }),
  ],
  leap: () => [
    tone(440 * jitter(0.1), 0.15, "sine", 0.2, { slideTo: 880 * jitter(0.08) }),
    noise(0.14, 0.14, 1500 * jitter(0.2), { sweepTo: 3600 }),
  ],
  meteor: () => [
    tone(980, 1.4, "sine", 0.1, { slideTo: 130 }),
    noise(1.4, 0.12, 3400, { sweepTo: 380 }),
  ],
  nightfall: () => [
    tone(110, 1.8, "sawtooth", 0.135, { attack: 0.06, cut: 700, slideTo: 55 }),
    tone(164.8, 1.8, "triangle", 0.12, { attack: 0.06, slideTo: 82.4 }),
    tone(55, 2, "sine", 0.315, { attack: 0.04 }),
    noise(1.1, 0.06, 400, { sweepTo: 120 }),
  ],
  nova: () => [
    noise(0.04, 0.4, 3200 * jitter(0.2), { pass: "highpass" }),
    tone(110 * jitter(0.12), 0.6, "sine", 0.5, { slideTo: 36 }),
    noise(0.6, 0.3, 2600 * jitter(0.24), { sweepTo: 200 }),
    tone(880, 0.7, "triangle", 0.12, { at: 0.02 }),
    tone(1318.5, 0.8, "sine", 0.08, { at: 0.05 }),
  ],
  omen: () => [
    tone(55, 2.2, "sawtooth", 0.22, { attack: 0.2, cut: 420 }),
    tone(233, 1.8, "triangle", 0.13, { at: 0.1, attack: 0.1 }),
    tone(329.6, 1.9, "triangle", 0.11, { at: 0.26, attack: 0.1 }),
    noise(1.6, 0.06, 900, { sweepTo: 240 }),
  ],
  perch: () => [
    noise(0.09, 0.16, 1500 * jitter(0.2), { sweepTo: 420 }),
    tone(240, 0.09, "sine", 0.12, { slideTo: 130 }),
  ],
  pickup: () => {
    const lift = jitter(0.05);

    return [
      tone(659 * lift, 0.16, "triangle", 0.16),
      tone(988 * lift, 0.2, "triangle", 0.13, { at: 0.06 }),
      tone(1318.5 * lift, 0.36, "sine", 0.1, { at: 0.12 }),
    ];
  },
  prick: () => [
    noise(0.025, 0.3, 4800, { pass: "highpass" }),
    tone(988 * jitter(0.04), 0.14, "triangle", 0.2, { slideTo: 494 }),
    tone(160, 0.12, "square", 0.16, { cut: 900, slideTo: 70 }),
  ],
  refuse: () => [
    tone(146 * jitter(0.08), 0.08, "square", 0.1, { cut: 900, slideTo: 110 }),
    tone(110, 0.1, "square", 0.09, { at: 0.08, cut: 900 }),
  ],
  revive: () => [
    tone(440, 0.2, "triangle", 0.15),
    tone(659, 0.26, "triangle", 0.14, { at: 0.1 }),
    tone(880, 0.5, "sine", 0.13, { at: 0.2 }),
  ],
  rift: () => [
    tone(110 * jitter(0.1), 0.6, "sawtooth", 0.126, { cut: 900, slideTo: 247 }),
    noise(0.5, 0.14, 380, { sweepTo: 1700 }),
  ],
  rush: () => [
    noise(0.3, 0.4, 700 * jitter(0.15), { sweepTo: 3000 }),
    tone(130, 0.24, "sawtooth", 0.16, { cut: 760, slideTo: 260 }),
  ],
  scrape: () => [noise(0.07, 0.12, 2300 * jitter(0.4), { sweepTo: 1300 })],
  select: () => [
    tone(587 * jitter(0.03), 0.07, "triangle", 0.224, { slideTo: 784 }),
    noise(0.015, 0.096, 4000, { pass: "highpass" }),
  ],
  shard: (step: number) => [
    tone(inKey(660, step), 0.1, "triangle", 0.11),
    tone(inKey(660, step) * 2, 0.07, "sine", 0.028),
  ],
  slam: () => [
    noise(0.03, 0.36, 2400, { pass: "highpass" }),
    tone(130 * jitter(0.14), 0.36, "sine", 0.62, { slideTo: 34 }),
    noise(0.3, 0.38, 900 * jitter(0.24), { pass: "lowpass", sweepTo: 120 }),
  ],
  slash: (heft: number) => [
    noise(0.13 / Math.sqrt(heft), 0.52, 3000 * heft * jitter(0.24), { sweepTo: 800 * heft }),
    tone(420 * heft * jitter(0.2), 0.08 / heft, "sine", 0.1, { slideTo: 190 * heft }),
    ...(heft < 0.8 ? [tone(150 * heft * jitter(0.1), 0.16, "sine", 0.26, { slideTo: 52 })] : []),
  ],
  spring: () => [
    tone(220 * jitter(0.12), 0.26, "sine", 0.24, { slideTo: 988 * jitter(0.12) }),
    noise(0.12, 0.09, 1600, { sweepTo: 3000 }),
    tone(1318.5, 0.2, "triangle", 0.06, { at: 0.08 }),
  ],
  swing: () => [
    noise(0.15, 0.38, 1500 * jitter(0.2), { sweepTo: 420 }),
    tone(250 * jitter(0.12), 0.12, "triangle", 0.18, { slideTo: 98 }),
  ],
  swoop: () => [
    noise(0.34, 0.34, 2600, { sweepTo: 500 }),
    tone(740 * jitter(0.06), 0.32, "sine", 0.16, { slideTo: 220 }),
  ],
  thud: () => [
    noise(0.02, 0.2, 3600, { pass: "highpass" }),
    tone(300 * jitter(0.15), 0.07, "square", 0.12, { cut: 1300, slideTo: 120 }),
  ],
  vigil: () => [
    tone(440, 1.4, "sine", 0.17),
    tone(880, 1, "sine", 0.08),
    tone(1213, 0.7, "sine", 0.05),
    tone(659, 1.4, "sine", 0.12, { at: 0.2 }),
  ],
} satisfies Record<string, (step: number) => Note[]>;

const refuses = (kind: Kind, live: Record<Kind, number>, sfxCount: number, n: number) => {
  if (n > LIMIT_BY_KIND[kind]) {
    return true;
  }

  if (kind === "local") {
    return live.essential + n > LOCAL_LIMIT;
  }

  if (kind === "routine") {
    return live.routine + n > ROUTINE_LIMIT || sfxCount + n > SFX_LIMIT;
  }

  return false;
};

const jitter = (n: number) => 1 + (Math.random() - 0.5) * n;

const REVERB_S = 1.5;
const LOOK_AHEAD = 0.22;
const TICK_MS = 60;
const MUSIC_LEVEL = 0.4;
const STREAK_GAP = 0.9;
const PAN_MOST = 0.6;
const PILE_GAP = 0.05;
const PILE_MOST = 2;
const HUSH = 0.015;

const CUT_FADE = 0.004;
const CUT_TAIL = 0.03;
const VERSE = BAR * 8;
const KEYS = [0, -5, 2, -3, -7] as const;

const inWorld = (notes: readonly Note[], biome: number) => {
  const lift = 2 ** ((KEYS[(biome - 1) % KEYS.length] ?? 0) / 12);

  return notes.map((note) =>
    note.kind === "tone"
      ? {
          ...note,
          freq: note.freq * lift,
          slideTo: note.slideTo === undefined ? undefined : note.slideTo * lift,
        }
      : note,
  );
};

const STREAK_MOST = 12;
const SHARD_GAP = 0.06;
const SHARD_TOP = 7;
const WARN_GAP = 0.07;

const hall = (ctx: BaseAudioContext) => {
  const length = Math.floor(ctx.sampleRate * REVERB_S);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (const ch of [0, 1]) {
    const data = buffer.getChannelData(ch);
    let low = 0;

    for (let i = 0; i < length; i += 1) {
      const k = i / length;
      const open = 0.7 * (1 - k) + 0.08;
      low += (Math.random() * 2 - 1 - low) * open;
      data[i] = low * (1 - k) ** 2.6;
    }
  }

  return buffer;
};

/** Everything the game plays meets here: one glue compressor, one limiter, one way out. */
export const buildBus = (ctx: BaseAudioContext) => {
  const master = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  const glue = ctx.createDynamicsCompressor();
  const effects = ctx.createGain();
  const music = ctx.createGain();
  const duck = ctx.createGain();
  const hush = ctx.createConvolver();
  const back = ctx.createGain();
  limiter.threshold.value = -2;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.09;
  glue.threshold.value = -20;
  glue.knee.value = 14;
  glue.ratio.value = 3;
  glue.attack.value = 0.012;
  glue.release.value = 0.2;
  hush.buffer = hall(ctx);
  back.gain.value = 0.9;
  music.gain.value = MUSIC_LEVEL;
  master.gain.value = MASTER;
  effects.connect(glue);
  music.connect(duck).connect(glue);
  hush.connect(back).connect(glue);
  glue.connect(limiter).connect(master).connect(ctx.destination);

  return { ctx, duck, effects, master, music, room: hush };
};

export type Bus = ReturnType<typeof buildBus>;

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

const NOISE_S = 2;

const hiss = (ctx: BaseAudioContext) => {
  const kept = noiseBuffers.get(ctx);

  if (kept) {
    return kept;
  }

  const buffer = ctx.createBuffer(1, ctx.sampleRate * NOISE_S, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < data.length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }

  noiseBuffers.set(ctx, buffer);

  return buffer;
};

/** One note as Web Audio nodes, set to sound at `t`. */
export const soundNote = (bus: Bus, out: AudioNode, note: Note, t: number, wet: number) => {
  const { ctx } = bus;
  const start = t + (note.at ?? 0);
  const end = start + note.dur;
  const gain = ctx.createGain();
  const nodes: AudioNode[] = [gain];
  let source: AudioScheduledSourceNode;

  if (note.kind === "tone") {
    const osc = ctx.createOscillator();
    osc.type = note.type;
    osc.frequency.setValueAtTime(note.freq, start);

    if (note.slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, note.slideTo), end);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(note.gain, start + (note.attack ?? 0.004));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    if (note.cut === undefined) {
      osc.connect(gain);
    } else {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = note.cut;
      osc.connect(filter).connect(gain);
      nodes.push(filter);
    }

    osc.start(start);
    source = osc;
  } else {
    const buffer = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    buffer.buffer = hiss(ctx);
    buffer.loop = true;
    filter.type = note.pass ?? "bandpass";
    filter.frequency.setValueAtTime(note.filt, start);

    if (note.sweepTo !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(note.sweepTo, end);
    }

    gain.gain.setValueAtTime(note.gain, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    buffer.connect(filter).connect(gain);
    nodes.push(filter);
    buffer.start(start, Math.random() * NOISE_S);
    source = buffer;
  }

  gain.connect(out);

  if (wet > 0) {
    const send = ctx.createGain();
    send.gain.value = wet;
    gain.connect(send).connect(bus.room);
    nodes.push(send);
  }

  source.stop(end + 0.02);

  return { nodes, source, start };
};

const SOUND_KEY = "lunerfall:sound";

const storedSoundOn = () => {
  try {
    return localStorage.getItem(SOUND_KEY) === "1";
  } catch {
    return false;
  }
};

const storeSoundOn = (on: boolean) => {
  try {
    localStorage.setItem(SOUND_KEY, on ? "1" : "0");

    return true;
  } catch {
    return false;
  }
};

class Sfx {
  private bus: (Bus & { ctx: AudioContext }) | null = null;
  private transition: Promise<void> | null = null;
  private hasRun = false;
  private hushed = false;
  private hushTimer: ReturnType<typeof setTimeout> | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicGeneration = 0;
  private musicRequested = false;
  private step = 0;
  private nextAt = 0;
  private mood: Mood = "title";
  private want: Score = { heat: 0, mood: "title" };
  private heat = 0;
  private world = 1;
  private readonly verses = new Map<Mood, number>();
  private streak = 0;
  private streakAt = 0;
  private readonly piles = new Map<PileKey, { at: number; n: number }>();
  private readonly warnedAt = new Map<Warning, number>();
  private muteIntent = !storedSoundOn();
  private paused = false;
  private readonly voices = new Set<Voice>();
  private readonly phrases: Phrase[] = [];

  get muted() {
    return this.muteIntent;
  }

  set muted(next: boolean) {
    this.muteIntent = next;
    storeSoundOn(!next);
    this.applyIntent();
  }

  private get blocked() {
    return this.muteIntent || this.paused;
  }

  private setMaster() {
    if (!this.bus) {
      return;
    }

    const { ctx, master } = this.bus;
    const now = ctx.currentTime;
    const from = master.gain.value;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(from, now);
    master.gain.linearRampToValueAtTime(this.blocked ? 0 : MASTER, now + HUSH);
  }

  private applyIntent() {
    this.setMaster();

    if (this.blocked) {
      this.stopMusic();

      for (const voice of this.voices) {
        this.release(voice, "stopped");
      }

      this.reconcileContext();
    } else if (this.bus || this.musicRequested) {
      this.ensure();
    }
  }

  private ensure() {
    if (this.blocked) {
      return null;
    }

    if (!this.bus) {
      if (!("AudioContext" in window)) {
        return null;
      }

      const AC = window.AudioContext;

      try {
        const ctx = new AC();
        this.bus = { ...buildBus(ctx), ctx };
      } catch {
        return null;
      }
    }

    this.reconcileContext();

    return this.bus.ctx.state === "running" && !this.transition ? this.bus : null;
  }

  private hush() {
    if (this.hushTimer !== null) {
      return;
    }

    this.hushTimer = setTimeout(() => {
      this.hushTimer = null;
      this.hushed = this.blocked;
      this.reconcileContext();
    }, HUSH * 2000);
  }

  private reconcileContext() {
    if (!this.bus || this.bus.ctx.state === "closed") {
      return;
    }

    this.setMaster();

    if (this.transition) {
      return;
    }

    const { ctx } = this.bus;
    const shouldRun = !this.blocked;

    if (ctx.state === (shouldRun ? "running" : "suspended")) {
      if (shouldRun) {
        this.hasRun = true;
      }

      this.syncMusic();

      return;
    }

    if (shouldRun && !this.hasRun && !window.navigator?.userActivation?.isActive) {
      return;
    }

    if (!shouldRun && !this.hushed) {
      this.hush();

      return;
    }

    this.hushed = false;
    const operation = shouldRun ? ctx.resume() : ctx.suspend();
    this.transition = operation;
    this.stopMusic();

    const finish = () => {
      this.transition = null;

      if (ctx.state === "running") {
        this.hasRun = true;
      }

      if (shouldRun === !this.blocked) {
        this.syncMusic();
      } else {
        this.reconcileContext();
      }
    };

    const settle = async () => {
      await operation.catch(() => null);
      finish();
    };

    void settle();
  }

  unlock() {
    this.musicRequested = true;
    this.ensure();
  }

  toggleMute() {
    this.muted = !this.muted;
  }

  setPaused(next: boolean) {
    this.paused = next;
    this.applyIntent();
  }

  private release(voice: Voice, reason: "ended" | "stopped") {
    if (!this.voices.delete(voice)) {
      return;
    }

    voice.phrase.voices.delete(voice);

    if (voice.phrase.voices.size === 0) {
      const index = this.phrases.indexOf(voice.phrase);

      if (index !== -1) {
        this.phrases.splice(index, 1);
      }
    }

    const last = voice.phrase.voices.size === 0;

    const unplug = () => {
      voice.source.disconnect();

      for (const node of voice.nodes) {
        node.disconnect();
      }

      if (last) {
        voice.phrase.out.disconnect();
        voice.phrase.pan?.disconnect();
      }
    };

    voice.source.removeEventListener("ended", voice.onEnded);

    if (reason === "ended") {
      unplug();

      return;
    }

    const { gain, context } = voice.phrase.out;
    gain.setTargetAtTime(0, context.currentTime, CUT_FADE);
    voice.source.addEventListener("ended", unplug, { once: true });
    voice.source.stop(context.currentTime + CUT_TAIL);
  }

  private piled(name: PileKey) {
    const now = this.bus?.ctx.currentTime ?? 0;
    const last = this.piles.get(name);
    const pile = last && now - last.at < PILE_GAP ? last : { at: now, n: 0 };
    pile.n += 1;
    this.piles.set(name, pile);

    return pile.n > PILE_MOST;
  }

  private stopPhrase(phrase: Phrase) {
    for (const voice of phrase.voices) {
      this.release(voice, "stopped");
    }
  }

  private play(notes: readonly Note[], kind: Kind = "routine", wet = 0.1, side = 0, when?: number) {
    if (notes.length === 0) {
      return;
    }

    const bus = this.ensure();

    if (!bus) {
      return;
    }

    const live = { essential: 0, local: 0, music: 0, routine: 0 } satisfies Record<Kind, number>;

    for (const voice of this.voices) {
      live[voice.phrase.kind] += 1;
    }

    const sfxCount = live.routine + live.local + live.essential;
    const limit = LIMIT_BY_KIND[kind];

    if (refuses(kind, live, sfxCount, notes.length)) {
      return;
    }

    let owned = kind === "music" ? live.music : sfxCount;

    while (owned + notes.length > limit) {
      const oldest = this.oldestRetirable(kind);

      if (!oldest) {
        return;
      }

      owned -= oldest.voices.size;
      this.stopPhrase(oldest);
    }

    const t = when ?? bus.ctx.currentTime;
    const out = bus.ctx.createGain();
    const pan = side === 0 ? null : bus.ctx.createStereoPanner();
    const bed = kind === "music" ? bus.music : bus.effects;
    pan?.pan.setValueAtTime(Math.max(-1, Math.min(1, side)) * PAN_MOST, t);
    pan?.connect(bed);
    out.connect(pan ?? bed);
    const phrase: Phrase = { kind, out, pan, voices: new Set() };
    this.phrases.push(phrase);

    for (const note of notes) {
      this.schedule(bus, phrase, note, { t, wet });
    }
  }

  private duck(depth: number, seconds: number) {
    const { bus } = this;

    if (bus) {
      const t = bus.ctx.currentTime + 0.03;
      bus.duck.gain.cancelScheduledValues(t);
      bus.duck.gain.setTargetAtTime(depth, t, 0.02);
      bus.duck.gain.setTargetAtTime(1, t + seconds, 0.35);
    }
  }

  private oldestRetirable(kind: Kind) {
    if (kind === "music") {
      return this.phrases.find((p) => p.kind === "music");
    }

    return (
      this.phrases.find((p) => p.kind === "routine") ??
      this.phrases.find((p) => p.kind === "local") ??
      (kind === "essential" ? this.phrases.find((p) => p.kind === "essential") : undefined)
    );
  }

  private schedule(
    bus: Bus,
    phrase: Phrase,
    note: Note,
    { t, wet }: Readonly<{ t: number; wet: number }>,
  ) {
    const { nodes, source, start } = soundNote(bus, phrase.out, note, t, wet);

    const voice: Voice = {
      nodes,
      onEnded: () => {
        this.release(voice, "ended");
      },
      phrase,
      source,
      startsAt: start,
    };

    this.voices.add(voice);
    phrase.voices.add(voice);
    source.addEventListener("ended", voice.onEnded, { once: true });
  }

  slash(heft: number, priority: SfxPriority = "routine") {
    this.play(SOUNDS.slash(heft), priority);
  }
  channel(priority: SfxPriority = "routine") {
    this.play(SOUNDS.channel(), priority, 0.2);
  }
  hit(priority: SfxPriority = "routine") {
    this.play(SOUNDS.hit(), priority);
  }
  kill(priority: SfxPriority = "routine", combo = 0) {
    if (!this.piled("kill")) {
      this.play(SOUNDS.kill(Math.min(combo, STREAK_MOST)), priority, 0.16);
    }
  }
  dash(priority: SfxPriority = "routine") {
    this.play(SOUNDS.dash(), priority);
  }
  jump(priority: SfxPriority = "routine") {
    this.play(SOUNDS.jump(), priority);
  }
  leap(priority: SfxPriority = "routine") {
    this.play(SOUNDS.leap(), priority);
  }
  hurt(priority: SfxPriority = "essential") {
    this.play(SOUNDS.hurt(), priority, 0.14);
    this.duck(0.35, 0.3);
  }
  pickup(priority: SfxPriority = "routine") {
    this.play(SOUNDS.pickup(), priority, 0.3);
  }
  boom(priority: SfxPriority = "routine") {
    this.play(SOUNDS.boom(), priority, 0.34);
    this.duck(0.45, 0.35);
  }
  heal(priority: SfxPriority = "routine") {
    this.play(SOUNDS.heal(), priority, 0.3);
  }
  door(priority: SfxPriority = "routine") {
    this.play(SOUNDS.door(), priority, 0.2);
  }
  shard(priority: SfxPriority = "local") {
    const now = this.bus?.ctx.currentTime ?? 0;
    const since = now - this.streakAt;

    if (since < SHARD_GAP) {
      return;
    }

    this.streak = since < STREAK_GAP ? (this.streak + 1) % (SHARD_TOP * 2) : 0;
    this.streakAt = now;
    this.play(SOUNDS.shard(SHARD_TOP - Math.abs(SHARD_TOP - this.streak)), priority, 0.2);
  }
  rift(priority: SfxPriority = "routine") {
    if (!this.piled("rift")) {
      this.play(SOUNDS.rift(), priority, 0.3);
    }
  }
  spring(priority: SfxPriority = "local") {
    this.play(SOUNDS.spring(), priority, 0.18);
  }
  dive(priority: SfxPriority = "local") {
    this.play(SOUNDS.dive(), priority);
  }
  slam(priority: SfxPriority = "local") {
    this.play(SOUNDS.slam(), priority, 0.24);
    this.duck(0.55, 0.18);
  }
  refuse(priority: SfxPriority = "local") {
    this.play(SOUNDS.refuse(), priority, 0);
  }
  meteor(priority: SfxPriority = "essential") {
    this.play(SOUNDS.meteor(), priority, 0.3);
  }
  nightfall(priority: SfxPriority = "essential") {
    this.play(SOUNDS.nightfall(), priority, 0.5);
    this.duck(0.25, 1);
  }
  dawn(priority: SfxPriority = "essential") {
    this.play(SOUNDS.dawn(), priority, 0.5);
    this.duck(0.3, 1.2);
  }
  select(priority: SfxPriority = "routine") {
    this.play(SOUNDS.select(), priority, 0.06);
  }
  die(priority: SfxPriority = "essential") {
    this.play(SOUNDS.die(), priority, 0.5);
    this.duck(0.1, 1.6);
  }
  downed(priority: SfxPriority = "essential") {
    this.play(SOUNDS.downed(), priority, 0.4);
    this.duck(0.25, 0.8);
  }
  revive(priority: SfxPriority = "essential") {
    this.play(SOUNDS.revive(), priority, 0.4);
  }
  bossRoar(priority: SfxPriority = "essential") {
    this.play(SOUNDS.bossRoar(), priority, 0.5);
    this.duck(0.15, 0.9);
  }
  bolt(priority: SfxPriority = "routine") {
    if (!this.piled("bolt")) {
      this.play(SOUNDS.bolt(), priority, 0.4);
    }
  }
  nova(priority: SfxPriority = "local") {
    this.play(SOUNDS.nova(), priority, 0.45);
    this.duck(0.3, 0.5);
  }
  vigil(priority: SfxPriority = "essential") {
    this.play(SOUNDS.vigil(), priority, 0.6);
  }
  omen(priority: SfxPriority = "essential") {
    this.play(SOUNDS.omen(), priority, 0.6);
  }
  clang(priority: SfxPriority = "routine") {
    this.play(SOUNDS.clang(), priority, 0.22);
  }
  crack(priority: SfxPriority = "routine") {
    this.play(SOUNDS.crack(), priority, 0.3);
  }
  cut(priority: SfxPriority = "routine") {
    this.play(SOUNDS.cut(), priority, 0.18);
  }

  warn(who: Warning, side = 0) {
    const now = this.bus?.ctx.currentTime ?? 0;

    if (now - (this.warnedAt.get(who) ?? -1) >= WARN_GAP) {
      this.warnedAt.set(who, now);
      this.play(WARNINGS[who](), who.startsWith("boss") ? "essential" : "local", 0.12, side);
    }
  }
  blow(kind: Blow) {
    this.play(SOUNDS[kind](), kind === "heave" ? "essential" : "routine", 0.14);
  }
  prick(priority: SfxPriority = "local") {
    this.play(SOUNDS.prick(), priority, 0.08);
  }
  perch(priority: SfxPriority = "local") {
    this.play(SOUNDS.perch(), priority, 0.04);
  }
  scrape(priority: SfxPriority = "routine") {
    this.play(SOUNDS.scrape(), priority, 0.04);
  }
  thud(priority: SfxPriority = "routine") {
    this.play(SOUNDS.thud(), priority, 0.06);
  }
  arrow(priority: SfxPriority = "routine") {
    this.play(SOUNDS.arrow(), priority);
  }
  blink(priority: SfxPriority = "local") {
    this.play(SOUNDS.blink(), priority, 0.2);
  }
  flame(priority: SfxPriority = "routine") {
    this.play(SOUNDS.flame(), priority, 0.2);
  }
  land(priority: SfxPriority = "local") {
    this.play(SOUNDS.land(), priority);
  }
  footstep(priority: SfxPriority = "routine") {
    this.play(SOUNDS.footstep(), priority, 0);
  }

  setWorld(biome: number) {
    this.world = biome;
  }

  setMood(mood: Mood, heat = 0) {
    this.want = { heat, mood };
  }

  private stopMusic() {
    this.musicGeneration += 1;

    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
    }

    this.musicTimer = null;
  }

  private syncMusic() {
    const ready =
      !this.blocked && this.musicRequested && this.bus?.ctx.state === "running" && !this.transition;

    if (!ready) {
      this.stopMusic();

      return;
    }

    if (this.musicTimer !== null) {
      return;
    }

    this.musicGeneration += 1;
    const generation = this.musicGeneration;
    this.nextAt = 0;
    this.musicTimer = setInterval(() => {
      if (generation === this.musicGeneration) {
        this.musicTick();
      }
    }, TICK_MS);
  }

  private opening() {
    const verse = this.verses.get(this.want.mood) ?? 0;
    this.verses.set(this.want.mood, verse + 1);

    return verse * VERSE;
  }

  private musicTick() {
    const bus = this.ensure();

    if (!bus) {
      return;
    }

    const now = bus.ctx.currentTime;

    if (this.nextAt < now) {
      this.nextAt = now + 0.05;
    }

    while (this.nextAt < now + LOOK_AHEAD) {
      const i = this.step % BAR;
      const turning = this.want.mood !== this.mood;

      if (i === 0 || (turning && i % 4 === 0)) {
        this.step = turning ? this.opening() : this.step;
        this.mood = this.want.mood;
      }

      this.heat += (this.want.heat - this.heat) * 0.16;
      this.play(
        inWorld(scoreStep(this.step, this.mood, this.heat), this.world),
        "music",
        0.14,
        0,
        this.nextAt,
      );
      this.nextAt += PACE[this.mood];
      this.step += 1;
    }
  }
}

export const sfx = new Sfx();
