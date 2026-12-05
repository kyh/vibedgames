import { connectSound } from "@repo/embed";

const MUTE_KEY = "kapow:muted";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let paused = false;
const recent = new Map<string, number>();

const readMuted = () => {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
};

let muted = readMuted();

const applyLevel = () => {
  if (master && ctx) {
    master.gain.setTargetAtTime(muted || paused ? 0 : 0.8, ctx.currentTime, 0.03);
  }
};

const followMuted = (value: boolean) => {
  muted = value;
  applyLevel();
};

/** The game's sound toggle: the M key and the pause overlay both go through it. */
export const sound = connectSound({
  follow: followMuted,
  get: () => muted,
  set: (value) => {
    followMuted(value);

    try {
      window.localStorage.setItem(MUTE_KEY, value ? "1" : "0");
    } catch {
      muted = value;
    }
  },
});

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
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(comp).connect(limiter).connect(ctx.destination);
    const len = ctx.sampleRate;
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noise.getChannelData(0);

    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    applyLevel();
  }

  if (ctx.state === "suspended") {
    void ctx.resume();
  }
};

const allow = (key: string, gap: number) => {
  if (!ctx) {
    return false;
  }

  const last = recent.get(key) ?? -1;

  if (ctx.currentTime - last < gap) {
    return false;
  }

  recent.set(key, ctx.currentTime);

  return true;
};

const out = (volume: number, pan = 0) => {
  if (!ctx || !master) {
    return null;
  }

  const g = ctx.createGain();
  g.gain.value = volume;
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  g.connect(p).connect(master);

  return g;
};

const tone = (
  type: OscillatorType,
  from: number,
  to: number,
  start: number,
  dur: number,
  vol: number,
  dest: AudioNode,
) => {
  if (!ctx) {
    return;
  }

  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, start);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(dest);
  o.start(start);
  o.stop(start + dur + 0.02);
};

const hiss = (
  start: number,
  dur: number,
  vol: number,
  freq: number,
  q: number,
  dest: AudioNode,
  sweepTo?: number,
) => {
  if (!ctx || !noise) {
    return;
  }

  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.6 + Math.random() * 0.8;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.setValueAtTime(freq, start);

  if (sweepTo !== undefined) {
    f.frequency.exponentialRampToValueAtTime(sweepTo, start + dur);
  }

  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(start, Math.random() * 0.5);
  src.stop(start + dur + 0.05);
};

/** A bomb going off. `near` 0–1 (how close to the listener), `size` cells in the blast. */
export const playBoom = (near: number, size: number, pan: number) => {
  if (!ctx || near < 0.04 || !allow("boom", 0.045)) {
    return;
  }

  const d = out(0.25 + near * 0.75, pan);

  if (!d) {
    return;
  }

  const t = ctx.currentTime;
  const big = Math.min(1, size / 12);
  tone("sine", 140 + Math.random() * 30, 38, t, 0.45 + big * 0.25, 0.9, d);
  tone("triangle", 90, 30, t, 0.3, 0.4, d);
  hiss(t, 0.5 + big * 0.4, 0.7, 900, 0.7, d, 180);
  hiss(t, 0.12, 0.45, 3200, 1.2, d);
};

export const playPlace = (pan = 0) => {
  if (!ctx || !allow("place", 0.03)) {
    return;
  }

  const d = out(0.5, pan);

  if (!d) {
    return;
  }

  const t = ctx.currentTime;
  tone("sine", 220, 90, t, 0.12, 0.8, d);
  hiss(t, 0.05, 0.25, 1800, 2, d);
};

const PICKUP_NOTE = { bomb: 523, fire: 587, speed: 659 };

export const playPickup = (kind: keyof typeof PICKUP_NOTE) => {
  if (!ctx || !allow("pickup", 0.05)) {
    return;
  }

  const d = out(0.35);

  if (!d) {
    return;
  }

  const t = ctx.currentTime;
  const base = PICKUP_NOTE[kind];

  for (const [i, k] of [1, 1.25, 1.5, 2].entries()) {
    tone("square", base * k, base * k * 1.01, t + i * 0.055, 0.1, 0.22, d);
  }
};

export const playKnockout = (mine: boolean, pan: number, near: number) => {
  if (!ctx || near < 0.05 || !allow("ko", 0.08)) {
    return;
  }

  const d = out(mine ? 0.9 : 0.25 + near * 0.4, pan);

  if (!d) {
    return;
  }

  const t = ctx.currentTime;
  tone("square", 880, 140, t, 0.42, 0.25, d);
  tone("sine", 300, 60, t, 0.25, 0.6, d);
  hiss(t, 0.2, 0.4, 2400, 1, d, 400);
};

export const playZone = (near: number, pan: number) => {
  if (!ctx || near < 0.08 || !allow("zone", 0.07)) {
    return;
  }

  const d = out(0.12 + near * 0.35, pan);

  if (!d) {
    return;
  }

  const t = ctx.currentTime;
  tone("sine", 120, 55, t, 0.18, 0.7, d);
  hiss(t, 0.1, 0.2, 500, 1, d);
};

export const playBeep = (high: boolean) => {
  if (!ctx) {
    return;
  }

  const d = out(0.4);

  if (!d) {
    return;
  }

  tone("square", high ? 988 : 659, high ? 988 : 659, ctx.currentTime, high ? 0.4 : 0.15, 0.25, d);
};

export const playFanfare = () => {
  if (!ctx) {
    return;
  }

  const d = out(0.45);

  if (!d) {
    return;
  }

  const t = ctx.currentTime;
  const notes = [523, 659, 784, 1047, 784, 1047, 1319];

  for (const [i, f] of notes.entries()) {
    tone("square", f, f, t + i * 0.11, i === notes.length - 1 ? 0.6 : 0.14, 0.22, d);
    tone("triangle", f / 2, f / 2, t + i * 0.11, 0.14, 0.3, d);
  }
};

export const playClick = () => {
  if (!ctx) {
    return;
  }

  const d = out(0.3);

  if (d) {
    tone("square", 1200, 900, ctx.currentTime, 0.05, 0.2, d);
  }
};

export const playWarn = () => {
  if (!ctx || !allow("warn", 1.5)) {
    return;
  }

  const d = out(0.3);

  if (!d) {
    return;
  }

  const t = ctx.currentTime;
  tone("sawtooth", 440, 440, t, 0.18, 0.15, d);
  tone("sawtooth", 330, 330, t + 0.22, 0.25, 0.15, d);
};
