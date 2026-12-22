const MUTE_KEY = "skyreavers:muted";

interface Voice {
  at: number;
  name: string;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let bus: GainNode | null = null;
let noise: AudioBuffer | null = null;

let drone: {
  osc: OscillatorNode;
  sub: OscillatorNode;
  gain: GainNode;
  air: AudioBufferSourceNode;
  airGain: GainNode;
  filter: BiquadFilterNode;
} | null = null;

let muted = (() => {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
})();

let paused = false;
const recent: Voice[] = [];

const level = () => (muted || paused ? 0 : 0.8);

export const isMuted = () => muted;

export const setMuted = (on: boolean) => {
  muted = on;

  try {
    window.localStorage.setItem(MUTE_KEY, on ? "1" : "0");
  } catch {
    // WARNING: private mode can refuse storage; the toggle still works for this visit.
  }

  if (master && ctx) {
    master.gain.setTargetAtTime(level(), ctx.currentTime, 0.03);
  }
};

export const setAudioPaused = (on: boolean) => {
  paused = on;

  if (master && ctx) {
    master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05);
  }
};

export const unlockAudio = () => {
  if (!navigator.userActivation.hasBeenActive) {
    return;
  }

  if (!ctx) {
    const Ctor = window.AudioContext;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = level();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    master.connect(comp).connect(ctx.destination);
    bus = ctx.createGain();
    bus.gain.value = 0.9;
    bus.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let b = 0;

    for (let i = 0; i < data.length; i += 1) {
      const w = Math.random() * 2 - 1;
      b = 0.97 * b + 0.03 * w;
      data[i] = w * 0.6 + b * 2.2;
    }
  }

  if (ctx.state === "suspended") {
    void ctx.resume();
  }
};

const out = (pan: number) => {
  if (!ctx || !bus) {
    return null;
  }

  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(bus);

  return p;
};

const env = (g: GainNode, t: number, peak: number, attack: number, decay: number) => {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
};

const tone = (
  type: OscillatorType,
  from: number,
  to: number,
  peak: number,
  attack: number,
  decay: number,
  pan = 0,
  delay = 0,
) => {
  const dest = out(pan);

  if (!ctx || !dest) {
    return;
  }

  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + attack + decay);
  env(g, t, peak, attack, decay);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + attack + decay + 0.05);
};

const hiss = (
  filter: BiquadFilterType,
  from: number,
  to: number,
  q: number,
  peak: number,
  attack: number,
  decay: number,
  pan = 0,
  delay = 0,
) => {
  const dest = out(pan);

  if (!ctx || !dest || !noise) {
    return;
  }

  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + attack + decay);
  const g = ctx.createGain();
  env(g, t, peak, attack, decay);
  src.connect(f).connect(g).connect(dest);
  src.start(t, Math.random() * 1.5);
  src.stop(t + attack + decay + 0.05);
};

const LIMITS = new Map([
  ["boom", 4],
  ["gatling", 3],
  ["guns", 3],
  ["hit", 2],
  ["pass", 3],
  ["ping", 4],
  ["salvo", 3],
]);

const VOICES = new Map(
  Object.entries({
    guns: (v: number, pan: number, jitter: number) => {
      hiss("bandpass", 2400 * jitter, 700, 1.2, 0.32 * v, 0.002, 0.07, pan);
      tone("square", 190 * jitter, 70, 0.12 * v, 0.002, 0.06, pan);
    },
    gatling: (v: number, pan: number, jitter: number) => {
      hiss("bandpass", 3100 * jitter, 1200, 1.4, 0.24 * v, 0.002, 0.045, pan);
      tone("square", 260 * jitter, 120, 0.07 * v, 0.002, 0.04, pan);
    },
    cannon: (v: number, pan: number, jitter: number) => {
      hiss("lowpass", 1800, 160, 0.8, 0.55 * v, 0.003, 0.2, pan);
      tone("sine", 120 * jitter, 38, 0.5 * v, 0.003, 0.22, pan);
    },
    spinup: (v: number, pan: number) => {
      tone("sawtooth", 80, 340, 0.06 * v, 0.02, 0.22, pan);
    },
    jam: (v: number, pan: number) => {
      tone("square", 420, 90, 0.12 * v, 0.01, 0.3, pan);
      hiss("highpass", 4000, 2000, 1, 0.18 * v, 0.01, 0.5, pan);
    },
    salvo: (v: number, pan: number) => {
      hiss("bandpass", 900, 2600, 2, 0.28 * v, 0.004, 0.18, pan);
      tone("triangle", 300, 900, 0.08 * v, 0.004, 0.15, pan);
    },
    rocket: (v: number, pan: number) => {
      hiss("bandpass", 600, 3000, 1.5, 0.3 * v, 0.02, 0.7, pan);
    },
    storm: (v: number, pan: number) => {
      hiss("highpass", 3000, 7000, 0.7, 0.35 * v, 0.004, 0.35, pan);
      tone("sawtooth", 1400, 90, 0.16 * v, 0.003, 0.3, pan);
    },
    zap: (v: number, pan: number) => {
      for (let i = 0; i < 4; i += 1) {
        tone("square", 2200 - i * 300, 300, 0.07 * v, 0.002, 0.06, pan, i * 0.045);
      }
    },
    inferno: (v: number, pan: number) => {
      hiss("lowpass", 900, 2400, 0.6, 0.45 * v, 0.08, 1.3, pan);
      tone("sawtooth", 70, 60, 0.08 * v, 0.1, 1.2, pan);
    },
    harpoon: (v: number, pan: number) => {
      hiss("bandpass", 3000, 800, 3, 0.25 * v, 0.003, 0.25, pan);
      tone("triangle", 900, 300, 0.12 * v, 0.003, 0.25, pan);
    },
    latch: (v: number, pan: number) => {
      tone("square", 520, 520, 0.12 * v, 0.002, 0.07, pan);
      tone("square", 780, 780, 0.1 * v, 0.002, 0.08, pan, 0.06);
    },
    snap: (v: number, pan: number) => {
      hiss("highpass", 5000, 1400, 0.8, 0.5 * v, 0.002, 0.16, pan);
      tone("sine", 200, 50, 0.4 * v, 0.003, 0.2, pan);
    },
    hit: (v: number, pan: number) => {
      hiss("bandpass", 1400, 300, 1.5, 0.6 * v, 0.002, 0.18, pan);
      tone("square", 180, 60, 0.22 * v, 0.002, 0.16, pan);
    },
    ping: (v: number, pan: number, jitter: number) => {
      tone("triangle", 1900 * jitter, 1500, 0.08 * v, 0.002, 0.07, pan);
      hiss("highpass", 5000, 3000, 1, 0.08 * v, 0.002, 0.04, pan);
    },
    boom: (v: number, pan: number, jitter: number) => {
      hiss("lowpass", 1600 * jitter, 90, 0.7, 0.9 * v, 0.004, 0.9 + v * 0.3, pan);
      tone("sine", 90 * jitter, 28, 0.7 * v, 0.004, 0.7, pan);
    },
    wham: (v: number, pan: number) => {
      hiss("lowpass", 2600, 120, 0.9, 1 * v, 0.003, 1.4, pan);
      tone("sine", 70, 24, 0.9 * v, 0.004, 1.2, pan);
    },
    roll: (v: number, pan: number) => {
      hiss("bandpass", 500, 2200, 1.2, 0.3 * v, 0.1, 0.45, pan);
    },
    boost: (v: number, pan: number) => {
      hiss("bandpass", 400, 1800, 0.9, 0.3 * v, 0.05, 0.6, pan);
      tone("sawtooth", 90, 160, 0.06 * v, 0.05, 0.5, pan);
    },
    pass: (v: number, pan: number) => {
      hiss("bandpass", 2600, 500, 2.2, 0.32 * v, 0.06, 0.32, pan);
    },
    fly: (v: number, pan: number) => {
      hiss("bandpass", 300, 1500, 1.4, 0.3 * v, 0.25, 0.6, pan);
      tone("sawtooth", 110, 70, 0.05 * v, 0.25, 0.5, pan);
    },
    rack: (v: number, pan: number) => {
      tone("square", 300, 300, 0.07 * v, 0.002, 0.04, pan);
      tone("square", 620, 620, 0.07 * v, 0.002, 0.05, pan, 0.05);
    },
    alarm: (v: number, pan: number) => {
      for (let i = 0; i < 2; i += 1) {
        tone("square", 880, 660, 0.06 * v, 0.01, 0.16, pan, i * 0.22);
      }
    },
    siren: (v: number, pan: number) => {
      tone("sawtooth", 500, 1300, 0.08 * v, 0.05, 0.7, pan);
    },
    count: (v: number, pan: number) => {
      tone("square", 440, 440, 0.08 * v, 0.004, 0.12, pan);
    },
    go: (v: number, pan: number) => {
      tone("square", 880, 880, 0.1 * v, 0.004, 0.3, pan);
      tone("square", 1320, 1320, 0.06 * v, 0.004, 0.3, pan);
    },
    ready: (v: number, pan: number) => {
      for (const [i, f] of [523, 659, 784].entries()) {
        tone("triangle", f, f, 0.1 * v, 0.004, 0.22, pan, i * 0.09);
      }
    },
    win: (v: number, pan: number) => {
      for (const [i, f] of [392, 523, 659, 784, 1047].entries()) {
        tone("square", f, f, 0.07 * v, 0.004, 0.32, pan, i * 0.12);
      }
    },
    lose: (v: number, pan: number) => {
      for (const [i, f] of [392, 330, 262, 196].entries()) {
        tone("sawtooth", f, f * 0.97, 0.07 * v, 0.004, 0.35, pan, i * 0.18);
      }
    },
    click: (v: number, pan: number) => {
      tone("square", 900, 600, 0.06 * v, 0.002, 0.04, pan);
    },
    roar: (v: number, pan: number) => {
      hiss("lowpass", 400, 1400, 0.6, 0.6 * v, 0.4, 2, pan);
      tone("sawtooth", 50, 32, 0.2 * v, 0.3, 2.2, pan);
    },
  }),
);

/** Play a named effect at `volume` (0..1+) panned left/right. */
export const play = (name: string, volume = 1, pan = 0) => {
  if (!ctx || muted || paused) {
    return;
  }

  const now = ctx.currentTime;

  while (recent.length && (recent[0]?.at ?? 0) < now - 0.12) {
    recent.shift();
  }

  if (recent.filter((v) => v.name === name).length >= (LIMITS.get(name) ?? 2)) {
    return;
  }

  recent.push({ at: now, name });
  const v = Math.max(0, volume);
  const jitter = 0.94 + Math.random() * 0.12;

  VOICES.get(name)?.(v, pan, jitter);
};

export const playClick = () => {
  play("click", 1);
};

/** The engine and the wind, held while flying: `speed` 0..1, louder on boost. */
export const setDrone = (on: boolean, speed: number, boost: boolean) => {
  if (!ctx || !bus || !noise) {
    return;
  }

  if (!drone && on) {
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = "sawtooth";
    sub.type = "square";
    filter.type = "lowpass";
    filter.frequency.value = 420;
    gain.gain.value = 0;
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain).connect(bus);
    const air = ctx.createBufferSource();
    air.buffer = noise;
    air.loop = true;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = "bandpass";
    airFilter.frequency.value = 900;
    airFilter.Q.value = 0.5;
    const airGain = ctx.createGain();
    airGain.gain.value = 0;
    air.connect(airFilter).connect(airGain).connect(bus);
    osc.start();
    sub.start();
    air.start();
    drone = { air, airGain, filter, gain, osc, sub };
  }

  if (!drone) {
    return;
  }

  const t = ctx.currentTime;
  const s = Math.max(0, Math.min(1, speed));
  drone.osc.frequency.setTargetAtTime(62 + 38 * s + (boost ? 22 : 0), t, 0.2);
  drone.sub.frequency.setTargetAtTime(31 + 19 * s + (boost ? 11 : 0), t, 0.2);
  drone.filter.frequency.setTargetAtTime(boost ? 900 : 420 + 200 * s, t, 0.2);
  drone.gain.gain.setTargetAtTime(on ? 0.045 + (boost ? 0.03 : 0) : 0, t, 0.25);
  drone.airGain.gain.setTargetAtTime(on ? 0.05 + 0.06 * s + (boost ? 0.08 : 0) : 0, t, 0.25);
};
